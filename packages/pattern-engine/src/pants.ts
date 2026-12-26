import {
  DEFAULT_CLOTHING_SIZE,
  PANTS_SIZE_CHART,
  isClothingSize,
  mergeElements,
  withDefaultPdfSettings,
  type ClothingSize,
  type PantsMeasurements,
  type PatternParams,
} from '@tailor/shared';
import { OutlineBuilder, pt, roundedRectPoints } from './geometry';
import { makePiece, type GenerateOptions, type PatternPiece, type PatternSet } from './piece';

const FIELD_RANGES: Record<keyof PantsMeasurements, [number, number]> = {
  waist: [55, 130],
  hip: [75, 150],
  length: [80, 120],
  seatDepth: [20, 38],
  legOpening: [30, 64],
};

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function resolveMeasurements(params: PatternParams): { size: ClothingSize; m: PantsMeasurements } {
  const size: ClothingSize = isClothingSize(params.size) ? params.size : DEFAULT_CLOTHING_SIZE;
  const base = PANTS_SIZE_CHART[size];
  const overrides = params.measurements ?? {};
  const m = { ...base };
  for (const key of Object.keys(base) as (keyof PantsMeasurements)[]) {
    const raw = overrides[key];
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      const [min, max] = FIELD_RANGES[key];
      m[key] = clamp(raw, min, max);
    }
  }
  return { size, m };
}

