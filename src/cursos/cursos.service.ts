import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Curso } from './entities/curso.entity';
import { ModulosService } from 'src/modulos/modulos.service';
import { supabase } from '../supabase.client';
import type { Express } from 'express';

@Injectable()
export class CursosService {
  constructor(
    @InjectRepository(Curso)
    private readonly cursosRepository: Repository<Curso>,
    private readonly modulosService: ModulosService,
  ) {}

  private async subirImagen(file: Express.Multer.File, carpeta: string): Promise<string> {
  const filename = `${Date.now()}-${file.originalname.replace(/\s/g, '_')}`;
  const filepath = `${carpeta}/${filename}`;
  
  const { data, error } = await supabase.storage
    .from(process.env.SUPABASE_BUCKET as string)
    .upload(filepath, file.buffer, { contentType: file.mimetype, upsert: true });

  console.log('Upload result:', { data, error }); // ← agrega esto

  const { data: urlData } = supabase.storage
    .from(process.env.SUPABASE_BUCKET as string)
    .getPublicUrl(filepath);

  console.log('Public URL:', urlData.publicUrl); // ← y esto

  return urlData.publicUrl;
}

  async createWithFile(body: any, imageFile?: Express.Multer.File): Promise<Curso> {
    let imagenUrl = body.imagen || null;
    if (imageFile) {
      imagenUrl = await this.subirImagen(imageFile, 'cursos');
    }
    const curso = this.cursosRepository.create({
      titulo: body.titulo,
      descripcion: body.descripcion,
      imagen: imagenUrl,
    });
    return this.cursosRepository.save(curso);
  }

  async updateWithFile(id: number, body: any, imageFile?: Express.Multer.File): Promise<Curso> {
    const curso = await this.findOne(id);
    let imagenUrl = body.imagen !== undefined ? body.imagen : curso.imagen;
    if (imageFile) {
      imagenUrl = await this.subirImagen(imageFile, 'cursos');
    }
    Object.assign(curso, { titulo: body.titulo, descripcion: body.descripcion, imagen: imagenUrl });
    return this.cursosRepository.save(curso);
  }

  async findAll(): Promise<Curso[]> {
    return this.cursosRepository.find({ relations: ['modulos'] });
  }

  async findOne(id: number): Promise<Curso> {
    const curso = await this.cursosRepository.findOne({ where: { id }, relations: ['modulos', 'modulos.lecciones'] });
    if (!curso) throw new NotFoundException('Curso not found');
    return curso;
  }

  async remove(id: number): Promise<void> {
    const curso = await this.findOne(id);
    const modulos = curso.modulos || [];
    for (const modulo of modulos) {
      await this.modulosService.remove(modulo.id);
    }
    await this.cursosRepository.remove(curso);
  }
}
