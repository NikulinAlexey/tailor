import {
  DEFAULT_CLOTHING_SIZE,
  JACKET_SIZE_CHART,
  isClothingSize,
  mergeElements,
  withDefaultPdfSettings,
  type ClothingSize,
  type JacketMeasurements,
  type PatternParams,
} from '@tailor/shared';
import {
  OutlineBuilder,
  cubicPoint,
  pt,
  roundedRectPoints,
  polylineLength,
  type Pt,
} from './geometry';
import { makePiece, type GenerateOptions, type PatternPiece, type PatternSet } from './piece';

/** Суммарный припуск на свободу облегания по груди, см. */
const EASE = 10;

const FIELD_RANGES: Record<keyof JacketMeasurements, [number, number]> = {
  chest: [70, 140],
  length: [45, 95],
  sleeveLength: [45, 80],
  shoulder: [9, 22],
  neck: [28, 52],
};

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function resolveMeasurements(params: PatternParams): { size: ClothingSize; m: JacketMeasurements } {
  const size: ClothingSize = isClothingSize(params.size) ? params.size : DEFAULT_CLOTHING_SIZE;
  const base = JACKET_SIZE_CHART[size];
  const overrides = params.measurements ?? {};
  const m = { ...base };
  for (const key of Object.keys(base) as (keyof JacketMeasurements)[]) {
    const raw = overrides[key];
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      const [min, max] = FIELD_RANGES[key];
      m[key] = clamp(raw, min, max);
    }
  }
  return { size, m };
}

function cubicPts(p0: Pt, c1: Pt, c2: Pt, p3: Pt, steps: number): Pt[] {
  const out: Pt[] = [p0];
  for (let i = 1; i <= steps; i++) out.push(cubicPoint(p0, c1, c2, p3, i / steps));
  return out;
}

