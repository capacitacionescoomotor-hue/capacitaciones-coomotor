import { IsString, IsOptional } from 'class-validator';

export class CreateCursoDto {
  @IsString()
  titulo: string;

  @IsString()
  @IsOptional()
  descripcion?: string;

  @IsString()
  @IsOptional()
  imagen?: string;
}
