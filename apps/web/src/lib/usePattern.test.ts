import { describe, expect, it } from 'vitest';
import { DEFAULT_PDF_SETTINGS, type GarmentType, type PatternParams, type PdfSettings } from '@tailor/shared';
import { buildProjection, canonicalKey } from './usePattern';

const freshSettings: PdfSettings = { ...DEFAULT_PDF_SETTINGS };

describe('buildProjection', () => {
  it('возвращает пустую проекцию, пока не хватает параметров для построения', () => {
    expect(buildProjection('JACKET', null, freshSettings)).toEqual({ pattern: null, layout: null, error: null });
    expect(buildProjection('JACKET', { pdf: freshSettings }, freshSettings)).toEqual({
      pattern: null,
      layout: null,
      error: null,
    });
    expect(buildProjection('HAT', { size: 'M' }, freshSettings).pattern).toBeNull();
  });

  it.each<[GarmentType, PatternParams]>([
    ['JACKET', { size: 'M' }],
    ['PANTS', { size: 'L' }],
    ['HAT', { head: 56 }],
    ['TOY', { height: 25 }],
  ])('строит лекала и раскладку листов для %s', (type, params) => {
    const { pattern, layout, error } = buildProjection(type, params, freshSettings);

    expect(error).toBeNull();
    expect(pattern).not.toBeNull();
    expect(layout).not.toBeNull();
    expect(pattern!.pieces.length).toBeGreaterThan(0);
    // Раскладка согласована с итоговым набором деталей: каждая деталь есть в сводке, а страницы сходятся
    expect(layout!.pieceSummaries.map((s) => s.pieceId).sort()).toEqual(pattern!.pieces.map((p) => p.id).sort());
    expect(layout!.pages.length).toBe(layout!.infoSheets + layout!.tileSheets);
    expect(layout!.totalSheets).toBe(layout!.pages.length);
    // Все листы — A4 в книжной или альбомной ориентации
    for (const page of layout!.pages) {
      expect(Math.min(page.width, page.height)).toBeCloseTo(21, 5);
      expect(Math.max(page.width, page.height)).toBeCloseTo(29.7, 5);
    }
  });

  it('учитывает настройки PDF: отключение подкладки убирает детали подкладки', () => {
    const withLining = buildProjection('JACKET', { size: 'M' }, freshSettings);
    const noLining = buildProjection('JACKET', { size: 'M' }, { ...freshSettings, includeLining: false });

    const liningPieces = (p: ReturnType<typeof buildProjection>['pattern']) =>
      p!.pieces.filter((piece) => piece.fabric === 'lining').length;

    expect(liningPieces(withLining.pattern)).toBeGreaterThan(0);
    expect(liningPieces(noLining.pattern)).toBe(0);
    expect(noLining.layout!.tileSheets).toBeLessThan(withLining.layout!.tileSheets);
  });

  it('учитывает припуск на шов: с большим припуском детали занимают не меньше листов', () => {
    const small = buildProjection('PANTS', { size: 'M' }, { ...freshSettings, seamAllowance: 0 });
    const large = buildProjection('PANTS', { size: 'M' }, { ...freshSettings, seamAllowance: 2.5 });

    expect(small.error).toBeNull();
    expect(large.error).toBeNull();
    expect(large.layout!.tileSheets).toBeGreaterThanOrEqual(small.layout!.tileSheets);
    // Настройки из аргумента имеют приоритет над pdf внутри params
    expect(small.pattern!.settings.seamAllowance).toBe(0);
    expect(large.pattern!.settings.seamAllowance).toBe(2.5);
  });
});

describe('canonicalKey', () => {
  it('не зависит от порядка ключей (jsonb из БД может менять порядок)', () => {
    expect(canonicalKey({ a: 1, b: { d: 4, c: 3 } })).toBe(canonicalKey({ b: { c: 3, d: 4 }, a: 1 }));
  });

  it('различает значения, массивы и пропущенные ключи', () => {
    expect(canonicalKey({ a: 1 })).not.toBe(canonicalKey({ a: 2 }));
    expect(canonicalKey([1, 2])).not.toBe(canonicalKey([2, 1]));
    expect(canonicalKey({ a: 1, b: undefined })).toBe(canonicalKey({ a: 1 }));
    expect(canonicalKey(null)).toBe('null');
  });
});
