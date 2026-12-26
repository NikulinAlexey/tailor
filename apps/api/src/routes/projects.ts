import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rm, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Prisma, type Photo } from '@prisma/client';
import {
  MAX_PHOTOS,
  MAX_PHOTO_MB,
  photoKindSchema,
  projectCreateSchema,
  projectUpdateSchema,
  type GarmentAnalysis,
  type PatternParams,
} from '@tailor/shared';
import { analyzeGarment } from '../ai';
import { currentUserId, requireAuth } from '../auth';
import { prisma } from '../db';
import { toProjectDto } from '../dto';
import { env } from '../env';
import { badRequest, notFound, zodMessage } from '../errors';

type ProjectWithPhotos = Prisma.ProjectGetPayload<{ include: { photos: true } }>;

/** Определяет формат изображения по сигнатуре файла (не доверяем расширению и mime от клиента). */
function detectImage(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

function projectDir(projectId: string): string {
  return path.join(env.uploadsDir, projectId);
}

function photoPath(projectId: string, storedName: string): string {
  return path.join(projectDir(projectId), storedName);
}

async function getOwnedProject(userId: string, projectId: string): Promise<ProjectWithPhotos> {
  const project = await prisma.project.findFirst({
    where: { id: projectId, userId },
    include: { photos: true },
  });
  if (!project) throw notFound('Проект не найден');
  return project;
}

function reloadProject(projectId: string): Promise<ProjectWithPhotos> {
  return prisma.project.findUniqueOrThrow({ where: { id: projectId }, include: { photos: true } });
}

function parseIdParam(request: FastifyRequest, key: string): string {
  const params = request.params as Record<string, string | undefined>;
  const value = params[key];
  if (!value) throw badRequest('Не указан идентификатор');
  return value;
}

export async function projectRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireAuth);

  /* ------------------------------ Проекты ------------------------------ */

  app.get('/api/projects', async (request) => {
    const userId = currentUserId(request);
    const projects = await prisma.project.findMany({
      where: { userId },
      include: { photos: true },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
    return { projects: projects.map(toProjectDto) };
  });

  app.post('/api/projects', async (request, reply) => {
    const userId = currentUserId(request);
    const parsed = projectCreateSchema.safeParse(request.body);
    if (!parsed.success) throw badRequest(zodMessage(parsed.error));
    const project = await prisma.project.create({
      data: { userId, title: parsed.data.title, garmentType: parsed.data.garmentType },
      include: { photos: true },
    });
    return reply.code(201).send({ project: toProjectDto(project) });
  });

  app.get('/api/projects/:id', async (request) => {
    const project = await getOwnedProject(currentUserId(request), parseIdParam(request, 'id'));
    return { project: toProjectDto(project) };
  });

  app.patch('/api/projects/:id', async (request) => {
    const userId = currentUserId(request);
    const project = await getOwnedProject(userId, parseIdParam(request, 'id'));
    const parsed = projectUpdateSchema.safeParse(request.body);
    if (!parsed.success) throw badRequest(zodMessage(parsed.error));
    const patch = parsed.data;

    const data: Prisma.ProjectUpdateInput = {};
    let status = patch.status ?? project.status;

    if (patch.title !== undefined) data.title = patch.title;
    if (patch.garmentType !== undefined && patch.garmentType !== project.garmentType) {
      data.garmentType = patch.garmentType;
      // Смена категории делает прежнее распознавание неактуальным
      data.analysis = Prisma.DbNull;
      if (patch.status === undefined) status = project.photos.length > 0 ? 'UPLOADED' : 'DRAFT';
    }
    if (patch.params !== undefined) {
      data.params = patch.params as Prisma.InputJsonValue;
      if (patch.status === undefined && (status === 'RECOGNIZED' || status === 'CONFIRMED')) {
        status = 'CONFIRMED';
      }
    }
    if (patch.status !== undefined) status = patch.status;
    if (status !== project.status) data.status = status;

    await prisma.project.update({ where: { id: project.id }, data });
    const updated = await reloadProject(project.id);
    return { project: toProjectDto(updated) };
  });

  app.delete('/api/projects/:id', async (request, reply) => {
    const userId = currentUserId(request);
    const project = await getOwnedProject(userId, parseIdParam(request, 'id'));
    await prisma.project.delete({ where: { id: project.id } });
    await rm(projectDir(project.id), { recursive: true, force: true }).catch(() => undefined);
    return reply.code(204).send();
  });

  /* ------------------------------- Фото -------------------------------- */

  app.post('/api/projects/:id/photos', async (request, reply) => {
    const userId = currentUserId(request);
    const project = await getOwnedProject(userId, parseIdParam(request, 'id'));
    if (project.photos.length >= MAX_PHOTOS) {
      throw badRequest(`Можно загрузить не более ${MAX_PHOTOS} фотографий. Удалите лишнюю, чтобы добавить новую.`);
    }

    let fileBuf: Buffer | null = null;
    let filename = 'photo';
    let kindRaw: string | undefined;

    try {
      const parts = request.parts();
      for await (const part of parts) {
        if (part.type === 'file') {
          if (fileBuf) {
            part.file.resume();
            continue;
          }
          const chunks: Buffer[] = [];
          for await (const chunk of part.file) chunks.push(chunk as Buffer);
          if (part.file.truncated) throw badRequest(`Файл больше ${MAX_PHOTO_MB} МБ`);
          fileBuf = Buffer.concat(chunks);
          filename = part.filename || 'photo';
        } else if (part.fieldname === 'kind') {
          kindRaw = String(part.value);
        }
      }
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'FST_REQ_FILE_TOO_LARGE' || code === 'FST_FILES_LIMIT') {
        throw badRequest(`Файл больше ${MAX_PHOTO_MB} МБ или загружено больше одного файла`);
      }
      throw err;
    }

    if (!fileBuf || fileBuf.length === 0) throw badRequest('Файл фотографии не передан');
    if (fileBuf.length > MAX_PHOTO_MB * 1024 * 1024) throw badRequest(`Файл больше ${MAX_PHOTO_MB} МБ`);

    const detected = detectImage(fileBuf);
    if (!detected) throw badRequest('Поддерживаются только изображения JPEG, PNG и WebP');

    let kind: Photo['kind'] = null;
    if (kindRaw !== undefined && kindRaw !== '') {
      const parsedKind = photoKindSchema.safeParse(kindRaw);
      if (!parsedKind.success) throw badRequest('Неизвестный тип фото (допустимо: FRONT, BACK, DETAIL)');
      kind = parsedKind.data;
    }

    const storedName = `${randomUUID()}.${detected.ext}`;
    await mkdir(projectDir(project.id), { recursive: true });
    await writeFile(photoPath(project.id, storedName), fileBuf);

    const originalName = path.basename(filename).slice(0, 200) || `photo.${detected.ext}`;
    await prisma.$transaction([
      prisma.photo.create({
        data: {
          projectId: project.id,
          kind,
          originalName,
          storedName,
          mimeType: detected.mime,
          size: fileBuf.length,
        },
      }),
      // Новое фото делает прежнее распознавание неактуальным
      prisma.project.update({
        where: { id: project.id },
        data: { analysis: Prisma.DbNull, status: 'UPLOADED' },
      }),
    ]);

    const updated = await reloadProject(project.id);
    return reply.code(201).send({ project: toProjectDto(updated) });
  });

  app.delete('/api/projects/:id/photos/:photoId', async (request) => {
    const userId = currentUserId(request);
    const project = await getOwnedProject(userId, parseIdParam(request, 'id'));
    const photoId = parseIdParam(request, 'photoId');
    const photo = project.photos.find((p) => p.id === photoId);
    if (!photo) throw notFound('Фото не найдено');

    await prisma.photo.delete({ where: { id: photo.id } });
    await unlink(photoPath(project.id, photo.storedName)).catch(() => undefined);

    const remaining = project.photos.length - 1;
    await prisma.project.update({
      where: { id: project.id },
      data: {
        analysis: Prisma.DbNull,
        status: remaining > 0 ? 'UPLOADED' : 'DRAFT',
      },
    });
    const updated = await reloadProject(project.id);
    return { project: toProjectDto(updated) };
  });

  app.patch('/api/projects/:id/photos/:photoId', async (request) => {
    const userId = currentUserId(request);
    const project = await getOwnedProject(userId, parseIdParam(request, 'id'));
    const photoId = parseIdParam(request, 'photoId');
    const photo = project.photos.find((p) => p.id === photoId);
    if (!photo) throw notFound('Фото не найдено');
    const body = (request.body ?? {}) as { kind?: unknown };
    const parsedKind = photoKindSchema.safeParse(body.kind);
    if (!parsedKind.success) throw badRequest('Неизвестный тип фото (допустимо: FRONT, BACK, DETAIL)');
    await prisma.photo.update({ where: { id: photo.id }, data: { kind: parsedKind.data } });
    const updated = await reloadProject(project.id);
    return { project: toProjectDto(updated) };
  });

  app.get('/api/projects/:id/photos/:photoId/file', async (request, reply) => {
    const userId = currentUserId(request);
    const project = await getOwnedProject(userId, parseIdParam(request, 'id'));
    const photo = project.photos.find((p) => p.id === parseIdParam(request, 'photoId'));
    if (!photo) throw notFound('Фото не найдено');

    const filePath = photoPath(project.id, photo.storedName);
    try {
      await stat(filePath);
    } catch {
      throw notFound('Файл фото не найден на диске — загрузите фото заново');
    }
    reply.header('Cache-Control', 'private, max-age=3600');
    reply.type(photo.mimeType);
    return reply.send(createReadStream(filePath));
  });

  /* --------------------------- Распознавание --------------------------- */

  app.post('/api/projects/:id/analyze', async (request) => {
    const userId = currentUserId(request);
    const project = await getOwnedProject(userId, parseIdParam(request, 'id'));
    if (project.photos.length === 0) throw badRequest('Сначала загрузите хотя бы одно фото изделия');

    const photos = await Promise.all(
      project.photos.map(async (photo) => {
        try {
          const data = await readFile(photoPath(project.id, photo.storedName));
          return { data, mimeType: photo.mimeType };
        } catch {
          throw notFound(`Файл фото «${photo.originalName}» не найден на диске — удалите его и загрузите заново`);
        }
      }),
    );

    const analysis = await analyzeGarment({ garmentType: project.garmentType, photos });
    await prisma.project.update({
      where: { id: project.id },
      data: { analysis: analysis as unknown as Prisma.InputJsonValue, status: 'RECOGNIZED' },
    });
    const updated = await reloadProject(project.id);
    return { project: toProjectDto(updated) };
  });

  /* ----------------------- Генерация параметров ------------------------ */

  // Небольшая проверка для клиента: вернуть актуальные параметры и анализ (используется при отладке)
  app.get('/api/projects/:id/summary', async (request) => {
    const project = await getOwnedProject(currentUserId(request), parseIdParam(request, 'id'));
    return {
      id: project.id,
      title: project.title,
      garmentType: project.garmentType,
      status: project.status,
      analysis: (project.analysis as GarmentAnalysis | null) ?? null,
      params: (project.params as PatternParams | null) ?? null,
      photoCount: project.photos.length,
    };
  });
}
