/**
 * Запускает Prisma CLI из воркспейса apps/api с переменными окружения из корневого .env.
 * Использование: node scripts/prisma-run.mjs db push --skip-generate
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
dotenv.config({ path: path.join(root, '.env') });

const prismaCli = path.join(root, 'node_modules', 'prisma', 'build', 'index.js');
const result = spawnSync(process.execPath, [prismaCli, ...process.argv.slice(2)], {
  stdio: 'inherit',
  cwd: path.join(root, 'apps', 'api'),
  env: process.env,
});
process.exit(result.status ?? 1);
