import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import type { AuditAction, Prisma } from "../generated/prisma/client.js";
import type { AuthenticatedRequest } from "./authenticated-request.js";

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(
    request: Partial<AuthenticatedRequest>,
    action: AuditAction,
    entityType: string,
    entityId?: string,
    details?: Record<string, unknown>,
    actorId?: string
  ) {
    const user = (request as AuthenticatedRequest).user;
    return this.prisma.auditLog.create({
      data: {
        actorId: actorId ?? user?.id ?? null,
        action,
        entityType,
        entityId,
        details: details as Prisma.InputJsonValue | undefined,
        ipAddress: request.ip,
        userAgent: request.headers?.["user-agent"]
      }
    });
  }
}
