import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { Leccion } from './entities/leccion.entity'
import { Modulo } from 'src/modulos/entities/modulo.entity'
import { supabase } from '../supabase.client'
import type { Express } from 'express'

@Injectable()
export class LeccionService {
  constructor(
    @InjectRepository(Leccion)
    private readonly leccionRepository: Repository<Leccion>,
    @InjectRepository(Modulo)
    private readonly modulosRepository: Repository<Modulo>,
  ) {}

  private async subirArchivo(file: Express.Multer.File, carpeta: string): Promise<string> {
    const filename = `${Date.now()}-${file.originalname.replace(/\s/g, '_')}`;
    const filepath = `${carpeta}/${filename}`;
    await supabase.storage
      .from(process.env.SUPABASE_BUCKET as string)
      .upload(filepath, file.buffer, { contentType: file.mimetype, upsert: true });
    return supabase.storage
      .from(process.env.SUPABASE_BUCKET as string)
      .getPublicUrl(filepath).data.publicUrl;
  }

  async createWithFiles(
    body: any,
    files: {
      archivos?: Express.Multer.File[];
      imagen?: Express.Multer.File[];
      video?: Express.Multer.File[];
    }
  ) {
    const modulo = await this.modulosRepository.findOne({ where: { id: Number(body.moduloId) } })
    if (!modulo) throw new NotFoundException('Modulo not found')

    // Subir PDFs
    const archivosUrls: string[] = []
    for (const file of (files.archivos || [])) {
      const url = await this.subirArchivo(file, `modulos/${modulo.id}/pdfs`)
      archivosUrls.push(url)
    }

    // Imagen desde PC o URL
    let imagenUrl = body.imagen || null
    if (files.imagen?.[0]) {
      imagenUrl = await this.subirArchivo(files.imagen[0], `modulos/${modulo.id}/imagenes`)
    }

    // Video desde PC o URL
    let videoUrl = body.videoUrl || null
    if (files.video?.[0]) {
      videoUrl = await this.subirArchivo(files.video[0], `modulos/${modulo.id}/videos`)
    }

    const leccion = this.leccionRepository.create({
      titulo: body.titulo,
      descripcion: body.descripcion,
      contenidoTexto: body.contenidoTexto,
      videoUrl,
      imagen: imagenUrl,
      archivos: archivosUrls,
      modulo,
    })
    return this.leccionRepository.save(leccion)
  }

  async findAll(): Promise<Leccion[]> {
    return this.leccionRepository.find({ relations: ['modulo', 'quiz'] })
  }

  async findOne(id: number): Promise<Leccion> {
    const leccion = await this.leccionRepository.findOne({ where: { id }, relations: ['modulo', 'quiz'] })
    if (!leccion) throw new NotFoundException('Leccion not found')
    return leccion
  }

  async updateWithFiles(
    id: number,
    body: any,
    files: {
      archivos?: Express.Multer.File[];
      imagen?: Express.Multer.File[];
      video?: Express.Multer.File[];
    }
  ): Promise<Leccion> {
    const leccion = await this.findOne(id)

    let imagenUrl = body.imagen !== undefined ? body.imagen : leccion.imagen
    if (files.imagen?.[0]) {
      imagenUrl = await this.subirArchivo(files.imagen[0], `modulos/${leccion.modulo?.id}/imagenes`)
    }

    let videoUrl = body.videoUrl !== undefined ? body.videoUrl : leccion.videoUrl
    if (files.video?.[0]) {
      videoUrl = await this.subirArchivo(files.video[0], `modulos/${leccion.modulo?.id}/videos`)
    }

    let archivosUrls = leccion.archivos || []
    if (files.archivos?.length) {
      for (const file of files.archivos) {
        const url = await this.subirArchivo(file, `modulos/${leccion.modulo?.id}/pdfs`)
        archivosUrls.push(url)
      }
    }

    Object.assign(leccion, {
      titulo: body.titulo ?? leccion.titulo,
      descripcion: body.descripcion ?? leccion.descripcion,
      contenidoTexto: body.contenidoTexto ?? leccion.contenidoTexto,
      imagen: imagenUrl,
      videoUrl,
      archivos: archivosUrls,
    })
    return this.leccionRepository.save(leccion)
  }

  async remove(id: number): Promise<void> {
    const leccion = await this.findOne(id)

    if (leccion.archivos && leccion.archivos.length > 0) {
      const bucket = process.env.SUPABASE_BUCKET as string
      const filesToDelete = leccion.archivos
        .map(url => {
          const start = url.indexOf(`/${bucket}/`)
          if (start === -1) return null
          return url.substring(start + bucket.length + 2)
        })
        .filter(Boolean) as string[]
      if (filesToDelete.length > 0) {
        await supabase.storage.from(bucket).remove(filesToDelete)
      }
    }

    await this.leccionRepository.remove(leccion)
  }
}