export function buildPants(params: PatternParams, options: GenerateOptions = {}): PatternSet {
  const { size, m } = resolveMeasurements(params);
  const elements = mergeElements('PANTS', params.elements);
  const includeWaistband = elements.waistband !== false;
  const includePockets = (elements.sidePockets !== false) && (options.includeDetails ?? true);
  const pdf = withDefaultPdfSettings(options.pdf ?? params.pdf);

  const { waist, hip, length: L, seatDepth: seat, legOpening } = m;

  // --- Передняя половинка ---
  const W = hip / 4 + 0.5;
  const Ww = waist / 4 + 2.0;
  const E = hip / 20 - 0.5;
  const xHemFront = Math.max(8, legOpening / 2 - 1);
  const T1 = pt(Math.max(0, W - Ww), 0);
  const T2 = pt(W + 0.3, 0);
  const A = pt(W, seat);
  const P = pt(W + E, seat + 1.0);
  const I = pt(xHemFront, L);
  const S = pt(0, L);
  const H = pt(0, seat);

  const front = new OutlineBuilder()
    .moveTo(T1)
    .lineTo(T2)
    .curveTo(pt(T2.x, seat * 0.35), pt(W, seat * 0.6), A)
    .curveTo(pt(W + E * 0.15, seat + 0.65), pt(W + E * 0.55, seat + 1.0), P)
    .lineTo(I)
    .lineTo(S)
    .lineTo(H)
    .curveTo(pt(0, seat * 0.55), pt(T1.x * 0.55, seat * 0.3), T1)
    .build();

  // --- Задняя половинка ---
  const Wb = hip / 4 + 1.5;
  const Wwb = waist / 4 + 3.5;
  const Eb = hip / 10 + 0.5;
  const T1b = pt(Math.max(0.4, Wb - Wwb), 0);
  const T2b = pt(Wb + 0.5, -1.8);
  const Ab = pt(Wb, seat);
  const Pb = pt(Wb + Eb, seat + 2.0);
  const Ib = pt(Math.max(9, legOpening / 2 + 1), L);
  const Sb = pt(0, L);
  const Hb = pt(0, seat);

  const back = new OutlineBuilder()
    .moveTo(T1b)
    .lineTo(T2b)
    .curveTo(pt(T2b.x, seat * 0.35), pt(Wb, seat * 0.58), Ab)
    .curveTo(pt(Wb + 0.3, seat + 0.9), pt(Wb + Eb * 0.55, seat + 2.0), Pb)
    .lineTo(Ib)
    .lineTo(Sb)
    .lineTo(Hb)
    .curveTo(pt(0, seat * 0.55), pt(T1b.x * 0.55, seat * 0.3), T1b)
    .build();

  const notchY = seat + (L - seat) * 0.5;

  const pieces: PatternPiece[] = [];
  const add = (p: Parameters<typeof makePiece>[0]) => pieces.push(makePiece(p));

  add({
    id: 'pants-front',
    name: 'Передняя половинка',
    count: 2,
    mirror: true,
    fabric: 'main',
    outline: front,
    notches: [pt(0, notchY)],
    notes: 'Кроить в зеркальном отражении. Верх оформлен под резинку (сборка).',
  });

  add({
    id: 'pants-back',
    name: 'Задняя половинка',
    count: 2,
    mirror: true,
    fabric: 'main',
    outline: back,
    notches: [pt(0, notchY)],
    notes: 'Кроить в зеркальном отражении. Надсечка на боковом шве совмещается с надсечкой передней половинки.',
  });

  if (includeWaistband) {
    add({
      id: 'pants-waistband',
      name: 'Пояс на резинке',
      count: 1,
      fabric: 'main',
      outline: roundedRectPoints(waist + 2.5, 9, 1.0),
      notes: 'Сложить пополам вдоль, вставить резинку. Продублировать флизелином.',
    });
  }

  if (includePockets) {
    add({
      id: 'pants-pocket-bag',
      name: 'Мешковина бокового кармана',
      count: 2,
      fabric: 'lining',
      outline: roundedRectPoints(15, 17, 2.0),
      notes: 'Можно выкроить из подкладочной или тонкой хлопковой ткани.',
    });
    add({
      id: 'pants-pocket-facing',
      name: 'Обтачка входа в карман',
      count: 2,
      fabric: 'main',
      outline: roundedRectPoints(4, 15, 1.0),
      notes: 'Продублировать клеевой прокладкой.',
    });
  }

  const paramSummary = [
    { label: 'Размер', value: size },
    { label: 'Обхват талии', value: `${waist} см` },
    { label: 'Обхват бёдер', value: `${hip} см` },
    { label: 'Длина по боку', value: `${L} см` },
    { label: 'Высота сидения', value: `${seat} см` },
    { label: 'Обхват брючины внизу', value: `${legOpening} см` },
    { label: 'Пояс', value: includeWaistband ? 'на резинке' : 'без пояса' },
    { label: 'Карманы', value: includePockets ? 'боковые' : 'нет' },
  ];

  return {
    garmentType: 'PANTS',
    title: 'Прямые брюки на резинке — базовый крой',
    sizeLabel: `Размер ${size} · талия ${waist} см · бёдра ${hip} см`,
    paramSummary,
    pieces,
    fabricNotes: [
      'Основная ткань: костюмная ткань, джинса, плотный хлопок, лён, вискоза с эластаном.',
      'Мешковина карманов: подкладочная или тонкая хлопковая ткань.',
      'Резинка шириной 3–4 см: длина примерно равна обхвату талии минус 5–8 см.',
      'Расход при ширине 140–150 см: одна длина изделия + 15–20 см.',
    ],
    sewingNotes: [
      'Продублируйте прокладкой пояс и обтачки карманов.',
      'Обработайте боковые карманы: притачайте обтачки, стачайте мешковины, закрепите входы в карман.',
      'Сложите детали лицевыми сторонами, стачайте боковые швы, затем шаговые швы.',
      'Стачайте средний шов; припуски обметайте и разутюжьте.',
      'Притачайте пояс, оставив отверстие для резинки, вставьте резинку и зашейте отверстие.',
      'Обработайте низ брюк швом вподгибку с закрытым срезом.',
    ],
    warnings: [
      'Брюки рассчитаны на среднюю полноту; при большой разнице талии и бёдер проверьте посадку на макете.',
    ],
    generatedAt: new Date().toISOString(),
    settings: { seamAllowance: pdf.seamAllowance, overlap: pdf.overlap },
  };
}
