import {
  Controller, Get, Post, Patch, Param, Delete,
  UseGuards, UseInterceptors, UploadedFiles, Body,
} from '@nestjs/common'
import { FileFieldsInterceptor } from '@nestjs/platform-express'
import { memoryStorage } from 'multer'
import { LeccionService } from './leccion.service'
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard'
import type { Express } from 'express'

const storage = memoryStorage()

@UseGuards(JwtAuthGuard)
@Controller('leccion')
export class LeccionController {
  constructor(private readonly leccionService: LeccionService) {}

  @Post()
  @UseInterceptors(FileFieldsInterceptor([
    { name: 'archivos', maxCount: 20 },
    { name: 'imagen', maxCount: 1 },
    { name: 'video', maxCount: 1 },
  ], { storage }))
  create(
    @UploadedFiles() files: {
      archivos?: Express.Multer.File[];
      imagen?: Express.Multer.File[];
      video?: Express.Multer.File[];
    },
    @Body() body: any,
  ) {
    return this.leccionService.createWithFiles(body, files || {})
  }

  @Get()
  findAll() {
    return this.leccionService.findAll()
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.leccionService.findOne(+id)
  }

  @Patch(':id')
  @UseInterceptors(FileFieldsInterceptor([
    { name: 'archivos', maxCount: 20 },
    { name: 'imagen', maxCount: 1 },
    { name: 'video', maxCount: 1 },
  ], { storage }))
  update(
    @Param('id') id: string,
    @UploadedFiles() files: {
      archivos?: Express.Multer.File[];
      imagen?: Express.Multer.File[];
      video?: Express.Multer.File[];
    },
    @Body() body: any,
  ) {
    return this.leccionService.updateWithFiles(+id, body, files || {})
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.leccionService.remove(+id)
  }
}
