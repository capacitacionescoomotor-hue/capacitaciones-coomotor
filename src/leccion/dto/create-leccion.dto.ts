import { IsString, IsOptional } from 'class-validator'

export class CreateLeccionDto {
  @IsString()
  titulo: string

  @IsString()
  @IsOptional()
  descripcion?: string

  @IsString()
  @IsOptional()
  imagen?: string

  @IsString()
  @IsOptional()
  videoUrl?: string

  @IsString()
  @IsOptional()
  contenidoTexto?: string

  @IsOptional()
  moduloId?: any

  @IsOptional()
  archivos?: any
}
