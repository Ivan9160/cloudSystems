import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { AuthGuard } from "../common/auth.guard.js";
import { AuditService } from "../common/audit.service.js";
import { FilesController } from "./files.controller.js";
import { FilesService } from "./files.service.js";

@Module({
  imports: [AuthModule],
  controllers: [FilesController],
  providers: [FilesService, AuditService, AuthGuard]
})
export class FilesModule {}