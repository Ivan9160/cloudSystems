import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Req,
  UseGuards
} from "@nestjs/common";
import { AuthGuard } from "../common/auth.guard.js";
import type { AuthenticatedRequest } from "../common/authenticated-request.js";
import { CreateFileDto } from "./create-file.dto.js";
import { CreateUserDto } from "./create-user.dto.js";
import { CreateVersionDto } from "./create-version.dto.js";
import { FilesService } from "./files.service.js";
import { UpdatePermissionDto } from "./update-permission.dto.js";

@UseGuards(AuthGuard)
@Controller()
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post("files")
  createFile(@Body() dto: CreateFileDto, @Req() request: AuthenticatedRequest) {
    return this.files.createFile(dto, request.user, request);
  }

  @Post("files/:fileId/versions/:version/fail")
  failVersion(
    @Param("fileId") fileId: string,
    @Param("version", ParseIntPipe) version: number,
    @Req() request: AuthenticatedRequest
  ) {
    return this.files.failVersion(fileId, version, request.user, request);
  }

  @Get("files")
  listFiles(@Req() request: AuthenticatedRequest) {
    return this.files.listFiles(request.user);
  }

  @Post("files/:fileId/versions")
  createVersion(
    @Param("fileId") fileId: string,
    @Body() dto: CreateVersionDto,
    @Req() request: AuthenticatedRequest
  ) {
    return this.files.createVersion(fileId, dto, request.user, request);
  }

  @Post("files/:fileId/versions/:version/complete")
  completeVersion(
    @Param("fileId") fileId: string,
    @Param("version", ParseIntPipe) version: number,
    @Req() request: AuthenticatedRequest
  ) {
    return this.files.completeVersion(fileId, version, request.user, request);
  }

  @Get("files/:fileId/versions")
  listVersions(@Param("fileId") fileId: string, @Req() request: AuthenticatedRequest) {
    return this.files.listVersions(fileId, request.user);
  }

  @Get("files/:fileId/versions/:version/download")
  createDownloadUrl(
    @Param("fileId") fileId: string,
    @Param("version", ParseIntPipe) version: number,
    @Req() request: AuthenticatedRequest
  ) {
    return this.files.createDownloadUrl(fileId, version, request.user, request);
  }

  @Get("files/:fileId/permissions")
  listPermissions(@Param("fileId") fileId: string, @Req() request: AuthenticatedRequest) {
    return this.files.listPermissions(fileId, request.user);
  }

  @Get("files/:fileId/versions/:version/preview")
  createPreviewUrl(
    @Param("fileId") fileId: string,
    @Param("version", ParseIntPipe) version: number,
    @Req() request: AuthenticatedRequest
  ) {
    return this.files.createDownloadUrl(fileId, version, request.user, request, true);
  }

  @Put("files/:fileId/permissions/:userId")
  updatePermission(
    @Param("fileId") fileId: string,
    @Param("userId") userId: string,
    @Body() dto: UpdatePermissionDto,
    @Req() request: AuthenticatedRequest
  ) {
    return this.files.updatePermission(fileId, userId, dto, request.user, request);
  }

  @Get("users")
  listUsers() {
    return this.files.listUsers();
  }

  @Post("admin/users")
  createUser(@Body() dto: CreateUserDto, @Req() request: AuthenticatedRequest) {
    return this.files.createUser(dto, request.user, request);
  }

  @Get("admin/audit")
  listAudit(@Req() request: AuthenticatedRequest) {
    return this.files.listAudit(request.user);
  }
}
