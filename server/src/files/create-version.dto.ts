import { IsInt, IsString, MaxLength, Min, MinLength } from "class-validator";

export class CreateVersionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  mimeType!: string;

  @IsInt()
  @Min(1)
  size!: number;
}
