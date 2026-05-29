import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { Quiz } from './entities/quiz.entity'
import { CreateQuizDto } from './dto/create-quiz.dto'
import { UpdateQuizDto } from './dto/update-quiz.dto'
import { Leccion } from 'src/leccion/entities/leccion.entity'
import { Pregunta } from './entities/pregunta.entity'
import { Opcion } from './entities/opcion.entity'
import { QuizResultado } from './entities/quiz-resultado.entity'
import { User } from 'src/users/entities/user.entity'

type SubmitAnswer = { preguntaId: number; opcionId: number }
export type SubmitPayload = { userId: number; answers: SubmitAnswer[] }

@Injectable()
export class QuizService {
  constructor(
    @InjectRepository(Quiz) private quizRepo: Repository<Quiz>,
    @InjectRepository(Leccion) private leccionRepo: Repository<Leccion>,
    @InjectRepository(Pregunta) private preguntaRepo: Repository<Pregunta>,
    @InjectRepository(Opcion) private opcionRepo: Repository<Opcion>,
    @InjectRepository(QuizResultado) private resultadoRepo: Repository<QuizResultado>,
    @InjectRepository(User) private userRepo: Repository<User>,
  ) {}

  async create(dto: CreateQuizDto) {
    const leccion = await this.leccionRepo.findOne({ where: { id: dto.leccionId } })
    if (!leccion) throw new NotFoundException('Leccion no encontrada')

    const quiz = this.quizRepo.create({
      minCorrectas: dto.minCorrectas,
      puntos: dto.puntos ?? 0,
      leccion,
      preguntas: dto.preguntas.map((p) =>
        this.preguntaRepo.create({
          texto: p.texto,
          opciones: p.opciones.map((o) => this.opcionRepo.create(o)),
        }),
      ),
    })

    return this.quizRepo.save(quiz)
  }

  async findAll() {
    return this.quizRepo.find({
      relations: ['leccion', 'preguntas', 'preguntas.opciones'],
      order: { id: 'DESC' },
    })
  }

  async findOne(id: number) {
    const quiz = await this.quizRepo.findOne({
      where: { id },
      relations: ['leccion', 'preguntas', 'preguntas.opciones'],
    })
    if (!quiz) throw new NotFoundException('Quiz no encontrado')
    return quiz
  }

  async update(id: number, dto: UpdateQuizDto) {
    const quiz = await this.findOne(id)
    Object.assign(quiz, {
      minCorrectas: dto.minCorrectas ?? quiz.minCorrectas,
      puntos: dto.puntos ?? quiz.puntos,
    })
    return this.quizRepo.save(quiz)
  }

  async remove(id: number) {
    const quiz = await this.findOne(id)
    await this.quizRepo.remove(quiz)
    return { message: 'Quiz eliminado correctamente' }
  }

  async submit(quizId: number, payload: SubmitPayload) {
    const { userId, answers } = payload

    const quiz = await this.quizRepo.findOne({
      where: { id: quizId },
      relations: ['preguntas', 'preguntas.opciones'],
    })
    if (!quiz) throw new NotFoundException('Quiz no encontrado')

    const user = await this.userRepo.findOne({ where: { id: userId } })
    if (!user) throw new NotFoundException('Usuario no encontrado')

    const existente = await this.resultadoRepo.findOne({
      where: { user: { id: userId }, quiz: { id: quizId } },
      relations: ['user', 'quiz'],
    })
    if (existente) throw new ForbiddenException('El quiz ya fue realizado por este usuario')

    const opcionesPorPregunta = new Map<number, Opcion>()
    quiz.preguntas.forEach((preg) => {
      preg.opciones.forEach((op) => opcionesPorPregunta.set(op.id, op))
    })

    let correctas = 0
    for (const { preguntaId, opcionId } of answers) {
      const opcion = opcionesPorPregunta.get(opcionId)
      if (opcion && opcion.correcta) correctas += 1
    }

    const aprobado = correctas >= quiz.minCorrectas

    const resultado = this.resultadoRepo.create({ user, quiz, correctas, aprobado })
    await this.resultadoRepo.save(resultado)

    if (aprobado && quiz.puntos > 0) {
      user.points = (user.points ?? 0) + quiz.puntos
      await this.userRepo.save(user)
    }

    return {
      quizId,
      userId,
      correctas,
      total: quiz.preguntas.length,
      minCorrectas: quiz.minCorrectas,
      aprobado,
      puntosOtorgados: aprobado ? quiz.puntos : 0,
      puntosUsuario: user.points ?? 0,
    }
  }

  async getResultado(userId: number, quizId: number) {
    const resultado = await this.resultadoRepo.findOne({
      where: { user: { id: userId }, quiz: { id: quizId } },
      relations: ['quiz', 'user'],
    })
    if (!resultado) return null
    return resultado
  }

