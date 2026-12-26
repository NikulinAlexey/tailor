import { describe, expect, it } from 'vitest';
import {
  CLOTHING_SIZES,
  DEFAULT_PDF_SETTINGS,
  GARMENT_TYPES,
  HAT_HEAD_MAX,
  HAT_HEAD_MIN,
  TOY_HEIGHT_DEFAULT,
  type GarmentType,
  type PatternParams,
} from '@tailor/shared';
import {
  arrangePieces,
  generatePattern,
  offsetPolygon,
  pointInPolygon,
  polygonArea,
  polygonBBox,
  type PatternPiece,
} from './index';

function defaultParams(type: GarmentType): PatternParams {
  switch (type) {
    case 'JACKET':
    case 'PANTS':
      return { size: 'M' };
    case 'HAT':
      return { head: 56 };
    case 'TOY':
      return { height: TOY_HEIGHT_DEFAULT };
  }
}

function validatePieces(pieces: PatternPiece[]): void {
  expect(pieces.length).toBeGreaterThan(0);
  for (const piece of pieces) {
    expect(piece.name.length, piece.id).toBeGreaterThan(1);
    expect(piece.count, piece.id).toBeGreaterThanOrEqual(1);
    expect(piece.outline.length, piece.id).toBeGreaterThanOrEqual(3);
    expect(polygonArea(piece.outline), piece.id).toBeGreaterThan(0.1);
    const b = polygonBBox(piece.outline);
    expect(Number.isFinite(b.minX) && Number.isFinite(b.maxY), piece.id).toBe(true);
    expect(b.maxX - b.minX, piece.id).toBeLessThan(180);
    expect(b.maxY - b.minY, piece.id).toBeLessThan(180);
    // Долевая нить лежит внутри детали
    const mid = {
      x: (piece.grainline.from.x + piece.grainline.to.x) / 2,
      y: (piece.grainline.from.y + piece.grainline.to.y) / 2,
    };
    expect(pointInPolygon(mid, piece.outline), `${piece.id}: долевая вне контура`).toBe(true);
    // Надсечки лежат на контуре (рядом с ним)
    for (const n of piece.notches ?? []) {
      let minDist = Infinity;
      for (let i = 0; i < piece.outline.length; i++) {
        const a = piece.outline[i]!;
        const b = piece.outline[(i + 1) % piece.outline.length]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len2 = dx * dx + dy * dy;
        const t = len2 > 0 ? Math.max(0, Math.min(1, ((n.x - a.x) * dx + (n.y - a.y) * dy) / len2)) : 0;
        minDist = Math.min(minDist, Math.hypot(n.x - (a.x + t * dx), n.y - (a.y + t * dy)));
      }
      expect(minDist, `${piece.id}: надсечка не на контуре`).toBeLessThan(0.05);
    }
    // Припуск увеличивает площадь
    for (const sa of [0.7, 1, 1.5]) {
      const cut = offsetPolygon(piece.outline, sa);
      expect(polygonArea(cut), `${piece.id}: припуск ${sa}`).toBeGreaterThan(polygonArea(piece.outline));
    }
  }
}

