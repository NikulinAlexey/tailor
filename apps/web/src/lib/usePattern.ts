import { useMemo } from 'react';
import { generatePattern, type PatternSet } from '@tailor/pattern-engine';
import { buildSheetLayout, type PdfLayout } from '@tailor/pdf';
import type { GarmentType, PatternParams, PdfSettings } from '@tailor/shared';
import { hasBuildParams } from './format';

export interface PatternProjection {
  pattern: PatternSet | null;
  layout: PdfLayout | null;
  error: string | null;
}

/** Строит лекала и раскладку листов A4 из параметров проекта и настроек PDF. */
export function buildProjection(
  type: GarmentType,
  params: PatternParams | null | undefined,
  settings: PdfSettings,
): PatternProjection {
  if (!params || !hasBuildParams(type, params)) return { pattern: null, layout: null, error: null };
  try {
    const pattern = generatePattern(type, { ...params, pdf: settings }, { pdf: settings });
    const layout = buildSheetLayout(pattern, settings);
    return { pattern, layout, error: null };
  } catch (err) {
    return {
      pattern: null,
      layout: null,
      error: err instanceof Error ? err.message : 'Не удалось построить лекала по этим параметрам',
    };
  }
}

export function usePatternProjection(
  type: GarmentType,
  params: PatternParams | null | undefined,
  settings: PdfSettings,
): PatternProjection {
  return useMemo(() => buildProjection(type, params, settings), [type, params, settings]);
}

/** Стабильный ключ объекта (порядок ключей не важен — jsonb из БД может менять порядок). */
export function canonicalKey(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map(canonicalKey).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalKey(obj[k])}`).join(',')}}`;
}
