import { IsBoolean } from "class-validator";

export class UpdatePermissionDto {
  @IsBoolean()
  canRead!: boolean;

  @IsBoolean()
  canWrite!: boolean;

  @IsBoolean()
  canUpdate!: boolean;
}