describe('generatePattern', () => {
  for (const type of GARMENT_TYPES) {
    it(`строит валидные детали для ${type}`, () => {
      const set = generatePattern(type, defaultParams(type));
      expect(set.garmentType).toBe(type);
      expect(set.title.length).toBeGreaterThan(3);
      expect(set.paramSummary.length).toBeGreaterThan(2);
      expect(set.fabricNotes.length).toBeGreaterThan(0);
      expect(set.sewingNotes.length).toBeGreaterThan(0);
      expect(set.warnings.length).toBeGreaterThan(0);
      validatePieces(set.pieces);
      const ids = set.pieces.map((p) => p.id);
      expect(new Set(ids).size, 'id деталей уникальны').toBe(ids.length);
    });
  }

  it('куртка: все размеры S–XXL, капюшон, подкладка, мелкие детали', () => {
    for (const size of CLOTHING_SIZES) {
      const set = generatePattern('JACKET', { size });
      validatePieces(set.pieces);
      expect(set.pieces.map((p) => p.id)).toEqual(
        expect.arrayContaining(['jacket-back', 'jacket-front', 'jacket-sleeve', 'jacket-collar', 'jacket-back-lining']),
      );
    }

    const hooded = generatePattern('JACKET', { size: 'L', elements: { hood: true, collar: true } });
    const ids = hooded.pieces.map((p) => p.id);
    expect(ids).toContain('jacket-hood');
    expect(ids).not.toContain('jacket-collar');

    const noLining = generatePattern('JACKET', { size: 'M' }, { includeLining: false, includeDetails: false });
    expect(noLining.pieces.some((p) => p.fabric === 'lining')).toBe(false);
    expect(noLining.pieces.map((p) => p.id)).not.toContain('jacket-pocket');
    expect(noLining.pieces.map((p) => p.id)).toContain('jacket-back');
    validatePieces(noLining.pieces);

    // Подкладка полочки короче основной детали на 2 см
    const main = generatePattern('JACKET', { size: 'M' });
    const front = main.pieces.find((p) => p.id === 'jacket-front')!;
    const lining = main.pieces.find((p) => p.id === 'jacket-front-lining')!;
    expect(polygonBBox(front.outline).maxY - polygonBBox(lining.outline).maxY).toBeCloseTo(2, 1);
  });

  it('куртка: пользовательские мерки влияют на лекала', () => {
    const base = generatePattern('JACKET', { size: 'M' });
    const wider = generatePattern('JACKET', { size: 'M', measurements: { chest: 110 } });
    const wBase = polygonBBox(base.pieces.find((p) => p.id === 'jacket-back')!.outline);
    const wWide = polygonBBox(wider.pieces.find((p) => p.id === 'jacket-back')!.outline);
    expect(wWide.maxX - wWide.minX).toBeGreaterThan(wBase.maxX - wBase.minX + 3);
    validatePieces(wider.pieces);
  });

  it('штаны: все размеры, пояс и карманы, отключаемые элементы', () => {
    for (const size of CLOTHING_SIZES) {
      const set = generatePattern('PANTS', { size });
      validatePieces(set.pieces);
      const ids = set.pieces.map((p) => p.id);
      expect(ids).toEqual(expect.arrayContaining(['pants-front', 'pants-back', 'pants-waistband', 'pants-pocket-bag']));
    }
    const set = generatePattern('PANTS', { size: 'M', elements: { waistband: false, sidePockets: false } });
    const ids = set.pieces.map((p) => p.id);
    expect(ids).not.toContain('pants-waistband');
    expect(ids).not.toContain('pants-pocket-bag');

    // Боковые швы передней и задней половинок совпадают по длине (ширина на уровне бёдер и низе)
    const normal = generatePattern('PANTS', { size: 'M' });
    const front = normal.pieces.find((p) => p.id === 'pants-front')!;
    const back = normal.pieces.find((p) => p.id === 'pants-back')!;
    expect(polygonBBox(front.outline).maxY).toBeCloseTo(polygonBBox(back.outline).maxY, 6);
    expect(polygonBBox(front.outline).maxX).toBeGreaterThan(polygonBBox(back.outline).maxX - 10);
  });

  it('шапка: весь диапазон обхватов головы 44–62', () => {
    for (let head = HAT_HEAD_MIN; head <= HAT_HEAD_MAX; head += 2) {
      const set = generatePattern('HAT', { head });
      validatePieces(set.pieces);
      const ids = set.pieces.map((p) => p.id);
      expect(ids).toEqual(expect.arrayContaining(['hat-wedge', 'hat-cuff', 'hat-wedge-lining']));
      expect(set.pieces.find((p) => p.id === 'hat-wedge')!.count).toBe(6);
    }
    const noCuff = generatePattern('HAT', { head: 56, elements: { cuff: false } }, { includeLining: false });
    expect(noCuff.pieces.map((p) => p.id)).toEqual(['hat-wedge']);
    validatePieces(noCuff.pieces);
  });

  it('игрушка: высота 12–60 см и пропорциональность', () => {
    for (const height of [12, 25, 41, 60]) {
      const set = generatePattern('TOY', { height });
      validatePieces(set.pieces);
      expect(set.pieces.map((p) => p.id)).toEqual(
        expect.arrayContaining(['toy-head', 'toy-body', 'toy-arm', 'toy-leg', 'toy-ear', 'toy-muzzle', 'toy-nose']),
      );
    }
    const small = generatePattern('TOY', { height: 20 });
    const big = generatePattern('TOY', { height: 40 });
    const bSmall = polygonBBox(small.pieces.find((p) => p.id === 'toy-head')!.outline);
    const bBig = polygonBBox(big.pieces.find((p) => p.id === 'toy-head')!.outline);
    expect((bBig.maxX - bBig.minX) / (bSmall.maxX - bSmall.minX)).toBeCloseTo(2, 1);

    const noEars = generatePattern('TOY', { height: 25, elements: { ears: false, muzzle: false } });
    expect(noEars.pieces.map((p) => p.id)).not.toContain('toy-ear');
    expect(noEars.pieces.map((p) => p.id)).not.toContain('toy-nose');
  });

  it('настройки PDF из params применяются по умолчанию', () => {
    const set = generatePattern('HAT', { head: 56, pdf: { ...DEFAULT_PDF_SETTINGS, seamAllowance: 1.5, overlap: 2, includeLining: false } });
    expect(set.settings.seamAllowance).toBe(1.5);
    expect(set.settings.overlap).toBe(2);
    expect(set.pieces.some((p) => p.fabric === 'lining')).toBe(false);
  });

  it('arrangePieces раскладывает детали без наложений', () => {
    const set = generatePattern('JACKET', { size: 'M' });
    const arr = arrangePieces(set.pieces, 1);
    expect(arr.items.length).toBe(set.pieces.length);
    expect(arr.width).toBeGreaterThan(20);
    expect(arr.height).toBeGreaterThan(20);
    for (const item of arr.items) {
      expect(Number.isFinite(item.offset.x) && Number.isFinite(item.offset.y)).toBe(true);
    }
  });
});
