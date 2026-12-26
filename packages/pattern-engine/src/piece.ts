import type { GarmentType, PdfSettings } from '@tailor/shared';
import {
  lerp,
  normalizeClockwise,
  pointInPolygon,
  polygonArea,
  polygonBBox,
  polygonCentroid,
  type Pt,
} from './geometry';

export type FabricKind = 'main' | 'lining' | 'interfacing' | 'other';

export const FABRIC_LABELS: Record<FabricKind, string> = {
  main: 'Основная ткань',
  lining: 'Подкладка',
  interfacing: 'Прокладка',
  other: 'Отделка',
};

export interface Grainline {
  from: Pt;
  to: Pt;
}

export interface PatternPiece {
  id: string;
  name: string;
  /** Количество деталей кроя */
  count: number;
  /** Деталь зеркальная (кроится в зеркальном отражении) */
  mirror?: boolean;
  fabric: FabricKind;
  /** Линия шва (без припуска), замкнутый контур, см */
  outline: Pt[];
  /** Точки надсечек на линии шва (вычисляются в координатах детали) */
  notches?: Pt[];
  /** Стрелка долевой нити */
  grainline: Grainline;
  notes?: string;
}

export interface SummaryItem {
  label: string;
  value: string;
}

export interface PatternSet {
  garmentType: GarmentType;
  title: string;
  sizeLabel: string;
  paramSummary: SummaryItem[];
  pieces: PatternPiece[];
  fabricNotes: string[];
  sewingNotes: string[];
  warnings: string[];
  generatedAt: string;
  settings: {
    seamAllowance: number;
    overlap: number;
  };
}

export interface GenerateOptions {
  includeLining?: boolean;
  includeDetails?: boolean;
  pdf?: PdfSettings;
}

function isSegmentInside(a: Pt, b: Pt, poly: Pt[]): boolean {
  for (let i = 0; i <= 6; i++) {
    if (!pointInPolygon(lerp(a, b, i / 6), poly)) return false;
  }
  return true;
}

/** Подбирает положение стрелки долевой нити внутри детали. */
export function autoGrainline(poly: Pt[]): Grainline {
  const b = polygonBBox(poly);
  const c = polygonCentroid(poly);
  const vertical = b.maxY - b.minY >= b.maxX - b.minX;
  const longSide = vertical ? b.maxY - b.minY : b.maxX - b.minX;
  let len = Math.min(12, Math.max(3, longSide * 0.34));
  for (let k = 0; k < 9; k++) {
    const half = len / 2;
    const a = vertical ? { x: c.x, y: c.y - half } : { x: c.x - half, y: c.y };
    const bb = vertical ? { x: c.x, y: c.y + half } : { x: c.x + half, y: c.y };
    if (isSegmentInside(a, bb, poly)) return { from: a, to: bb };
    len *= 0.78;
  }
  // Совсем тонкая деталь — короткая стрелка в центроиде
  return vertical
    ? { from: { x: c.x, y: c.y - 1.5 }, to: { x: c.x, y: c.y + 1.5 } }
    : { from: { x: c.x - 1.5, y: c.y }, to: { x: c.x + 1.5, y: c.y } };
}

export interface PieceInput {
  id: string;
  name: string;
  count: number;
  mirror?: boolean;
  fabric: FabricKind;
  outline: Pt[];
  notches?: Pt[];
  grainline?: Grainline;
  notes?: string;
}

export function makePiece(input: PieceInput): PatternPiece {
  const outline = normalizeClockwise(input.outline);
  if (outline.length < 3) throw new Error(`Piece "${input.id}": контур содержит меньше трёх точек`);
  if (polygonArea(outline) < 0.05) throw new Error(`Piece "${input.id}": нулевая площадь контура`);
  for (const p of outline) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      throw new Error(`Piece "${input.id}": нечисловые координаты контура`);
    }
  }
  return {
    id: input.id,
    name: input.name,
    count: input.count,
    mirror: input.mirror || undefined,
    fabric: input.fabric,
    outline,
    notches: input.notches && input.notches.length > 0 ? input.notches : undefined,
    grainline: input.grainline ?? autoGrainline(outline),
    notes: input.notes,
  };
}