  async getAllResultados() {
    const resultados = await this.resultadoRepo.find({
      relations: [
        'user', 'user.role', 'quiz',
        'quiz.leccion', 'quiz.leccion.modulo',
        'quiz.leccion.modulo.curso', 'quiz.preguntas',
      ],
      order: { createdAt: 'DESC' },
    })

    return resultados.map(r => ({
      id: r.id,
      aprobado: r.aprobado,
      correctas: r.correctas,
      totalPreguntas: r.quiz?.preguntas?.length ?? 0,
      minCorrectas: r.quiz?.minCorrectas ?? 0,
      fecha: r.createdAt,
      usuario: {
        id: r.user?.id,
        name: r.user?.name,
        email: r.user?.email,
        role: r.user?.role?.name ?? '',
        etiqueta: r.user?.etiqueta ?? null,
      },
      evaluacion: {
        id: r.quiz?.id,
        leccionId: r.quiz?.leccion?.id,
        leccionTitulo: r.quiz?.leccion?.titulo ?? '—',
        moduloTitulo: r.quiz?.leccion?.modulo?.titulo ?? '—',
        cursoTitulo: r.quiz?.leccion?.modulo?.curso?.titulo ?? '—',
      },
    }))
  }

  async getHistorialUsuario(userId: number) {
    const todosLosQuizzes = await this.quizRepo.find({
      relations: ['leccion', 'leccion.modulo', 'leccion.modulo.curso', 'preguntas'],
      order: { id: 'ASC' },
    })

    const resultados = await this.resultadoRepo.find({
      where: { user: { id: userId } },
      relations: ['quiz'],
    })

    const resultadoMap = new Map(resultados.map(r => [r.quiz.id, r]))
    const cursoMap = new Map<number, any>()

    for (const quiz of todosLosQuizzes) {
      const curso = quiz.leccion?.modulo?.curso
      const modulo = quiz.leccion?.modulo
      const leccion = quiz.leccion
      if (!curso || !modulo || !leccion) continue

      if (!cursoMap.has(curso.id)) {
        cursoMap.set(curso.id, {
          cursoId: curso.id,
          cursoTitulo: curso.titulo,
          cursoImagen: curso.imagen ?? null,
          evaluaciones: [],
        })
      }

      const resultado = resultadoMap.get(quiz.id)
      cursoMap.get(curso.id).evaluaciones.push({
        quizId: quiz.id,
        leccionId: leccion.id,
        leccionTitulo: leccion.titulo,
        moduloTitulo: modulo.titulo,
        totalPreguntas: quiz.preguntas?.length ?? 0,
        minCorrectas: quiz.minCorrectas,
        respondido: !!resultado,
        aprobado: resultado?.aprobado ?? null,
        correctas: resultado?.correctas ?? null,
        fecha: resultado?.createdAt ?? null,
      })
    }

    return Array.from(cursoMap.values()).map(g => ({
      ...g,
      totalEvaluaciones: g.evaluaciones.length,
      respondidas: g.evaluaciones.filter((e: any) => e.respondido).length,
      aprobadas: g.evaluaciones.filter((e: any) => e.aprobado).length,
      pendientes: g.evaluaciones.filter((e: any) => !e.respondido).length,
    }))
  }

  async resetResultado(userId: number, quizId: number) {
    const resultado = await this.resultadoRepo.findOne({
      where: { user: { id: userId }, quiz: { id: quizId } },
      relations: ['user', 'quiz'],
    })
    if (!resultado) throw new NotFoundException('No se encontró el resultado para este usuario y evaluación')

    if (resultado.aprobado && resultado.quiz?.puntos > 0) {
      const user = resultado.user
      user.points = Math.max(0, (user.points ?? 0) - resultado.quiz.puntos)
      await this.userRepo.save(user)
    }

    await this.resultadoRepo.remove(resultado)
    return { message: 'Evaluación desbloqueada correctamente' }
  }

  async getProgresoUsuarios() {
    // Todos los usuarios (solo rol empleado/user)
    const usuarios = await this.userRepo.find({ relations: ['role'] })
    const empleados = usuarios.filter(u => u.role?.name?.toLowerCase() !== 'admin')

    // Total de quizzes en el sistema
    const totalQuizzes = await this.quizRepo.count()

    // Todos los resultados
    const todosResultados = await this.resultadoRepo.find({
      relations: ['user', 'quiz'],
    })

    return empleados.map(u => {
      const resultadosUsuario = todosResultados.filter(r => r.user?.id === u.id)
      const aprobados = resultadosUsuario.filter(r => r.aprobado).length
      const respondidos = resultadosUsuario.length
      const pendientes = Math.max(0, totalQuizzes - respondidos)
      const tasa = respondidos > 0 ? Math.round((aprobados / respondidos) * 100) : 0

      return {
        id: u.id,
        name: u.name,
        email: u.email,
        activo: u.activo,
        etiqueta: u.etiqueta ?? null,
        role: u.role?.name ?? '',
        totalQuizzes,
        respondidos,
        aprobados,
        pendientes,
        tasa,
        ultimaActividad: resultadosUsuario.length > 0
          ? resultadosUsuario.sort((a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            )[0].createdAt
          : null,
      }
    })
  }
}