export function buildJacket(params: PatternParams, options: GenerateOptions = {}): PatternSet {
  const { size, m } = resolveMeasurements(params);
  const elements = mergeElements('JACKET', params.elements);
  const includeHood = elements.hood === true;
  const includeCollar = elements.collar !== false && !includeHood;
  const includePockets = elements.patchPockets !== false;
  const includeLining = (options.includeLining ?? true) && elements.lining !== false;
  const includeDetails = options.includeDetails ?? true;
  const pdf = withDefaultPdfSettings(options.pdf ?? params.pdf);

  const nb = m.neck / 6 + 0.3;
  const Wb = (m.chest + EASE) / 4 + 1;
  const Wf = (m.chest + EASE) / 4 - 1;
  const AD = (m.chest + EASE) / 6 + 6.5;

  const SBack = pt(nb + m.shoulder, 4.2);
  const SFront = pt(nb + m.shoulder, 4.0);
  const UBack = pt(Wb, AD);
  const UFront = pt(Wf, AD);

  // Управляющие точки проймы (плечо → подмышечная точка)
  const backC1 = pt(SBack.x + 0.5, SBack.y + (AD - SBack.y) * 0.48);
  const backC2 = pt(Wb - 4.8, AD - 0.8);
  const frontC1 = pt(SFront.x + 0.4, SFront.y + (AD - SFront.y) * 0.5);
  const frontC2 = pt(Wf - 4.2, AD - 0.6);

  function backOutline(lenAdj = 0): Pt[] {
    const length = m.length + lenAdj;
    const b = new OutlineBuilder();
    b.moveTo(pt(0, 0))
      .curveTo(pt(nb * 0.45, 0.05), pt(nb * 0.85, 0.6), pt(nb, 1.8))
      .lineTo(SBack)
      .curveTo(backC1, backC2, UBack)
      .lineTo(pt(Wb + 1.2, length))
      .lineTo(pt(0, length));
    return b.build();
  }

  function frontOutline(lenAdj = 0): Pt[] {
    const length = m.length + lenAdj;
    const b = new OutlineBuilder();
    b.moveTo(pt(0, 7.2))
      .curveTo(pt(nb * 0.55, 6.5), pt(nb * 0.85, 4.2), pt(nb, 2.0))
      .lineTo(SFront)
      .curveTo(frontC1, frontC2, UFront)
      .lineTo(pt(Wf, length))
      .lineTo(pt(0, length));
    return b.build();
  }

  /** Однорукавный покрой: высота оката подбирается под длину проймы. */
  function buildSleeve(lenAdj = 0): { outline: Pt[]; notch: Pt } {
    const half = (m.chest / 3 + 8) / 2;
    const cuffHalf = Math.max(8, half * 0.72 + 1);
    const armLen =
      polylineLength(cubicPts(SFront, frontC1, frontC2, UFront, 24)) +
      polylineLength(cubicPts(SBack, backC1, backC2, UBack, 24));
    const target = armLen + 0.8;

    const capLen = (h: number): number => {
      const left = cubicPts(pt(0, h), pt(0, h * 0.55), pt(half * 0.38, 0), pt(half, 0), 30);
      const right = cubicPts(pt(half, 0), pt(half + half * 0.62, 0), pt(2 * half, h * 0.55), pt(2 * half, h), 30);
      return polylineLength(left) + polylineLength(right);
    };

    let lo = 3;
    let hi = AD * 1.2;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (capLen(mid) > target) hi = mid;
      else lo = mid;
    }
    const capH = (lo + hi) / 2;
    const SL = m.sleeveLength + lenAdj;
    const b = new OutlineBuilder();
    b.moveTo(pt(0, capH))
      .curveTo(pt(0, capH * 0.55), pt(half * 0.38, 0), pt(half, 0))
      .curveTo(pt(half + half * 0.62, 0), pt(2 * half, capH * 0.55), pt(2 * half, capH))
      .lineTo(pt(half + cuffHalf, SL))
      .lineTo(pt(half - cuffHalf, SL));
    return { outline: b.build(), notch: pt(half, 0) };
  }

  const pieces: PatternPiece[] = [];
  const add = (p: Parameters<typeof makePiece>[0]) => pieces.push(makePiece(p));

  // --- Спинка ---
  add({
    id: 'jacket-back',
    name: 'Спинка',
    count: 1,
    fabric: 'main',
    outline: backOutline(0),
    notches: [pt(Wb + 1.2 * 0.5, AD + (m.length - AD) * 0.5)],
    notes: 'Сгиб по линии середины спинки.',
  });

  // --- Полочка ---
  add({
    id: 'jacket-front',
    name: 'Полочка',
    count: 2,
    mirror: true,
    fabric: 'main',
    outline: frontOutline(0),
    notches: [pt(Wf, AD + (m.length - AD) * 0.5)],
    notes: 'Кроить в зеркальном отражении. Линия середины переда — под молнию.',
  });

  // --- Рукав ---
  const sleeve = buildSleeve(0);
  add({
    id: 'jacket-sleeve',
    name: 'Рукав',
    count: 2,
    mirror: true,
    fabric: 'main',
    outline: sleeve.outline,
    notches: [sleeve.notch],
    notes: 'Надсечка на вершине оката совмещается с плечевым швом.',
  });

  // --- Воротник-стойка / капюшон ---
  if (includeCollar) {
    add({
      id: 'jacket-collar',
      name: 'Воротник-стойка',
      count: 2,
      fabric: 'main',
      outline: roundedRectPoints(m.neck + 2.5, 8, 1.2),
      notes: 'Продублировать клеевой прокладкой. Вторая деталь может быть из подкладочной ткани.',
    });
  }

  if (includeHood) {
    const hh = 36 + (m.neck - 40) * 0.35;
    const wt = m.neck * 0.42 + 9.5;
    const hb = new OutlineBuilder();
    hb.moveTo(pt(0, 0))
      .curveTo(pt(wt * 0.55, 0), pt(wt * 0.9, 1.0), pt(wt, 3.0))
      .curveTo(pt(wt + 3.0, 8.0), pt(wt + 3.0, hh * 0.55), pt(wt + 2.2, hh * 0.78))
      .curveTo(pt(wt * 0.55, hh * 0.97), pt(wt * 0.22, hh), pt(0, hh));
    const hoodOutline = hb.build();
    add({
      id: 'jacket-hood',
      name: 'Капюшон, боковая часть',
      count: 2,
      mirror: true,
      fabric: 'main',
      outline: hoodOutline,
      notes: 'Сгиб по линии середины капюшона (задний шов).',
    });
    if (includeLining) {
      add({
        id: 'jacket-hood-lining',
        name: 'Капюшон, боковая часть — подкладка',
        count: 2,
        mirror: true,
        fabric: 'lining',
        outline: hoodOutline,
      });
    }
  }

  // --- Подборта и обтачка горловины спинки ---
  if (includeDetails) {
    const facingLen = m.length - 7.2 - 2;
    add({
      id: 'jacket-facing',
      name: 'Подборта',
      count: 2,
      mirror: true,
      fabric: 'main',
      outline: [pt(0, 7.2), pt(5.5, 7.2), pt(5.5, 7.2 + facingLen), pt(0, 7.2 + facingLen)],
      notes: 'Продублировать клеевой прокладкой.',
    });
    add({
      id: 'jacket-neck-facing',
      name: 'Обтачка горловины спинки',
      count: 1,
      fabric: 'main',
      outline: roundedRectPoints(2 * nb + 2.5, 6.5, 1.0),
      notes: 'Продублировать клеевой прокладкой.',
    });
  }

  // --- Карманы ---
  if (includeDetails && includePockets) {
    add({
      id: 'jacket-pocket',
      name: 'Карман накладной',
      count: 2,
      fabric: 'main',
      outline: roundedRectPoints(14, 16, 2.2),
      notes: 'Верхний край — линия притачивания клапана.',
    });
    add({
      id: 'jacket-flap',
      name: 'Клапан кармана',
      count: 2,
      fabric: 'main',
      outline: roundedRectPoints(14, 5, 1.2),
      notes: 'Продублировать клеевой прокладкой.',
    });
  }

  // --- Подкладка ---
  if (includeLining) {
    add({
      id: 'jacket-back-lining',
      name: 'Спинка — подкладка',
      count: 1,
      fabric: 'lining',
      outline: backOutline(-2),
      notes: 'Укорочена на 2 см по низу относительно основной детали.',
    });
    add({
      id: 'jacket-front-lining',
      name: 'Полочка — подкладка',
      count: 2,
      mirror: true,
      fabric: 'lining',
      outline: frontOutline(-2),
      notes: 'Укорочена на 2 см по низу относительно основной детали.',
    });
    add({
      id: 'jacket-sleeve-lining',
      name: 'Рукав — подкладка',
      count: 2,
      mirror: true,
      fabric: 'lining',
      outline: sleeve.outline,
    });
  }

  const paramSummary = [
    { label: 'Размер', value: size },
    { label: 'Обхват груди', value: `${m.chest} см` },
    { label: 'Длина изделия', value: `${m.length} см` },
    { label: 'Длина рукава', value: `${m.sleeveLength} см` },
    { label: 'Ширина плеча', value: `${m.shoulder} см` },
    { label: 'Обхват шеи', value: `${m.neck} см` },
    { label: 'Воротник / капюшон', value: includeHood ? 'капюшон' : includeCollar ? 'стойка' : 'без воротника' },
    { label: 'Подкладка', value: includeLining ? 'да' : 'нет' },
  ];

  return {
    garmentType: 'JACKET',
    title: 'Куртка на молнии — базовый крой',
    sizeLabel: `Размер ${size} · обхват груди ${m.chest} см`,
    paramSummary,
    pieces,
    fabricNotes: [
      'Основная ткань: плащёвка, мембрана, габардин, плотный хлопок, лён, лёгкая шерсть.',
      'Подкладка: полиэстеровая подкладочная ткань, вискоза или тонкий хлопок.',
      'Прокладка: клеевой дублерин для полочек, подбортов, воротника, клапанов и обтачки.',
      'Расход основной ткани при ширине 140–150 см: примерно длина изделия + длина рукава + 15 см.',
    ],
    sewingNotes: [
      'Продублируйте прокладкой полочки, подборта, воротник (или капюшон), клапаны и обтачку горловины спинки.',
      'Стачайте вытачки и плечевые швы, втачайте рукава в открытые проймы, затем стачайте боковые швы и швы рукавов.',
      'Притачайте воротник-стойку или вшейте капюшон, втачайте молнию.',
      'Пришейте накладные карманы и клапаны, проложите отделочные строчки.',
      'Соберите подкладку, втачайте её в изделие по подбортам, горловине спинки и низу рукавов.',
      'Обработайте низ изделия и низ рукавов, отутюжьте швы.',
    ],
    warnings: [
      'Куртка построена с припуском на свободу облегания по груди 10 см; для плотных материалов проверьте посадку на макете.',
    ],
    generatedAt: new Date().toISOString(),
    settings: { seamAllowance: pdf.seamAllowance, overlap: pdf.overlap },
  };
}
