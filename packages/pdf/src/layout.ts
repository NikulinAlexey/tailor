import {
  FABRIC_LABELS,
  offsetPolygon,
  polygonArea,
  polygonBBox,
  polygonCentroid,
  type PatternPiece,
  type PatternSet,
  type Pt,
} from '@tailor/pattern-engine';
import { GARMENT_META, withDefaultPdfSettings, type PdfSettings } from '@tailor/shared';

/* ------------------------------ Константы ------------------------------ */

export const CM_TO_PT = 72 / 2.54;
export const A4_SHORT = 21;
export const A4_LONG = 29.7;
/** Количество информационных страниц перед листами лекал. */
export const INFO_PAGES = 4;
export const CONTROL_SQUARE_CM = 10;

export const INFO_TITLES = [
  'Титул и проверка масштаба',
  'Схема сборки листов',
  'Печать и сборка',
  'Детали кроя, ткань и пошив',
] as const;

const MARGIN_X = 0.8;
const TILE_Y0 = 2.0;
/** Отступ снизу под футер листа лекал, см. */
const TILE_BOTTOM = 1.15;
/** Поле вокруг контура детали внутри окна листа, см. */
const CONTENT_PAD = 0.35;
const INFO_MARGIN = 1.5;
const INFO_WIDTH = 18;

const INK = '#2B2723';
const MUTED = '#7A7167';
const ACCENT = '#B85C38';
const CARD = '#F4EEE5';
const ROW_LINE = '#EAE2D6';

const PALETTE = [
  '#B85C38',
  '#5E7153',
  '#3F6C8E',
  '#B08A2E',
  '#7A5B9C',
  '#2F7F7A',
  '#A64D6B',
  '#6B7B3A',
  '#8A5A2B',
  '#4E6E9E',
  '#9C6B3F',
  '#557A5E',
  '#8C4A3E',
  '#6A6A9C',
  '#A8823C',
  '#486B5A',
  '#93607E',
  '#6E7F91',
];

/* -------------------------------- Типы --------------------------------- */

export type LineStyle = 'cut' | 'seam' | 'overlap' | 'frame' | 'thin' | 'accent' | 'grain';
export type TextAlign = 'left' | 'center' | 'right';

export interface TextElement {
  type: 'text';
  x: number;
  y: number;
  text: string;
  size: number;
  bold?: boolean;
  color?: string;
  align?: TextAlign;
}

export interface PolylineElement {
  type: 'polyline';
  points: Pt[];
  style: LineStyle;
}

export interface RectElement {
  type: 'rect';
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
  fillOpacity?: number;
  stroke?: LineStyle;
  strokeColor?: string;
  strokeWidth?: number;
}

export type LayoutElement = TextElement | PolylineElement | RectElement;

export interface LayoutPageMeta {
  kind: 'info' | 'tile';
  title: string;
  sheetNumber: number;
  pieceId?: string;
  pieceName?: string;
  row?: number;
  col?: number;
  rows?: number;
  cols?: number;
  orientation?: 'portrait' | 'landscape';
  nextRight?: number;
  nextBelow?: number;
}

export interface LayoutPage {
  /** Ширина в см */
  width: number;
  /** Высота в см */
  height: number;
  elements: LayoutElement[];
  meta: LayoutPageMeta;
}

export interface PieceSheetSummary {
  pieceId: string;
  pieceName: string;
  count: number;
  mirror: boolean;
  fabric: string;
  rows: number;
  cols: number;
  orientation: 'portrait' | 'landscape';
  /** Номера страниц PDF, занятые деталью (в порядке печати) */
  sheets: number[];
  color: string;
}

export interface PdfLayout {
  pages: LayoutPage[];
  settings: PdfSettings;
  totalSheets: number;
  tileSheets: number;
  infoSheets: number;
  pieceSummaries: PieceSheetSummary[];
  documentTitle: string;
  createdAt: string;
}

/* --------------------------- Геометрия страниц -------------------------- */

interface RectCm {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface TileArea {
  pageW: number;
  pageH: number;
  tileW: number;
  tileH: number;
  areaX: number;
  areaY: number;
}

function getTileArea(orientation: 'portrait' | 'landscape'): TileArea {
  const pageW = orientation === 'portrait' ? A4_SHORT : A4_LONG;
  const pageH = orientation === 'portrait' ? A4_LONG : A4_SHORT;
  return {
    pageW,
    pageH,
    tileW: pageW - 2 * MARGIN_X,
    tileH: pageH - TILE_Y0 - TILE_BOTTOM,
    areaX: MARGIN_X,
    areaY: TILE_Y0,
  };
}

function tileCount(contentW: number, contentH: number, area: TileArea, overlap: number): { rows: number; cols: number } {
  const stepX = area.tileW - overlap;
  const stepY = area.tileH - overlap;
  const cols = contentW <= area.tileW ? 1 : Math.ceil((contentW - area.tileW) / stepX) + 1;
  const rows = contentH <= area.tileH ? 1 : Math.ceil((contentH - area.tileH) / stepY) + 1;
  return { rows: Math.max(1, rows), cols: Math.max(1, cols) };
}

/** Отсечение отрезка прямоугольником (алгоритм Лианга — Барски). */
function clipSegment(a: Pt, b: Pt, r: RectCm): [Pt, Pt] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [a.x - r.x0, r.x1 - a.x, a.y - r.y0, r.y1 - a.y];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]!) < 1e-12) {
      if (q[i]! < 0) return null;
    } else {
      const t = q[i]! / p[i]!;
      if (p[i]! < 0) {
        if (t > t1) return null;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return null;
        if (t < t1) t1 = t;
      }
    }
  }
  return [
    { x: a.x + t0 * dx, y: a.y + t0 * dy },
    { x: a.x + t1 * dx, y: a.y + t1 * dy },
  ];
}

