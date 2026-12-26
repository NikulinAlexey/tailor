import { offsetPolygon, polygonBBox, type BBox, type Pt } from './geometry';
import type { PatternPiece } from './piece';

export interface ArrangedPiece {
  piece: PatternPiece;
  /** Контур с припуском на шов */
  cutOutline: Pt[];
  /** Смещение детали на общем поле предпросмотра */
  offset: { x: number; y: number };
  /** Габариты контура с припуском в исходных координатах детали */
  bbox: BBox;
}

export interface Arrangement {
  items: ArrangedPiece[];
  width: number;
  height: number;
}

/**
 * Раскладывает детали полками (shelf packing) для общего предпросмотра.
 * Возвращает координаты в сантиметрах; offset нужно прибавить к координатам детали.
 */
export function arrangePieces(pieces: PatternPiece[], seamAllowance: number, maxRowWidth = 150, gap = 5): Arrangement {
  const items: ArrangedPiece[] = [];
  let cursorX = 0;
  let cursorY = 0;
  let rowHeight = 0;
  let maxWidth = 0;

  for (const piece of pieces) {
    const cutOutline = offsetPolygon(piece.outline, seamAllowance);
    const bbox = polygonBBox(cutOutline);
    const w = bbox.maxX - bbox.minX;
    const h = bbox.maxY - bbox.minY;
    if (cursorX > 0 && cursorX + w > maxRowWidth) {
      cursorX = 0;
      cursorY += rowHeight + gap;
      rowHeight = 0;
    }
    items.push({
      piece,
      cutOutline,
      offset: { x: cursorX - bbox.minX, y: cursorY - bbox.minY },
      bbox,
    });
    cursorX += w + gap;
    rowHeight = Math.max(rowHeight, h);
    maxWidth = Math.max(maxWidth, cursorX - gap);
  }

  return { items, width: Math.max(1, maxWidth), height: Math.max(1, cursorY + rowHeight) };
}
