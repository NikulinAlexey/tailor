import bcrypt from 'bcryptjs';
import type { FastifyInstance } from 'fastify';
import { loginSchema, registerSchema } from '@tailor/shared';
import { clearAuthCookie, currentUserId, requireAuth, setAuthCookie, signToken } from '../auth';
import { prisma } from '../db';
import { toUserDto } from '../dto';
import { badRequest, conflict, notFound, unauthorized, zodMessage } from '../errors';

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/auth/register', async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) throw badRequest(zodMessage(parsed.error));
    const { email, password, name } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw conflict('Пользователь с таким email уже зарегистрирован');

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { email, passwordHash, name: name && name.length > 0 ? name : null },
    });
    setAuthCookie(reply, signToken(user.id));
    return reply.code(201).send({ user: toUserDto(user) });
  });

  app.post('/api/auth/login', async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) throw badRequest(zodMessage(parsed.error));
    const { email, password } = parsed.data;

    const user = await prisma.user.findUnique({ where: { email } });
    const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || !ok) throw unauthorized('Неверный email или пароль');

    setAuthCookie(reply, signToken(user.id));
    return reply.send({ user: toUserDto(user) });
  });

  app.post('/api/auth/logout', async (_request, reply) => {
    clearAuthCookie(reply);
    return reply.send({ ok: true });
  });

  app.get('/api/auth/me', { preHandler: requireAuth }, async (request) => {
    const user = await prisma.user.findUnique({ where: { id: currentUserId(request) } });
    if (!user) throw notFound('Пользователь не найден');
    return { user: toUserDto(user) };
  });
}