/** Отсечение ломаной (замкнутой или открытой) прямоугольником на связные куски. */
export function clipPolylineToRect(points: Pt[], closed: boolean, rect: RectCm): Pt[][] {
  if (points.length < 2) return [];
  const segs: Pt[] = closed ? [...points, points[0]!] : points;
  const result: Pt[][] = [];
  let current: Pt[] | null = null;
  for (let i = 1; i < segs.length; i++) {
    const a = segs[i - 1]!;
    const b = segs[i]!;
    const clipped = clipSegment(a, b, rect);
    if (!clipped) {
      current = null;
      continue;
    }
    const [p, q] = clipped;
    if (current && Math.hypot(current[current.length - 1]!.x - p.x, current[current.length - 1]!.y - p.y) < 1e-6) {
      current.push(q);
    } else {
      current = [p, q];
      result.push(current);
    }
    // Если конец отрезка был обрезан рамкой, следующий отрезок не продолжает текущую ломаную
    if (Math.hypot(q.x - b.x, q.y - b.y) > 1e-6) current = null;
  }
  return result.filter((pl) => pl.length >= 2);
}

/** Отсечение выпуклого многоугольника прямоугольником (Сазерленд — Ходжман). */
export function clipPolygonToRect(points: Pt[], rect: RectCm): Pt[] {
  let output: Pt[] = points;
  const edges: Array<{ inside: (p: Pt) => boolean; intersect: (a: Pt, b: Pt) => Pt }> = [
    {
      inside: (p) => p.x >= rect.x0,
      intersect: (a, b) => ({ x: rect.x0, y: a.y + ((b.y - a.y) * (rect.x0 - a.x)) / (b.x - a.x) }),
    },
    {
      inside: (p) => p.x <= rect.x1,
      intersect: (a, b) => ({ x: rect.x1, y: a.y + ((b.y - a.y) * (rect.x1 - a.x)) / (b.x - a.x) }),
    },
    {
      inside: (p) => p.y >= rect.y0,
      intersect: (a, b) => ({ x: a.x + ((b.x - a.x) * (rect.y0 - a.y)) / (b.y - a.y), y: rect.y0 }),
    },
    {
      inside: (p) => p.y <= rect.y1,
      intersect: (a, b) => ({ x: a.x + ((b.x - a.x) * (rect.y1 - a.y)) / (b.y - a.y), y: rect.y1 }),
    },
  ];
  for (const edge of edges) {
    const input = output;
    output = [];
    for (let i = 0; i < input.length; i++) {
      const cur = input[i]!;
      const prev = input[(i + input.length - 1) % input.length]!;
      const curIn = edge.inside(cur);
      const prevIn = edge.inside(prev);
      if (curIn) {
        if (!prevIn) output.push(edge.intersect(prev, cur));
        output.push(cur);
      } else if (prevIn) {
        output.push(edge.intersect(prev, cur));
      }
    }
    if (output.length === 0) break;
  }
  return output;
}

/* --------------------------- Текстовые утилиты -------------------------- */

function charWidthCm(sizePt: number, bold = false): number {
  return sizePt * (bold ? 0.565 : 0.525) * (2.54 / 72);
}

