import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  BadRequestException
} from "@nestjs/common";
import {
  GetObjectCommand,
  HeadObjectCommand,
  S3Client
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import { PrismaService } from "../prisma/prisma.service.js";
import { AuditService } from "../common/audit.service.js";
import type { AuthenticatedRequest } from "../common/authenticated-request.js";
import type { RequestUser } from "../common/request-user.js";
import type { CreateFileDto } from "./create-file.dto.js";
import type { CreateVersionDto } from "./create-version.dto.js";
import type { UpdatePermissionDto } from "./update-permission.dto.js";
import type { CreateUserDto } from "./create-user.dto.js";

@Injectable()
export class FilesService {
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly maxUploadBytes: number;
  private readonly uploadTtl: number;
  private readonly downloadTtl: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {
    const region = process.env.AWS_REGION;
    this.bucket = process.env.AWS_S3_BUCKET ?? "";
    if (!region || !this.bucket) {
      throw new Error("AWS_REGION and AWS_S3_BUCKET are required");
    }
    const credentials = process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
      ? { accessKeyId: process.env.AWS_ACCESS_KEY_ID, secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY }
      : undefined;
    this.s3 = new S3Client({ region, credentials });
    this.maxUploadBytes = Number(process.env.MAX_UPLOAD_BYTES ?? 104857600);
    this.uploadTtl = Number(process.env.S3_UPLOAD_URL_TTL_SECONDS ?? 300);
    this.downloadTtl = Number(process.env.S3_DOWNLOAD_URL_TTL_SECONDS ?? 300);
  }

  async createFile(dto: CreateFileDto, user: RequestUser, request: AuthenticatedRequest) {
    const file = await this.prisma.storedFile.create({
      data: {
        name: dto.name.trim(),
        ownerId: user.id,
        permissions: {
          create: {
            userId: user.id,
            canRead: true,
            canWrite: true,
            canUpdate: true
          }
        }
      },
      select: { id: true, name: true, currentVersion: true, createdAt: true }
    });
    await this.audit.record(request, "FILE_CREATED", "File", file.id, { name: file.name });
    return file;
  }

  async createVersion(
    fileId: string,
    dto: CreateVersionDto,
    user: RequestUser,
    request: AuthenticatedRequest
  ) {
    if (dto.size > this.maxUploadBytes) {
      throw new PayloadTooLargeException(`Maximum file size is ${this.maxUploadBytes} bytes`);
    }

    const file = await this.prisma.storedFile.findUnique({
      where: { id: fileId },
      include: { permissions: { where: { userId: user.id } } }
    });
    if (!file) {
      throw new NotFoundException("File not found");
    }

    const permission = file.permissions[0];
    const latest = file.currentVersion > 0
      ? await this.prisma.fileVersion.findUnique({ where: { fileId_version: { fileId, version: file.currentVersion } } })
      : null;
    if (latest?.status === "UPLOADING") {
      throw new ConflictException("The previous version has not completed yet");
    }
    const hasReadyVersion = await this.prisma.fileVersion.findFirst({
      where: { fileId, status: "READY" },
      select: { id: true }
    });
    if (user.role !== "ADMIN") {
      const allowed = hasReadyVersion ? permission?.canUpdate : permission?.canWrite;
      if (!allowed) {
        throw new ForbiddenException(hasReadyVersion ? "UPDATE permission required" : "WRITE permission required");
      }
    }

    const versionNumber = file.currentVersion + 1;
    const versionId = randomUUID();
    const objectKey = `objects/${fileId}/v${versionNumber}/${randomUUID()}`;
    const mimeType = dto.mimeType.trim() || "application/octet-stream";

    const version = await this.prisma.$transaction(async (transaction) => {
      const tx = transaction as unknown as Pick<PrismaService, "storedFile" | "fileVersion">;
      const current = await tx.storedFile.findUnique({ where: { id: fileId } });
      if (!current || current.currentVersion !== file.currentVersion) {
        throw new ConflictException("File was updated by another client. Refresh and retry");
      }
      const created = await tx.fileVersion.create({
        data: {
          id: versionId,
          fileId,
          version: versionNumber,
          objectKey,
          mimeType,
          size: dto.size,
          createdById: user.id
        }
      });
      const updated = await tx.storedFile.updateMany({
        where: { id: fileId, currentVersion: file.currentVersion },
        data: { currentVersion: versionNumber }
      });
      if (updated.count !== 1) {
        throw new ConflictException("File was updated by another client. Refresh and retry");
      }
      return created;
    });

    const presignedPost = await createPresignedPost(this.s3, {
      Bucket: this.bucket,
      Key: objectKey,
      Expires: this.uploadTtl,
      Fields: { "Content-Type": mimeType },
      Conditions: [
        ["content-length-range", dto.size, dto.size],
        ["eq", "$Content-Type", mimeType]
      ]
    });
    await this.audit.record(
      request,
      file.currentVersion === 0 ? "UPLOAD_INTENT_CREATED" : "VERSION_INTENT_CREATED",
      "FileVersion",
      version.id,
      { fileId, version: versionNumber, size: dto.size, mimeType }
    );

    return {
      fileId,
      versionId: version.id,
      version: versionNumber,
      uploadUrl: presignedPost.url,
      uploadFields: presignedPost.fields,
      expiresIn: this.uploadTtl
    };
  }

  async completeVersion(
    fileId: string,
    versionNumber: number,
    user: RequestUser,
    request: AuthenticatedRequest
  ) {
    const version = await this.prisma.fileVersion.findUnique({
      where: { fileId_version: { fileId, version: versionNumber } },
      include: { file: { include: { permissions: { where: { userId: user.id } } } } }
    });
    if (!version) {
      throw new NotFoundException("File version not found");
    }
    if (version.createdById !== user.id && user.role !== "ADMIN") {
      throw new ForbiddenException("Only the uploader or an administrator can complete this version");
    }
    if (version.status === "READY") {
      return { success: true, fileId, version: versionNumber, status: "READY" };
    }
    if (version.status !== "UPLOADING" || version.file.currentVersion !== versionNumber) {
      throw new ConflictException("Only the active upload version can be completed");
    }

    const permission = version.file.permissions[0];
    const hasPreviousReadyVersion = await this.prisma.fileVersion.findFirst({
      where: { fileId, version: { lt: versionNumber }, status: "READY" },
      select: { id: true }
    });
    const canUpload = user.role === "ADMIN" || (hasPreviousReadyVersion ? permission?.canUpdate : permission?.canWrite);
    if (!canUpload) {
      await this.prisma.fileVersion.update({ where: { id: version.id }, data: { status: "FAILED" } });
      await this.audit.record(request, "UPLOAD_FAILED", "FileVersion", version.id, { reason: "Permission revoked before completion" });
      throw new ForbiddenException("Upload permission was revoked before completion");
    }

    let head;
    try {
      head = await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: version.objectKey }));
    } catch {
      throw new BadRequestException("S3 object was not found. Upload the file before completing the version");
    }

    if (head.ContentLength !== version.size || head.ContentType !== version.mimeType || !head.VersionId || head.VersionId === "null") {
      await this.prisma.fileVersion.update({ where: { id: version.id }, data: { status: "FAILED" } });
      await this.audit.record(request, "UPLOAD_FAILED", "FileVersion", version.id, {
        expectedSize: version.size,
        actualSize: head.ContentLength,
        expectedMimeType: version.mimeType,
        actualMimeType: head.ContentType,
        hasS3VersionId: Boolean(head.VersionId && head.VersionId !== "null")
      });
      throw new BadRequestException("Uploaded object metadata does not match the upload intent or S3 bucket versioning is disabled");
    }

    await this.prisma.fileVersion.update({
      where: { id: version.id },
      data: { status: "READY", completedAt: new Date(), s3VersionId: head.VersionId }
    });
    await this.audit.record(request, "UPLOAD_COMPLETED", "FileVersion", version.id, {
      fileId,
      version: versionNumber,
      size: version.size
    });
    return { success: true, fileId, version: versionNumber, status: "READY" };
  }

  async failVersion(
    fileId: string,
    versionNumber: number,
    user: RequestUser,
    request: AuthenticatedRequest
  ) {
    const version = await this.prisma.fileVersion.findUnique({
      where: { fileId_version: { fileId, version: versionNumber } }
    });
    if (!version) {
      throw new NotFoundException("File version not found");
    }
    if (version.createdById !== user.id && user.role !== "ADMIN") {
      throw new ForbiddenException("Only the uploader or an administrator can fail this version");
    }
    if (version.status === "READY") {
      throw new ConflictException("A completed version cannot be marked as failed");
    }
    if (version.status !== "FAILED") {
      await this.prisma.fileVersion.update({ where: { id: version.id }, data: { status: "FAILED" } });
      await this.audit.record(request, "UPLOAD_FAILED", "FileVersion", version.id, { reason: "Client reported upload failure" });
    }
    return { success: true, fileId, version: versionNumber, status: "FAILED" };
  }

  async listFiles(user: RequestUser) {
    const files = await this.prisma.storedFile.findMany({
      where: user.role === "ADMIN"
        ? {}
        : { permissions: { some: { userId: user.id, canRead: true } } },
      orderBy: { updatedAt: "desc" },
      include: {
        owner: { select: { id: true, email: true } },
        versions: {
          where: { status: "READY" },
          orderBy: { version: "desc" },
          take: 1,
          select: { version: true, mimeType: true, size: true, createdAt: true, createdBy: { select: { email: true } } }
        },
        permissions: { where: { userId: user.id } }
      }
    });

    return files.map((file) => ({
      id: file.id,
      name: file.name,
      currentVersion: file.currentVersion,
      createdAt: file.createdAt,
      updatedAt: file.updatedAt,
      owner: file.owner,
      latestVersion: file.versions[0] ?? null,
      permissions: {
        canRead: user.role === "ADMIN" || Boolean(file.permissions[0]?.canRead),
        canWrite: user.role === "ADMIN" || Boolean(file.permissions[0]?.canWrite),
        canUpdate: user.role === "ADMIN" || Boolean(file.permissions[0]?.canUpdate)
      }
    }));
  }

  async listVersions(fileId: string, user: RequestUser) {
    await this.requirePermission(fileId, user, "canRead");
    return this.prisma.fileVersion.findMany({
      where: { fileId, status: "READY" },
      orderBy: { version: "desc" },
      select: {
        id: true,
        version: true,
        mimeType: true,
        size: true,
        createdAt: true,
        completedAt: true,
        createdBy: { select: { email: true } }
      }
    });
  }

  async createDownloadUrl(
    fileId: string,
    versionNumber: number,
    user: RequestUser,
    request: AuthenticatedRequest,
    preview = false
  ) {
    await this.requirePermission(fileId, user, "canRead");
    const version = await this.prisma.fileVersion.findUnique({
      where: { fileId_version: { fileId, version: versionNumber } },
      include: { file: { select: { name: true } } }
    });
    if (!version || version.status !== "READY") {
      throw new NotFoundException("Ready file version not found");
    }

    const safeName = encodeURIComponent(version.file.name).replace(/'/g, "%27");
    if (!version.s3VersionId) {
      throw new ConflictException("The stored S3 object version is missing");
    }
    const previewTypes = new Set([
      "application/pdf", "image/jpeg", "image/png", "image/gif", "image/webp",
      "image/avif", "image/bmp", "text/plain", "video/mp4", "video/webm",
      "audio/mpeg", "audio/ogg", "audio/wav"
    ]);
    if (preview && !previewTypes.has(version.mimeType.toLowerCase())) {
      throw new ConflictException("Browser preview is not supported for this file type. Download the file instead.");
    }
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: version.objectKey,
      VersionId: version.s3VersionId,
      ResponseContentDisposition: `${preview ? "inline" : "attachment"}; filename*=UTF-8''${safeName}`,
      ResponseContentType: version.mimeType
    });
    const downloadUrl = await getSignedUrl(this.s3, command, { expiresIn: this.downloadTtl });
    await this.audit.record(request, "DOWNLOAD_URL_ISSUED", "FileVersion", version.id, {
      fileId,
      version: versionNumber,
      preview
    });
    return { downloadUrl, expiresIn: this.downloadTtl };
  }

  async listPermissions(fileId: string, actor: RequestUser) {
    const file = await this.prisma.storedFile.findUnique({ where: { id: fileId } });
    if (!file) {
      throw new NotFoundException("File not found");
    }
    if (actor.role !== "ADMIN" && file.ownerId !== actor.id) {
      throw new ForbiddenException("Only the file owner or an administrator can manage permissions");
    }
    return this.prisma.filePermission.findMany({
      where: { fileId },
      select: {
        userId: true,
        canRead: true,
        canWrite: true,
        canUpdate: true
      }
    });
  }

  async updatePermission(
    fileId: string,
    targetUserId: string,
    dto: UpdatePermissionDto,
    actor: RequestUser,
    request: AuthenticatedRequest
  ) {
    const file = await this.prisma.storedFile.findUnique({ where: { id: fileId } });
    if (!file) {
      throw new NotFoundException("File not found");
    }
    if (actor.role !== "ADMIN" && file.ownerId !== actor.id) {
      throw new ForbiddenException("Only the file owner or an administrator can manage permissions");
    }
    const target = await this.prisma.user.findUnique({ where: { id: targetUserId }, select: { id: true, email: true } });
    if (!target) {
      throw new NotFoundException("Target user not found");
    }

    const permission = await this.prisma.filePermission.upsert({
      where: { fileId_userId: { fileId, userId: targetUserId } },
      update: dto,
      create: { fileId, userId: targetUserId, ...dto }
    });
    await this.audit.record(request, "PERMISSION_UPDATED", "FilePermission", permission.id, {
      fileId,
      targetUserId,
      ...dto
    });
    return { user: target, permissions: dto };
  }

  async listUsers() {
    return this.prisma.user.findMany({
      select: { id: true, email: true, role: true },
      orderBy: { email: "asc" }
    });
  }

  async createUser(dto: CreateUserDto, actor: RequestUser, request: AuthenticatedRequest) {
    if (actor.role !== "ADMIN") {
      throw new ForbiddenException("Administrator access required");
    }
    const email = dto.email.toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      throw new ConflictException("A user with this email already exists");
    }
    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(dto.password, 12),
        role: dto.role === "ADMIN" ? "ADMIN" : "USER"
      },
      select: { id: true, email: true, role: true, createdAt: true }
    });
    await this.audit.record(request, "USER_CREATED", "User", user.id, { email: user.email, role: user.role });
    return user;
  }

  async listAudit(user: RequestUser) {
    if (user.role !== "ADMIN") {
      throw new ForbiddenException("Administrator access required");
    }
    return this.prisma.auditLog.findMany({
      take: 250,
      orderBy: { createdAt: "desc" },
      include: { actor: { select: { email: true } } }
    });
  }

  private async requirePermission(fileId: string, user: RequestUser, permissionKey: "canRead" | "canWrite" | "canUpdate") {
    if (user.role === "ADMIN") {
      const exists = await this.prisma.storedFile.findUnique({ where: { id: fileId }, select: { id: true } });
      if (!exists) {
        throw new NotFoundException("File not found");
      }
      return;
    }
    const permission = await this.prisma.filePermission.findUnique({
      where: { fileId_userId: { fileId, userId: user.id } }
    });
    if (!permission) {
      throw new NotFoundException("File not found");
    }
    if (!permission[permissionKey]) {
      throw new ForbiddenException(`${permissionKey} permission required`);
    }
  }
}
