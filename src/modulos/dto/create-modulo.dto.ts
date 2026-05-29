import { IsString, IsOptional } from 'class-validator';

export class CreateModuloDto {
  @IsString()
  titulo: string;

  @IsString()
  @IsOptional()
  descripcion?: string;

  @IsString()
  @IsOptional()
  imagen?: string;

  @IsOptional()
  cursoId?: any;
}
