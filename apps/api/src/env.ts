import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
/** Корень репозитория (apps/api/src → ../../..) */
export const ROOT_DIR = path.resolve(here, '../../..');
export const API_DIR = path.resolve(here, '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(`Не задана переменная окружения ${name}. Проверьте файл .env в корне проекта.`);
  }
  return value;
}

export type AiProviderSetting = 'auto' | 'mock' | 'openai';

function parseAiProvider(raw: string | undefined): AiProviderSetting {
  const v = (raw ?? 'auto').trim().toLowerCase();
  if (v === 'mock' || v === 'openai' || v === 'auto') return v;
  return 'auto';
}

export const env = {
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: process.env.JWT_SECRET?.trim() || 'tailor-local-dev-secret',
  port: Number(process.env.API_PORT ?? 4000),
  uploadsDir: path.isAbsolute(process.env.UPLOADS_DIR ?? '')
    ? (process.env.UPLOADS_DIR as string)
    : path.resolve(API_DIR, process.env.UPLOADS_DIR ?? 'uploads'),
  aiProvider: parseAiProvider(process.env.AI_PROVIDER),
  openaiApiKey: process.env.OPENAI_API_KEY?.trim() || '',
  openaiModel: process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
  webOrigin: process.env.WEB_ORIGIN?.trim() || 'http://localhost:5173',
} as const;

/** Реальный Vision-провайдер будет использован при таком сочетании настроек. */
export function openAiEnabled(): boolean {
  if (env.aiProvider === 'mock') return false;
  if (env.aiProvider === 'openai') return env.openaiApiKey.length > 0;
  return env.openaiApiKey.length > 0;
}

export function aiModeLabel(): string {
  if (openAiEnabled()) return `openai:${env.openaiModel}`;
  if (env.aiProvider === 'openai') return 'mock (OPENAI_API_KEY не задан)';
  return 'mock (локальная эвристика)';
}
