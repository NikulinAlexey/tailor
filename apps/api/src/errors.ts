import { ZodError } from 'zod';

/** Ошибка с HTTP-статусом и понятным пользователю сообщением. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function badRequest(message: string): AppError {
  return new AppError(400, message);
}

export function unauthorized(message = 'Требуется вход в аккаунт'): AppError {
  return new AppError(401, message);
}

export function forbidden(message = 'Нет доступа'): AppError {
  return new AppError(403, message);
}

export function notFound(message = 'Не найдено'): AppError {
  return new AppError(404, message);
}

export function conflict(message: string): AppError {
  return new AppError(409, message);
}

/** Достаёт первое осмысленное сообщение из ошибки валидации zod. */
export function zodMessage(err: ZodError): string {
  const issue = err.issues[0];
  if (!issue) return 'Некорректные данные';
  const path = issue.path.join('.');
  return path ? `${path}: ${issue.message}` : issue.message;
}
