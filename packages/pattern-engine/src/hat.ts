import {
  HAT_HEAD_DEFAULT,
  HAT_HEAD_MAX,
  HAT_HEAD_MIN,
  hatHeightFor,
  mergeElements,
  withDefaultPdfSettings,
  type PatternParams,
} from '@tailor/shared';
import { pt, roundedRectPoints, type Pt } from './geometry';
import { makePiece, type GenerateOptions, type PatternPiece, type PatternSet } from './piece';

const WEDGE_COUNT = 6;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function goreOutline(w0: number, height: number): Pt[] {
  const n = 20;
  const xAt = (t: number): number => (w0 / 2) * (0.1 + 0.9 * Math.pow(Math.sin((t * Math.PI) / 2), 0.85));
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(pt(xAt(t), t * height));
  }
  pts.push(pt(-w0 / 2, height));
  for (let i = n - 1; i >= 0; i--) {
    const t = i / n;
    pts.push(pt(-xAt(t), t * height));
  }
  return pts;
}

export function buildHat(params: PatternParams, options: GenerateOptions = {}): PatternSet {
  const head = clamp(params.head ?? HAT_HEAD_DEFAULT, HAT_HEAD_MIN, HAT_HEAD_MAX);
  const elements = mergeElements('HAT', params.elements);
  const includeCuff = elements.cuff !== false;
  const includeLining = (options.includeLining ?? true) && elements.lining !== false;
  const pdf = withDefaultPdfSettings(options.pdf ?? params.pdf);

  const ease = 2;
  const w0 = (head + ease) / WEDGE_COUNT;
  const hatHeight = hatHeightFor(head);
  const cuffFinished = 5.5;
  const crownHeight = includeCuff ? hatHeight - cuffFinished : hatHeight;
  const wedge = goreOutline(w0, crownHeight);

  const pieces: PatternPiece[] = [];
  const add = (p: Parameters<typeof makePiece>[0]) => pieces.push(makePiece(p));

  add({
    id: 'hat-wedge',
    name: 'Клин тульи (1/6)',
    count: WEDGE_COUNT,
    fabric: 'main',
    outline: wedge,
    notes: 'Деталь симметрична. Стачать 6 клиньев в круг.',
  });

  if (includeCuff) {
    const cuff = roundedRectPoints(head + 1, 11, 1.2);
    add({
      id: 'hat-cuff',
      name: 'Отворот',
      count: 1,
      fabric: 'main',
      outline: cuff,
      notes: 'Сложить пополам вдоль (готовая ширина 5,5 см). Для эластичного трикотажа можно уменьшить длину на 2–4 см.',
    });

    if (includeLining) {
      add({
        id: 'hat-cuff-lining',
        name: 'Отворот — подкладка',
        count: 1,
        fabric: 'lining',
        outline: cuff,
      });
    }
  }

  if (includeLining) {
    add({
      id: 'hat-wedge-lining',
      name: 'Клин тульи — подкладка (1/6)',
      count: WEDGE_COUNT,
      fabric: 'lining',
      outline: wedge,
    });
  }

  return {
    garmentType: 'HAT',
    title: 'Шапка-бини из шести клиньев — базовый крой',
    sizeLabel: `Обхват головы ${head} см · высота ${hatHeight} см`,
    paramSummary: [
      { label: 'Обхват головы', value: `${head} см` },
      { label: 'Высота шапки', value: `${hatHeight} см` },
      { label: 'Клиньев тульи', value: `${WEDGE_COUNT}` },
      { label: 'Отворот', value: includeCuff ? '5,5 см' : 'нет' },
      { label: 'Подкладка', value: includeLining ? 'да' : 'нет' },
    ],
    pieces,
    fabricNotes: [
      'Основная ткань: трикотаж с эластаном (футер, джерси), флис, шерстяной трикотаж.',
      'Подкладка: тонкий флис, хлопковый трикотаж, кулирка.',
      'Расход при ширине 140 см: около 0,5–0,6 м основной ткани и 0,4 м подкладки.',
    ],
    sewingNotes: [
      'Стачайте клинья тульи попарно, затем соедините пары в круг; швы разутюжьте.',
      'Сложите отворот пополам вдоль и притачайте к нижнему срезу тульи лицевыми сторонами.',
      'Соберите подкладку из клиньев и отворота аналогично.',
      'Вложите подкладку в шапку лицевыми сторонами внутрь, стачайте по нижнему срезу, оставив отверстие.',
      'Выверните, зашейте отверстие потайным швом, отутюжьте.',
    ],
    warnings: [
      'Для тянущегося трикотажа отворот можно сделать короче на 2–4 см, чтобы шапка плотнее облегала голову.',
    ],
    generatedAt: new Date().toISOString(),
    settings: { seamAllowance: pdf.seamAllowance, overlap: pdf.overlap },
  };
}