/** Перенос текста по словам под заданную ширину (оценка по средней ширине символа). */
export function wrapLines(text: string, maxWidthCm: number, sizePt: number, bold = false): string[] {
  const maxChars = Math.max(4, Math.floor(maxWidthCm / charWidthCm(sizePt, bold)));
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  const pushLongWord = (word: string): void => {
    let rest = word;
    while (rest.length > maxChars) {
      if (line) {
        lines.push(line);
        line = '';
      }
      lines.push(rest.slice(0, maxChars));
      rest = rest.slice(maxChars);
    }
    line = rest;
  };
  for (const word of words) {
    if (word.length > maxChars) {
      if (line) {
        lines.push(line);
        line = '';
      }
      pushLongWord(word);
      continue;
    }
    if (!line) line = word;
    else if (line.length + 1 + word.length <= maxChars) line += ` ${word}`;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines : [''];
}

export function truncateText(text: string, maxWidthCm: number, sizePt: number, bold = false): string {
  const maxChars = Math.max(3, Math.floor(maxWidthCm / charWidthCm(sizePt, bold)));
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

function lineHeightCm(sizePt: number): number {
  return sizePt * (2.54 / 72) * 1.4;
}

/* ------------------------ Построители элементов ------------------------- */

function txt(
  page: LayoutPage,
  x: number,
  y: number,
  text: string,
  size: number,
  opts: { bold?: boolean; color?: string; align?: TextAlign; sheetNumber?: never } = {},
): void {
  page.elements.push({
    type: 'text',
    x,
    y,
    text,
    size,
    bold: opts.bold,
    color: opts.color ?? INK,
    align: opts.align ?? 'left',
  });
}

function rect(
  page: LayoutPage,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: Omit<RectElement, 'type' | 'x' | 'y' | 'w' | 'h'> = {},
): void {
  page.elements.push({ type: 'rect', x, y, w, h, ...opts });
}

function line(page: LayoutPage, a: Pt, b: Pt, style: LineStyle = 'thin'): void {
  page.elements.push({ type: 'polyline', points: [a, b], style });
}

function poly(page: LayoutPage, points: Pt[], style: LineStyle): void {
  if (points.length >= 2) page.elements.push({ type: 'polyline', points, style });
}

/** Добавляет абзац с переносом; возвращает y следующей строки. */
function paragraph(
  page: LayoutPage,
  x: number,
  y: number,
  text: string,
  maxWidth: number,
  size: number,
  opts: { bold?: boolean; color?: string; align?: TextAlign } = {},
): number {
  const lines = wrapLines(text, maxWidth, size, opts.bold);
  const lh = lineHeightCm(size);
  let cy = y;
  for (const ln of lines) {
    txt(page, x, cy, ln, size, opts);
    cy += lh;
  }
  return cy;
}

function newPage(sheetNumber: number, title: string, width = A4_SHORT, height = A4_LONG): LayoutPage {
  return {
    width,
    height,
    elements: [],
    meta: { kind: 'info', title, sheetNumber },
  };
}

function addInfoFooter(page: LayoutPage, totalSheets: number): void {
  const y = page.height - 0.62;
  txt(page, INFO_MARGIN, y, 'Tailor · лекала для печати на A4', 7, { color: MUTED });
  txt(page, page.width - INFO_MARGIN, y, `Стр. ${page.meta.sheetNumber} из ${totalSheets}`, 7.5, { color: MUTED, align: 'right' });
}

/* -------------------------- Планы раскладки ---------------------------- */

interface PiecePlan {
  piece: PatternPiece;
  cut: Pt[];
  seam: Pt[];
  contentX: number;
  contentY: number;
  contentW: number;
  contentH: number;
  area: TileArea;
  orientation: 'portrait' | 'landscape';
  rows: number;
  cols: number;
  /** Номера листов по ячейкам [row][col]; undefined — пустая ячейка сетки */
  sheetNumbers: (number | undefined)[][];
  sheetsFlat: number[];
  color: string;
}

function formatSheetList(sheets: number[]): string {
  if (sheets.length === 0) return '—';
  const out: string[] = [];
  let start = sheets[0]!;
  let prev = sheets[0]!;
  for (let i = 1; i <= sheets.length; i++) {
    const cur = sheets[i];
    if (cur !== undefined && cur === prev + 1) {
      prev = cur;
      continue;
    }
    out.push(start === prev ? `${start}` : `${start}–${prev}`);
    if (cur !== undefined) {
      start = cur;
      prev = cur;
    }
  }
  return out.join(', ');
}

function nearestPointOnOutline(polygon: Pt[], p: Pt): { point: Pt; normal: Pt } {
  let bestDist = Infinity;
  let bestPoint = p;
  let bestNormal = { x: 0, y: -1 };
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-12) continue;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    const q = { x: a.x + t * dx, y: a.y + t * dy };
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d < bestDist) {
      bestDist = d;
      bestPoint = q;
      const len = Math.sqrt(len2);
      // Контур нормализован по часовой стрелке (y вниз) → внешняя нормаль (dy, -dx)
      bestNormal = { x: dy / len, y: -dx / len };
    }
  }
  return { point: bestPoint, normal: bestNormal };
}

/* ------------------------------ Основная ------------------------------- */

