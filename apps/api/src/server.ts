import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import Fastify from 'fastify';
import { ZodError } from 'zod';
import { MAX_PHOTO_MB } from '@tailor/shared';
import { prisma } from './db';
import { aiModeLabel, env } from './env';
import { AppError, zodMessage } from './errors';
import { authRoutes } from './routes/auth';
import { projectRoutes } from './routes/projects';

const app = Fastify({
  logger: {
    level: process.env.LOG_LEVEL ?? 'info',
  },
});

await app.register(cors, {
  origin: [env.webOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173'],
  credentials: true,
});

await app.register(cookie);

await app.register(multipart, {
  limits: {
    fileSize: MAX_PHOTO_MB * 1024 * 1024,
    files: 1,
    fields: 10,
  },
});

app.setErrorHandler((err, request, reply) => {
  if (err instanceof AppError) {
    return reply.code(err.status).send({ error: err.message });
  }
  if (err instanceof ZodError) {
    return reply.code(400).send({ error: zodMessage(err) });
  }
  const e = err as { statusCode?: number; code?: string; message?: string };
  if (e.code === 'FST_REQ_FILE_TOO_LARGE') {
    return reply.code(400).send({ error: `Файл больше ${MAX_PHOTO_MB} МБ` });
  }
  if (e.statusCode && e.statusCode >= 400 && e.statusCode < 500) {
    return reply.code(e.statusCode).send({ error: e.message ?? 'Некорректный запрос' });
  }
  request.log.error(err);
  return reply.code(500).send({ error: 'Внутренняя ошибка сервера' });
});

app.setNotFoundHandler((_request, reply) => {
  return reply.code(404).send({ error: 'Не найдено' });
});

app.get('/api/health', async () => ({
  ok: true,
  ai: aiModeLabel(),
  time: new Date().toISOString(),
}));

await app.register(authRoutes);
await app.register(projectRoutes);

async function shutdown(signal: string): Promise<void> {
  app.log.info(`Получен ${signal}, останавливаем сервер…`);
  try {
    await app.close();
    await prisma.$disconnect();
  } finally {
    process.exit(0);
  }
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

try {
  await app.listen({ port: env.port, host: '127.0.0.1' });
  app.log.info(`AI-режим: ${aiModeLabel()}; загрузки: ${env.uploadsDir}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
