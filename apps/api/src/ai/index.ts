import type { GarmentAnalysis } from '@tailor/shared';
import { openAiEnabled } from '../env';
import { heuristicAnalysis } from './heuristic';
import { analyzeWithOpenAI } from './openai';
import type { AnalyzeInput } from './types';

export type { AnalyzeInput, AnalyzePhoto } from './types';
export { heuristicAnalysis } from './heuristic';

/**
 * Распознавание изделия по фото.
 * Если подключён OpenAI (AI_PROVIDER=auto|openai и задан OPENAI_API_KEY) — пробуем его;
 * при ошибке или отсутствии ключа аккуратно откатываемся в локальный режим и помечаем это в notice.
 */
export async function analyzeGarment(input: AnalyzeInput): Promise<GarmentAnalysis> {
  if (openAiEnabled()) {
    try {
      return await analyzeWithOpenAI(input);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      const fallback = heuristicAnalysis(input.garmentType);
      return {
        ...fallback,
        notice: `Не удалось получить ответ от OpenAI (${reason.slice(0, 180)}). Использован локальный режим: тип изделия взят из проекта, детали — по базовому шаблону. Проверьте элементы вручную.`,
      };
    }
  }
  return heuristicAnalysis(input.garmentType);
}