export function buildSheetLayout(pattern: PatternSet, settingsInput?: Partial<PdfSettings>): PdfLayout {
  const settings = withDefaultPdfSettings({
    seamAllowance: pattern.settings.seamAllowance,
    overlap: pattern.settings.overlap,
    ...(settingsInput ?? {}),
  });
  const overlap = settings.overlap;
  const seamAllowance = settings.seamAllowance;

  // --- Планирование листов по деталям ---
  const plans: PiecePlan[] = [];
  let allocatedTiles = 0;

  pattern.pieces.forEach((piece, index) => {
    const cut = offsetPolygon(piece.outline, seamAllowance);
    const bbox = polygonBBox(cut);
    const contentX = bbox.minX - CONTENT_PAD;
    const contentY = bbox.minY - CONTENT_PAD;
    const contentW = bbox.maxX - bbox.minX + 2 * CONTENT_PAD;
    const contentH = bbox.maxY - bbox.minY + 2 * CONTENT_PAD;

    const areaP = getTileArea('portrait');
    const areaL = getTileArea('landscape');
    const countP = tileCount(contentW, contentH, areaP, overlap);
    const countL = tileCount(contentW, contentH, areaL, overlap);
    const pagesP = countP.rows * countP.cols;
    const pagesL = countL.rows * countL.cols;
    const useLandscape = pagesL < pagesP;
    const orientation: 'portrait' | 'landscape' = useLandscape ? 'landscape' : 'portrait';
    const area = useLandscape ? areaL : areaP;
    const counts = useLandscape ? countL : countP;
    // Нумеруем только непустые ячейки: угловые листы, куда деталь не попадает, не печатаем.
    const stepX = area.tileW - overlap;
    const stepY = area.tileH - overlap;
    let nextSheet = INFO_PAGES + allocatedTiles + 1;
    const sheetNumbers: (number | undefined)[][] = [];
    const sheetsFlat: number[] = [];
    for (let r = 0; r < counts.rows; r++) {
      const row: (number | undefined)[] = [];
      for (let c = 0; c < counts.cols; c++) {
        const winX0 = contentX + c * stepX;
        const winY0 = contentY + r * stepY;
        const frag = clipPolygonToRect(cut, {
          x0: winX0,
          y0: winY0,
          x1: winX0 + area.tileW,
          y1: winY0 + area.tileH,
        });
        if (frag.length >= 3 && polygonArea(frag) > 0.02) {
          row.push(nextSheet);
          sheetsFlat.push(nextSheet);
          nextSheet++;
        } else {
          row.push(undefined);
        }
      }
      sheetNumbers.push(row);
    }
    allocatedTiles += sheetsFlat.length;
    plans.push({
      piece,
      cut,
      seam: piece.outline,
      contentX,
      contentY,
      contentW,
      contentH,
      area,
      orientation,
      rows: counts.rows,
      cols: counts.cols,
      sheetNumbers,
      sheetsFlat,
      color: PALETTE[index % PALETTE.length]!,
    });
  });

  const tileSheets = allocatedTiles;
  const totalSheets = INFO_PAGES + tileSheets;
  const garmentLabel = GARMENT_META[pattern.garmentType].label;
  const documentTitle = `${pattern.title} — ${pattern.sizeLabel}`;

  const pages: LayoutPage[] = [];

  /* ---------------------- Страница 1: титул и масштаб ------------------- */
  {
    const p = newPage(1, INFO_TITLES[0]);
    const L = INFO_MARGIN;
    let y = 1.55;
    txt(p, L, y, 'TAILOR · ЛЕКАЛА ПО ФОТО', 8, { bold: true, color: ACCENT });
    y = 2.8;
    for (const ln of wrapLines(pattern.title, 17.4, 22, true)) {
      txt(p, L, y, ln, 22, { bold: true });
      y += 1.08;
    }
    y += 0.05;
    txt(p, L, y, `${garmentLabel} · ${pattern.sizeLabel}`, 11, { color: MUTED });
    y += 0.55;
    txt(
      p,
      L,
      y,
      `Листов в PDF: ${totalSheets} · листы лекал: ${tileSheets} · инструкции: ${INFO_PAGES}`,
      8.5,
      { color: MUTED },
    );
    y += 0.6;

    // Карточка параметров
    const items = pattern.paramSummary;
    const rows = Math.ceil(items.length / 2);
    const cardH = rows * 1.12 + 0.3;
    const cardY = y;
    rect(p, L, cardY, INFO_WIDTH, cardH, { fill: CARD });
    items.forEach((item, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = L + 0.45 + col * 8.85;
      const cy = cardY + 0.22 + row * 1.12;
      txt(p, cx, cy + 0.32, truncateText(item.label, 8.0, 7, false), 7, { color: MUTED });
      txt(p, cx, cy + 0.76, truncateText(item.value, 8.0, 9.5, true), 9.5, { bold: true });
    });
    y = cardY + cardH + 0.75;

    // Левая колонка: проверка масштаба
    const leftW = 11.1;
    txt(p, L, y, 'Проверка масштаба', 13.5, { bold: true });
    const rightTop = y;
    y += 0.7;
    y =
      paragraph(
        p,
        L,
        y,
        'Распечатайте эту страницу и измерьте контрольный квадрат линейкой. Он должен быть ровно 10 × 10 см — тогда все лекала напечатаны в масштабе 1:1.',
        leftW,
        8.3,
      ) + 0.35;

    const sqX = L + 0.2;
    const sqY = y + 0.15;
    rect(p, sqX, sqY, CONTROL_SQUARE_CM, CONTROL_SQUARE_CM, { stroke: 'cut', strokeWidth: 1.1 });
    for (let i = 1; i < CONTROL_SQUARE_CM; i++) {
      line(p, { x: sqX + i, y: sqY }, { x: sqX + i, y: sqY + 0.35 }, 'thin');
      line(p, { x: sqX + i, y: sqY + CONTROL_SQUARE_CM }, { x: sqX + i, y: sqY + CONTROL_SQUARE_CM - 0.35 }, 'thin');
      line(p, { x: sqX, y: sqY + i }, { x: sqX + 0.35, y: sqY + i }, 'thin');
      line(p, { x: sqX + CONTROL_SQUARE_CM, y: sqY + i }, { x: sqX + CONTROL_SQUARE_CM - 0.35, y: sqY + i }, 'thin');
    }
    txt(p, sqX + CONTROL_SQUARE_CM / 2, sqY + 0.75, '10 см', 10, { bold: true, align: 'center' });
    txt(p, sqX + CONTROL_SQUARE_CM / 2, sqY + CONTROL_SQUARE_CM - 0.45, '100 × 100 мм', 8, { align: 'center', color: MUTED });
    line(p, { x: sqX, y: sqY + 5 }, { x: sqX + CONTROL_SQUARE_CM, y: sqY + 5 }, 'thin');
    line(p, { x: sqX + 5, y: sqY }, { x: sqX + 5, y: sqY + CONTROL_SQUARE_CM }, 'thin');

    let capY = sqY + CONTROL_SQUARE_CM + 0.55;
    capY = paragraph(
      p,
      L,
      capY,
      'Если квадрат получился больше или меньше, проверьте настройки печати: масштаб должен быть 100% («Реальный размер»), а не «По размеру страницы».',
      leftW,
      7.8,
      { color: MUTED },
    );

    // Правая колонка: как печатать + важно
    const rx = L + 12.2;
    const rw = INFO_WIDTH - 12.2;
    let ry = rightTop;
    txt(p, rx, ry, 'Как печатать', 10.5, { bold: true });
    ry += 0.55;
    const printTips = [
      'Формат бумаги — A4, печать в одну сторону (без дуплекса).',
      'Масштаб — 100% / «Реальный размер». Отключите «По размеру страницы» и «Уместить».',
      'Ориентация — как в файле: листы лекал бывают и книжными, и альбомными.',
      'Печатайте страницы по порядку: сначала инструкции, затем листы лекал.',
    ];
    for (const tip of printTips) {
      ry = paragraph(p, rx, ry, `• ${tip}`, rw, 7.6) + 0.12;
    }
    ry += 0.35;
    txt(p, rx, ry, 'Важно', 10.5, { bold: true, color: ACCENT });
    ry += 0.55;
    for (const w of pattern.warnings) {
      ry = paragraph(p, rx, ry, `• ${w}`, rw, 7.5, { color: '#5B4A3F' }) + 0.12;
    }
    addInfoFooter(p, totalSheets);
    pages.push(p);
  }

  /* ----------------------- Страница 2: схема листов --------------------- */
  {
    const p = newPage(2, INFO_TITLES[1]);
    const L = INFO_MARGIN;
    txt(p, L, 2.15, 'Схема сборки листов', 17, { bold: true });
    txt(
      p,
      L,
      2.8,
      `${pattern.title} · ${pattern.sizeLabel} · всего листов: ${totalSheets} (инструкции 1–${INFO_PAGES}, лекала ${INFO_PAGES + 1}–${totalSheets})`,
      8.3,
      { color: MUTED },
    );

    let y = 3.55;
    // Шапка таблицы
    const colName = L + 0.4;
    const colCount = 11.25;
    const colSheets = 13.35;
    const colLayout = 16.2;
    txt(p, L, y, 'Деталь', 7.2, { color: MUTED, bold: true });
    txt(p, colCount, y, 'Кол-во', 7.2, { color: MUTED, bold: true });
    txt(p, colSheets, y, 'Листы', 7.2, { color: MUTED, bold: true });
    txt(p, colLayout, y, 'Раскладка', 7.2, { color: MUTED, bold: true });
    y += 0.18;
    line(p, { x: L, y }, { x: L + INFO_WIDTH, y }, 'thin');
    y += 0.38;

    for (const plan of plans) {
      const piece = plan.piece;
      rect(p, L, y - 0.26, 0.26, 0.26, { fill: plan.color });
      txt(p, colName, y, truncateText(piece.name, 9.6, 8.2), 8.2);
      txt(p, colCount, y, truncateText(`${piece.count} шт.${piece.mirror ? ', зерк.' : ''}`, 1.95, 7.8), 7.8, {
        color: MUTED,
      });
      txt(p, colSheets, y, formatSheetList(plan.sheetsFlat), 8.2, { bold: plan.sheetsFlat.length > 0 });
      txt(
        p,
        colLayout,
        y,
        `${plan.cols}×${plan.rows} · ${plan.orientation === 'portrait' ? 'книжн.' : 'альб.'}`,
        7.8,
        { color: MUTED },
      );
      y += 0.44;
      line(p, { x: L, y: y - 0.31 }, { x: L + INFO_WIDTH, y: y - 0.31 }, 'thin');
    }

    y += 0.5;
    txt(p, L, y, 'Карта листов', 11.5, { bold: true });
    y += 0.42;
    txt(p, L, y, 'Номер внутри прямоугольника — номер страницы PDF. Цвет показывает, к какой детали относится лист.', 7.8, {
      color: MUTED,
    });
    y += 0.55;

    const availH = 29.7 - 1.05 - y;
    let cellW = 0.98;
    let gap = 0.2;
    const aspect = A4_LONG / A4_SHORT;
    let cellH = cellW * aspect;
    const countTiles = plans.reduce((s, pl) => s + pl.sheetsFlat.length, 0);
    let perRow = Math.max(1, Math.floor((INFO_WIDTH + gap) / (cellW + gap)));
    let rowsNeeded = Math.ceil(countTiles / perRow);
    if (rowsNeeded * (cellH + gap) > availH) {
      const k = Math.sqrt(availH / (rowsNeeded * (cellH + gap)));
      cellW *= k;
      cellH = cellW * aspect;
      gap = Math.max(0.1, gap * k);
      perRow = Math.max(1, Math.floor((INFO_WIDTH + gap) / (cellW + gap)));
      rowsNeeded = Math.ceil(countTiles / perRow);
    }

    let k = 0;
    for (const plan of plans) {
      for (const sheetNo of plan.sheetsFlat) {
        const r = Math.floor(k / perRow);
        const c = k % perRow;
        const x = L + c * (cellW + gap);
        const top = y + r * (cellH + gap);
        rect(p, x, top, cellW, cellH, { fill: plan.color, fillOpacity: 0.34 });
        txt(p, x + cellW / 2, top + cellH / 2 + 0.09, String(sheetNo), Math.min(6.4, Math.max(4.6, cellW * 5.2)), {
          bold: true,
          align: 'center',
        });
        k++;
      }
    }
    addInfoFooter(p, totalSheets);
    pages.push(p);
  }

  /* --------------------- Страница 3: печать и склейка ------------------- */
  {
    const p = newPage(3, INFO_TITLES[2]);
    const L = INFO_MARGIN;
    let y = 2.15;
    txt(p, L, y, 'Печать и сборка листов', 17, { bold: true });
    y += 0.95;

    txt(p, L, y, 'Печать', 11.5, { bold: true });
    y += 0.52;
    const printBullets = [
      'Бумага A4, масштаб 100% («Реальный размер»). Не выбирайте «По размеру страницы», «Уместить» или «Уменьшить поля» — иначе масштаб 1:1 нарушится.',
      'Ориентация страниц разная: листы лекал могут быть книжными и альбомными. Печатайте с автоматическим выбором ориентации по странице; если принтер так не умеет — печатайте альбомные листы отдельно.',
      'Печать односторонняя. Цветная печать не обязательна: линии реза и шва различаются толщиной и пунктиром, зона нахлёста — фоном.',
      'Сначала распечатайте страницу 1 и проверьте контрольный квадрат 10 × 10 см. Только после этого печатайте остальные листы.',
      'Печатайте страницы по порядку номеров: 1–4 — инструкции, далее — листы лекал.',
    ];
    for (const b of printBullets) y = paragraph(p, L, y, `• ${b}`, INFO_WIDTH, 8.4) + 0.16;

    y += 0.4;
    txt(p, L, y, 'Как склеить листы', 11.5, { bold: true });
    y += 0.52;
    const steps = [
      'Разложите листы лекал по порядку номеров. Каждый лист имеет рамку и номер «Лист N / всего».',
      'Зона нахлёста выделена тёплым фоном и ограничена пунктирной линией. В футере листа написано, с какими листами он стыкуется: «справа → лист N» и/или «снизу ↓ лист N».',
      'Склейка по горизонтали: нанесите клей на зону нахлёста справа. Наложите следующий лист ПОВЕРХ неё так, чтобы левая сторона его рамки совпала с вертикальной пунктирной линией нахлёста, а верхние края рамок — друг с другом.',
      'Склейка по вертикали: аналогично наложите нижний лист на зону нахлёста снизу, совместив верхнюю сторону его рамки с горизонтальной пунктирной линией нахлёста.',
      'Проверьте, что линии лекал на стыках продолжают друг друга без разрывов и смещений. При необходимости подрежьте лишнее по рамке.',
      'Когда все листы одной детали склеены, вырежьте деталь по сплошной линии реза (это контур с припуском на шов).',
    ];
    steps.forEach((s, i) => {
      y = paragraph(p, L, y, `${i + 1}. ${s}`, INFO_WIDTH, 8.4) + 0.16;
    });

    y += 0.4;
    txt(p, L, y, 'Условные обозначения', 11.5, { bold: true });
    y += 0.65;
    const sx0 = L + 0.15;
    const sx1 = L + 3.7;
    const labelX = L + 4.4;
    const labelW = INFO_WIDTH - 4.4;
    const rowGap = 0.3;

    // Линия реза
    line(p, { x: sx0, y }, { x: sx1, y }, 'cut');
    let next = paragraph(p, labelX, y + 0.1, 'Линия реза — контур детали с припуском на шов. По ней вырезают деталь.', labelW, 8.3);
    y = Math.max(next, y + 0.45) + rowGap;

    // Линия шва
    line(p, { x: sx0, y }, { x: sx1, y }, 'seam');
    next = paragraph(p, labelX, y + 0.1, 'Линия шва — контур детали без припуска. По ней стачивают детали.', labelW, 8.3);
    y = Math.max(next, y + 0.45) + rowGap;

    // Линия нахлёста
    line(p, { x: sx0, y }, { x: sx1, y }, 'overlap');
    next = paragraph(p, labelX, y + 0.1, 'Линия нахлёста — пунктир в зоне нахлёста; по ней стыкуют листы.', labelW, 8.3);
    y = Math.max(next, y + 0.45) + rowGap;

    // Долевая
    const g0 = { x: sx0, y };
    const g1 = { x: sx1, y };
    const gd = { x: -1, y: 0 };
    line(p, g0, g1, 'grain');
    line(p, { x: g1.x - 0.15, y: g1.y - 0.32 }, g1, 'grain');
    line(p, { x: g1.x - 0.15, y: g1.y + 0.32 }, g1, 'grain');
    void gd;
    next = paragraph(p, labelX, y + 0.1, 'Долевая нить — направление, вдоль которого деталь укладывается на ткань.', labelW, 8.3);
    y = Math.max(next, y + 0.45) + rowGap;

    // Надсечка
    line(p, { x: sx0 + 1.8, y: y - 0.3 }, { x: sx0 + 1.8, y: y + 0.3 }, 'cut');
    line(p, { x: sx0, y }, { x: sx1, y }, 'seam');
    next = paragraph(p, labelX, y + 0.1, 'Надсечка — короткая поперечная метка на линии шва для совмещения деталей.', labelW, 8.3);
    y = Math.max(next, y + 0.45) + rowGap;

    // Зона нахлёста
    rect(p, sx0, y - 0.32, 1.6, 0.64, { fill: ACCENT, fillOpacity: 0.16 });
    line(p, { x: sx0 + 1.6, y: y - 0.32 }, { x: sx0 + 1.6, y: y + 0.32 }, 'overlap');
    next = paragraph(p, labelX, y + 0.1, 'Зона нахлёста — место, которое перекрывается соседним листом при склейке.', labelW, 8.3);
    y = Math.max(next, y + 0.45) + rowGap;

    addInfoFooter(p, totalSheets);
    pages.push(p);
  }

  /* ------------------ Страница 4: детали, ткань и пошив ----------------- */
  {
    const p = newPage(4, INFO_TITLES[3]);
    const L = INFO_MARGIN;
    let y = 2.15;
    txt(p, L, y, 'Детали кроя, ткань и пошив', 17, { bold: true });
    y += 0.85;

    txt(p, L, y, 'Детали кроя', 11.5, { bold: true });
    y += 0.52;
    const cName = L + 0.15;
    const cCount = 12.6;
    const cFabric = 15.4;
    txt(p, cName, y, 'Деталь', 7.2, { color: MUTED, bold: true });
    txt(p, cCount, y, 'Кол-во', 7.2, { color: MUTED, bold: true });
    txt(p, cFabric, y, 'Материал', 7.2, { color: MUTED, bold: true });
    y += 0.18;
    line(p, { x: L, y }, { x: L + INFO_WIDTH, y }, 'thin');
    y += 0.37;

    let totalParts = 0;
    for (const plan of plans) {
      const piece = plan.piece;
      totalParts += piece.count;
      txt(p, cName, y, truncateText(piece.name, 11.3, 8.2), 8.2);
      txt(p, cCount, y, truncateText(`${piece.count} шт.${piece.mirror ? ', зеркально' : ''}`, 2.6, 7.8), 7.8, {
        color: piece.mirror ? INK : MUTED,
      });
      txt(p, cFabric, y, FABRIC_LABELS[piece.fabric], 7.8, { color: MUTED });
      y += 0.42;
      line(p, { x: L, y: y - 0.3 }, { x: L + INFO_WIDTH, y: y - 0.3 }, 'thin');
    }
    y += 0.06;
    txt(p, cName, y, `Итого деталей кроя: ${totalParts} шт.`, 8.2, { bold: true, color: MUTED });
    y += 0.62;

    txt(p, L, y, 'Рекомендации по ткани', 11.5, { bold: true });
    y += 0.52;
    for (const note of pattern.fabricNotes) {
      y = paragraph(p, L, y, `• ${note}`, INFO_WIDTH, 8.4) + 0.14;
    }
    y += 0.35;

    txt(p, L, y, 'Пошив', 11.5, { bold: true });
    y += 0.52;
    pattern.sewingNotes.forEach((note, i) => {
      y = paragraph(p, L, y, `${i + 1}. ${note}`, INFO_WIDTH, 8.4) + 0.14;
    });

    addInfoFooter(p, totalSheets);
    pages.push(p);
  }

  /* --------------------------- Листы лекал ----------------------------- */
  const totalForFooter = totalSheets;
  for (const plan of plans) {
    const piece = plan.piece;
    const area = plan.area;
    const stepX = area.tileW - overlap;
    const stepY = area.tileH - overlap;
    const countLabel = `${piece.count} шт.${piece.mirror ? ' · зеркально' : ''}`;

    for (let r = 0; r < plan.rows; r++) {
      for (let c = 0; c < plan.cols; c++) {
        const sheetNo = plan.sheetNumbers[r]![c];
        if (sheetNo === undefined) continue;
        const nextRight = c < plan.cols - 1 ? plan.sheetNumbers[r]![c + 1] : undefined;
        const nextBelow = r < plan.rows - 1 ? plan.sheetNumbers[r + 1]![c] : undefined;

        const page: LayoutPage = {
          width: area.pageW,
          height: area.pageH,
          elements: [],
          meta: {
            kind: 'tile',
            title: `${piece.name} — лист ${sheetNo}`,
            sheetNumber: sheetNo,
            pieceId: piece.id,
            pieceName: piece.name,
            row: r + 1,
            col: c + 1,
            rows: plan.rows,
            cols: plan.cols,
            orientation: plan.orientation,
            nextRight,
            nextBelow,
          },
        };

        const X0 = area.areaX;
        const Y0 = area.areaY;
        const Wt = area.tileW;
        const Ht = area.tileH;

        // Окно в координатах детали
        const winX0 = plan.contentX + c * stepX;
        const winY0 = plan.contentY + r * stepY;
        const clipRect: RectCm = { x0: winX0, y0: winY0, x1: winX0 + Wt, y1: winY0 + Ht };
        const toPage = (pt: Pt): Pt => ({ x: X0 + (pt.x - winX0), y: Y0 + (pt.y - winY0) });

        // Зоны нахлёста (подложка)
        if (nextRight !== undefined) {
          rect(page, X0 + Wt - overlap, Y0, overlap, Ht, { fill: ACCENT, fillOpacity: 0.09 });
        }
        if (nextBelow !== undefined) {
          rect(page, X0, Y0 + Ht - overlap, Wt, overlap, { fill: ACCENT, fillOpacity: 0.09 });
        }

        // Рамка листа
        rect(page, X0, Y0, Wt, Ht, { stroke: 'frame', strokeWidth: 0.6 });

        // Линия шва и линия реза (отсечённые окном)
        for (const pl of clipPolylineToRect(plan.seam, true, clipRect)) {
          poly(page, pl.map(toPage), 'seam');
        }
        for (const pl of clipPolylineToRect(plan.cut, true, clipRect)) {
          poly(page, pl.map(toPage), 'cut');
        }

        // Долевая нить: на каждом фрагменте листа — короткая стрелка в направлении долевой
        // через центр видимой части детали.
        const fragment = clipPolygonToRect(plan.cut, clipRect);
        if (fragment.length >= 3 && polygonArea(fragment) > 0.05) {
          const fc = polygonCentroid(fragment);
          const gl = piece.grainline;
          const gdx = gl.to.x - gl.from.x;
          const gdy = gl.to.y - gl.from.y;
          const glen = Math.hypot(gdx, gdy) || 1;
          const dir = { x: gdx / glen, y: gdy / glen };
          const perp = { x: -dir.y, y: dir.x };
          const arrowLen = Math.min(5.5, Math.max(2.6, Math.min(Wt, Ht) * 0.2));
          const gFrom = { x: fc.x - dir.x * (arrowLen / 2), y: fc.y - dir.y * (arrowLen / 2) };
          const gTo = { x: fc.x + dir.x * (arrowLen / 2), y: fc.y + dir.y * (arrowLen / 2) };
          const headLen = Math.min(1.1, arrowLen * 0.3);
          const headHalf = headLen * 0.45;
          const base = { x: gTo.x - dir.x * headLen, y: gTo.y - dir.y * headLen };
          const grainLines: Pt[][] = [
            [gFrom, gTo],
            [
              { x: base.x + perp.x * headHalf, y: base.y + perp.y * headHalf },
              gTo,
            ],
            [
              { x: base.x - perp.x * headHalf, y: base.y - perp.y * headHalf },
              gTo,
            ],
          ];
          for (const seg of grainLines) {
            for (const pl of clipPolylineToRect(seg, false, clipRect)) {
              poly(page, pl.map(toPage), 'grain');
            }
          }
        }

        // Надсечки
        for (const notch of piece.notches ?? []) {
          const { point, normal } = nearestPointOnOutline(piece.outline, notch);
          const tick: Pt[] = [
            { x: point.x - normal.x * 0.32, y: point.y - normal.y * 0.32 },
            { x: point.x + normal.x * 0.48, y: point.y + normal.y * 0.48 },
          ];
          for (const pl of clipPolylineToRect(tick, false, clipRect)) {
            poly(page, pl.map(toPage), 'cut');
          }
        }

        // Пунктирные линии нахлёста поверх рисунка
        if (nextRight !== undefined) {
          line(page, { x: X0 + Wt - overlap, y: Y0 }, { x: X0 + Wt - overlap, y: Y0 + Ht }, 'overlap');
        }
        if (nextBelow !== undefined) {
          line(page, { x: X0, y: Y0 + Ht - overlap }, { x: X0 + Wt, y: Y0 + Ht - overlap }, 'overlap');
        }

        // Шапка листа
        txt(
          page,
          X0,
          1.0,
          truncateText(`${piece.name} · ${countLabel}`, area.pageW - 2 * MARGIN_X - 4.2, 10, true),
          10,
          { bold: true },
        );
        txt(page, area.pageW - MARGIN_X, 1.0, `Лист ${sheetNo} / ${totalForFooter}`, 9.5, { bold: true, align: 'right' });

        const subLeft = `${pattern.title} · ${pattern.sizeLabel} · фрагмент ${r + 1}/${plan.rows} × ${c + 1}/${plan.cols}`;
        txt(
          page,
          X0,
          1.42,
          truncateText(subLeft, area.pageW - 2 * MARGIN_X - 4.6, 7.2),
          7.2,
          { color: MUTED },
        );
        txt(page, area.pageW - MARGIN_X, 1.42, 'Масштаб 1:1 · печать 100%', 7.2, { color: MUTED, align: 'right' });

        // Футер листа
        const fy = area.pageH - 0.5;
        const glueParts: string[] = [];
        if (nextRight !== undefined) glueParts.push(`справа → лист ${nextRight}`);
        if (nextBelow !== undefined) glueParts.push(`снизу ↓ лист ${nextBelow}`);
        if (glueParts.length > 0) {
          txt(page, X0, fy, `Склейка: ${glueParts.join(', ')}`, 7.8, { bold: true, color: ACCENT });
        } else {
          txt(page, X0, fy, 'Лист не требует склейки с другими листами', 7.4, { color: MUTED });
        }
        txt(page, area.pageW - MARGIN_X, fy, `Стр. ${sheetNo} из ${totalForFooter}`, 7.4, { color: MUTED, align: 'right' });

        pages.push(page);
      }
    }
  }

  const pieceSummaries: PieceSheetSummary[] = plans.map((plan) => ({
    pieceId: plan.piece.id,
    pieceName: plan.piece.name,
    count: plan.piece.count,
    mirror: Boolean(plan.piece.mirror),
    fabric: FABRIC_LABELS[plan.piece.fabric],
    rows: plan.rows,
    cols: plan.cols,
    orientation: plan.orientation,
    sheets: plan.sheetsFlat,
    color: plan.color,
  }));

  return {
    pages,
    settings,
    totalSheets,
    tileSheets,
    infoSheets: INFO_PAGES,
    pieceSummaries,
    documentTitle,
    createdAt: new Date().toISOString(),
  };
}
