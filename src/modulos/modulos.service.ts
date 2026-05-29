import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Modulo } from './entities/modulo.entity';
import { Curso } from 'src/cursos/entities/curso.entity';
import { LeccionService } from 'src/leccion/leccion.service';
import { supabase } from '../supabase.client';
import type { Express } from 'express';

@Injectable()
export class ModulosService {
  constructor(
    @InjectRepository(Modulo)
    private readonly modulosRepository: Repository<Modulo>,
    @InjectRepository(Curso)
    private readonly cursosRepository: Repository<Curso>,
    private readonly leccionService: LeccionService,
  ) {}

  private async subirImagen(file: Express.Multer.File, carpeta: string): Promise<string> {
    const filename = `${Date.now()}-${file.originalname.replace(/\s/g, '_')}`;
    const filepath = `${carpeta}/${filename}`;
    await supabase.storage
      .from(process.env.SUPABASE_BUCKET as string)
      .upload(filepath, file.buffer, { contentType: file.mimetype, upsert: true });
    return supabase.storage
      .from(process.env.SUPABASE_BUCKET as string)
      .getPublicUrl(filepath).data.publicUrl;
  }

  async createWithFile(body: any, imageFile?: Express.Multer.File): Promise<Modulo> {
    const curso = await this.cursosRepository.findOne({ where: { id: Number(body.cursoId) } });
    if (!curso) throw new NotFoundException('Curso not found');

    let imagenUrl = body.imagen || null;
    if (imageFile) {
      imagenUrl = await this.subirImagen(imageFile, 'modulos');
    }

    const modulo = this.modulosRepository.create({
      titulo: body.titulo,
      descripcion: body.descripcion,
      imagen: imagenUrl,
      curso,
    });
    return this.modulosRepository.save(modulo);
  }

  async updateWithFile(id: number, body: any, imageFile?: Express.Multer.File): Promise<Modulo> {
    const modulo = await this.findOne(id);
    let imagenUrl = body.imagen !== undefined ? body.imagen : modulo.imagen;
    if (imageFile) {
      imagenUrl = await this.subirImagen(imageFile, 'modulos');
    }
    Object.assign(modulo, { titulo: body.titulo, descripcion: body.descripcion, imagen: imagenUrl });
    return this.modulosRepository.save(modulo);
  }

  async findAll(): Promise<Modulo[]> {
    return this.modulosRepository.find({ relations: ['curso', 'lecciones'] });
  }

  async findOne(id: number): Promise<Modulo> {
    const modulo = await this.modulosRepository.findOne({ where: { id }, relations: ['curso', 'lecciones'] });
    if (!modulo) throw new NotFoundException('Modulo not found');
    return modulo;
  }

  async remove(id: number): Promise<void> {
    const modulo = await this.findOne(id);
    const lecciones = modulo.lecciones || [];
    for (const leccion of lecciones) {
      await this.leccionService.remove(leccion.id);
    }
    await this.modulosRepository.remove(modulo);
  }
}
