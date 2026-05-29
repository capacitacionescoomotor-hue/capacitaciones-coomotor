import {
  Controller, Get, Post, Body, Patch, Param, Delete,
  UseGuards, UseInterceptors, UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { CursosService } from './cursos.service';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import type { Express } from 'express';

@UseGuards(JwtAuthGuard)
@Controller('cursos')
export class CursosController {
  constructor(private readonly cursosService: CursosService) {}

  @Post()
  @UseInterceptors(FileInterceptor('imagen', { storage: memoryStorage() }))
  create(
    @UploadedFile() imagen: Express.Multer.File,
    @Body() body: any,
  ) {
    return this.cursosService.createWithFile(body, imagen);
  }

  @Get()
  findAll() {
    return this.cursosService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.cursosService.findOne(+id);
  }

  @Patch(':id')
  @UseInterceptors(FileInterceptor('imagen', { storage: memoryStorage() }))
  update(
    @Param('id') id: string,
    @UploadedFile() imagen: Express.Multer.File,
    @Body() body: any,
  ) {
    return this.cursosService.updateWithFile(+id, body, imagen);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.cursosService.remove(+id);
  }
}
