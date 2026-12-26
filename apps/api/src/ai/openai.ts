import {
  ELEMENT_DEFS,
  GARMENT_META,
  HAT_HEAD_MAX,
  HAT_HEAD_MIN,
  TOY_HEIGHT_MAX,
  TOY_HEIGHT_MIN,
  garmentAnalysisSchema,
  isClothingSize,
  type GarmentAnalysis,
  type GarmentType,
} from '@tailor/shared';
import { env } from '../env';
import { zodMessage } from '../errors';
import type { AnalyzeInput } from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function buildSystemPrompt(garmentType: GarmentType): string {
  const defs = ELEMENT_DEFS[garmentType];
  const elementLines = defs.map((d) => `  - "${d.key}": ${d.label}${d.hint ? ` (${d.hint})` : ''}`).join('\n');
  return [
    'Ты — опытный технолог-конструктор швейного производства.',
    'По 1–3 фотографиям изделия ты определяешь фасон и элементы кроя и возвращаешь СТРОГО JSON без пояснений и без markdown.',
    `Пользователь уже выбрал категорию изделия: ${GARMENT_META[garmentType].label} (${garmentType}). Не меняй категорию.`,
    'Формат ответа:',
    '{',
    '  "styleName": "краткое название фасона на русском, до 60 символов",',
    '  "summary": "2–3 предложения: силуэт, застёжка, воротник/капюшон, рукава, карманы, подкладка, что видно на фото",',
    '  "confidence": число от 0 до 1 — уверенность в распознавании,',
    '  "elements": [ { "key": "...", "present": true|false }, ... ],',
    '  "recommended": { ... },',
    '  "warnings": [ "что проверить или уточнить вручную" ]',
    '}',
    'Допустимые элементы (key) и их наличие определи по фото:',
    elementLines,
    garmentType === 'JACKET' || garmentType === 'PANTS'
      ? 'В "recommended" укажи "size": один из "S", "M", "L", "XL", "XXL" — наиболее вероятный размер изделия на фото.'
      : garmentType === 'HAT'
        ? 'В "recommended" укажи "head": обхват головы в см (число от 44 до 62), если его можно оценить, иначе 56.'
        : 'В "recommended" укажи "height": желаемую высоту игрушки в см (число от 12 до 60), если её можно оценить, иначе 25.',
    'Если по фото элемент не виден или не уверен — ставь present: false и добавь предупреждение в warnings.',
    'Пиши по-русски. Не придумывай детали, которых не видно на фото.',
  ].join('\n');
}

function buildUserText(garmentType: GarmentType, photoCount: number): string {
  return `Категория: ${GARMENT_META[garmentType].label}. На фото ${photoCount} шт. (вид спереди, сзади и/или деталь). Определи фасон и элементы кроя, верни JSON по заданной схеме.`;
}

/** Распознавание через OpenAI Chat Completions (vision). Ключ остаётся на сервере. */
export async function analyzeWithOpenAI(input: AnalyzeInput): Promise<GarmentAnalysis> {
  const { garmentType, photos } = input;
  const body = {
    model: env.openaiModel,
    temperature: 0.2,
    max_tokens: 900,
    response_format: { type: 'json_object' as const },
    messages: [
      { role: 'system' as const, content: buildSystemPrompt(garmentType) },
      {
        role: 'user' as const,
        content: [
          { type: 'text' as const, text: buildUserText(garmentType, photos.length) },
          ...photos.map((p) => ({
            type: 'image_url' as const,
            image_url: { url: `data:${p.mimeType};base64,${p.data.toString('base64')}`, detail: 'low' as const },
          })),
        ],
      },
    ],
  };

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.openaiApiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`OpenAI ответил ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const content = json.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || content.trim() === '') throw new Error('OpenAI вернул пустой ответ');

  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(content) as Record<string, unknown>;
  } catch {
    throw new Error('OpenAI вернул не-JSON ответ');
  }

  // Элементы: берём только известные ключи категории, недостающие заполняем по умолчанию
  const presentByKey = new Map<string, boolean>();
  if (Array.isArray(raw.elements)) {
    for (const el of raw.elements) {
      if (el && typeof el === 'object') {
        const rec = el as Record<string, unknown>;
        if (typeof rec.key === 'string') presentByKey.set(rec.key, rec.present === true);
      }
    }
  }
  const elements = ELEMENT_DEFS[garmentType].map((def) => ({
    key: def.key,
    label: def.label,
    present: presentByKey.get(def.key) ?? def.default,
  }));

  // Рекомендованные параметры
  const recRaw = (raw.recommended && typeof raw.recommended === 'object' ? raw.recommended : {}) as Record<string, unknown>;
  const recommended: GarmentAnalysis['recommended'] = {};
  if (garmentType === 'JACKET' || garmentType === 'PANTS') {
    if (isClothingSize(recRaw.size)) recommended.size = recRaw.size;
  } else if (garmentType === 'HAT') {
    const h = Number(recRaw.head);
    if (Number.isFinite(h)) recommended.head = clamp(Math.round(h), HAT_HEAD_MIN, HAT_HEAD_MAX);
  } else {
    const h = Number(recRaw.height);
    if (Number.isFinite(h)) recommended.height = clamp(Math.round(h), TOY_HEIGHT_MIN, TOY_HEIGHT_MAX);
  }

  const warnings = Array.isArray(raw.warnings)
    ? raw.warnings.filter((w): w is string => typeof w === 'string' && w.trim() !== '').map((w) => w.trim().slice(0, 300))
    : [];

  const styleName =
    typeof raw.styleName === 'string' && raw.styleName.trim() !== ''
      ? raw.styleName.trim().slice(0, 120)
      : `${GARMENT_META[garmentType].label} — фасон по фото`;
  const summary = typeof raw.summary === 'string' ? raw.summary.trim().slice(0, 800) : '';
  const confidenceRaw = Number(raw.confidence);
  const confidence = Number.isFinite(confidenceRaw) ? clamp(confidenceRaw, 0, 1) : 0.6;

  const parsed = garmentAnalysisSchema.safeParse({
    garmentType,
    styleName,
    summary,
    confidence,
    elements,
    recommended,
    warnings,
    provider: 'openai',
  });
  if (!parsed.success) throw new Error(`Некорректный ответ модели: ${zodMessage(parsed.error)}`);
  return parsed.data;
}
