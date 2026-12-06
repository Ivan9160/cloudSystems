import { Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service.js";
import { AuditService } from "../common/audit.service.js";
import type { AuthenticatedRequest } from "../common/authenticated-request.js";
import type { LoginDto } from "./login.dto.js";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService
  ) {}

  async login(dto: LoginDto, request: AuthenticatedRequest) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase() } });
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException("Invalid email or password");
    }

    const sessionId = randomUUID();
    const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000);
    const token = await this.jwt.signAsync({ sub: user.id, email: user.email, sid: sessionId });

    await this.prisma.session.create({
      data: {
        id: sessionId,
        userId: user.id,
        expiresAt,
        ipAddress: request.ip,
        userAgent: request.headers["user-agent"]
      }
    });

    await this.audit.record(request, "LOGIN", "Session", sessionId, { email: user.email }, user.id);

    return {
      accessToken: token,
      expiresAt,
      user: { id: user.id, email: user.email, role: user.role }
    };
  }

  async logout(request: AuthenticatedRequest) {
    await this.prisma.session.updateMany({
      where: { id: request.user.sessionId, userId: request.user.id, revokedAt: null },
      data: { revokedAt: new Date() }
    });
    await this.audit.record(request, "LOGOUT", "Session", request.user.sessionId);
    return { success: true };
  }
}
