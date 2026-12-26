import type { FastifyReply, FastifyRequest } from 'fastify';
import jwt from 'jsonwebtoken';
import { env } from './env';
import { unauthorized } from './errors';

export const AUTH_COOKIE = 'tailor_token';
const TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;

export interface AuthPayload {
  sub: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    userId?: string;
  }
}

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId } satisfies AuthPayload, env.jwtSecret, { expiresIn: TOKEN_TTL_SECONDS });
}

export function setAuthCookie(reply: FastifyReply, token: string): void {
  reply.setCookie(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: TOKEN_TTL_SECONDS,
    secure: false,
  });
}

export function clearAuthCookie(reply: FastifyReply): void {
  reply.clearCookie(AUTH_COOKIE, { path: '/' });
}

/** preHandler: требует валидную cookie с JWT и кладёт userId в request. */
export async function requireAuth(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  const token = request.cookies[AUTH_COOKIE];
  if (!token) throw unauthorized();
  try {
    const payload = jwt.verify(token, env.jwtSecret) as AuthPayload;
    if (!payload || typeof payload.sub !== 'string') throw new Error('bad payload');
    request.userId = payload.sub;
  } catch {
    throw unauthorized('Сессия истекла — войдите заново');
  }
}

/** Возвращает id текущего пользователя (после requireAuth). */
export function currentUserId(request: FastifyRequest): string {
  if (!request.userId) throw unauthorized();
  return request.userId;
}
