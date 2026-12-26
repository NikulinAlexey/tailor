import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  DEFAULT_PDF_SETTINGS,
  GARMENT_TYPES,
  TOY_HEIGHT_DEFAULT,
  type GarmentType,
  type PatternParams,
} from '@tailor/shared';
import { generatePattern } from '@tailor/pattern-engine';
import {
  CM_TO_PT,
  INFO_PAGES,
  clipPolylineToRect,
  buildSheetLayout,
  renderPdf,
  truncateText,
  wrapLines,
  type LayoutPage,
  type PdfLayout,
} from './index';
import { loadNodePdfFonts } from './node';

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

function makeLayout(type: GarmentType, params: PatternParams = defaultParams(type), settings = DEFAULT_PDF_SETTINGS): PdfLayout {
  const pattern = generatePattern(type, { ...params, pdf: settings }, {
    includeLining: settings.includeLining,
    includeDetails: settings.includeDetails,
  });
  return buildSheetLayout(pattern);
}

function texts(page: LayoutPage): string[] {
  return page.elements.filter((e) => e.type === 'text').map((e) => e.text);
}

function checkLayout(layout: PdfLayout): void {
  expect(layout.pages.length).toBe(layout.totalSheets);
  expect(layout.infoSheets).toBe(INFO_PAGES);
  expect(layout.totalSheets).toBe(INFO_PAGES + layout.tileSheets);
  expect(layout.tileSheets).toBe(layout.pieceSummaries.reduce((s, p) => s + p.sheets.length, 0));

  layout.pages.forEach((page, i) => {
    expect(page.meta.sheetNumber, 'нумерация страниц последовательная').toBe(i + 1);
    const isA4Portrait = Math.abs(page.width - 21) < 1e-6 && Math.abs(page.height - 29.7) < 1e-6;
    const isA4Landscape = Math.abs(page.width - 29.7) < 1e-6 && Math.abs(page.height - 21) < 1e-6;
    expect(isA4Portrait || isA4Landscape, `страница ${i + 1}: формат A4`).toBe(true);

    // Все линии в пределах страницы
    for (const el of page.elements) {
      if (el.type === 'polyline') {
        for (const p of el.points) {
          expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
          expect(p.x).toBeGreaterThanOrEqual(-1e-6);
          expect(p.y).toBeGreaterThanOrEqual(-1e-6);
          expect(p.x).toBeLessThanOrEqual(page.width + 1e-6);
          expect(p.y).toBeLessThanOrEqual(page.height + 1e-6);
        }
      }
    }
  });

  // Первые 4 страницы — инструкции
  for (let i = 0; i < INFO_PAGES; i++) {
    expect(layout.pages[i]!.meta.kind).toBe('info');
  }

  // Контрольный квадрат 10×10 см на первой странице
  const square = layout.pages[0]!.elements.find(
    (e) => e.type === 'rect' && Math.abs(e.w - 10) < 1e-9 && Math.abs(e.h - 10) < 1e-9 && e.stroke === 'cut',
  );
  expect(square, 'контрольный квадрат 10×10 см').toBeTruthy();

  // Листы лекал: содержимое, рамка, метаданные
  const tilePages = layout.pages.filter((p) => p.meta.kind === 'tile');
  expect(tilePages.length).toBe(layout.tileSheets);
  for (const page of tilePages) {
    const polylines = page.elements.filter((e) => e.type === 'polyline');
    const cutCount = polylines.filter((e) => e.type === 'polyline' && e.style === 'cut').length;
    expect(cutCount, `лист ${page.meta.sheetNumber}: есть линия реза`).toBeGreaterThan(0);
    expect(
      polylines.some((e) => e.type === 'polyline' && e.style === 'grain'),
      `лист ${page.meta.sheetNumber}: есть долевая`,
    ).toBe(true);
    expect(texts(page).join(' ')).toContain(`Лист ${page.meta.sheetNumber} / ${layout.totalSheets}`);
    // Номера стыковочных листов существуют и идут в пределах детали
    const s = page.meta.sheetNumber;
    if (page.meta.nextRight !== undefined) expect(page.meta.nextRight).toBe(s + 1);
    if (page.meta.nextBelow !== undefined) {
      expect(page.meta.nextBelow).toBeGreaterThan(s);
      expect(page.meta.nextBelow).toBeLessThanOrEqual(layout.totalSheets);
    }
    // Размер буфера: все элементы внутри листа
    expect(page.width).toBeGreaterThan(20);
  }

  // Сводка по деталям покрывает все листы лекал без пропусков и дублей
  const allSheets = layout.pieceSummaries.flatMap((p) => p.sheets).sort((a, b) => a - b);
  expect(allSheets).toEqual(Array.from({ length: layout.tileSheets }, (_, i) => INFO_PAGES + i + 1));
}

describe('clipPolylineToRect', () => {
  const rect = { x0: 0, y0: 0, x1: 10, y1: 10 };

  it('отсекает квадрат, частично выступающий за рамку', () => {
    // Квадрат 10×10 см со стороной в (5,5): внутри рамки остаётся квадрат 5×5 см
    const square = [
      { x: 5, y: 5 },
      { x: 15, y: 5 },
      { x: 15, y: 15 },
      { x: 5, y: 15 },
    ];
    const pieces = clipPolylineToRect(square, true, rect);
    expect(pieces.length).toBeGreaterThan(0);
    for (const pl of pieces) {
      for (const p of pl) {
        expect(p.x).toBeGreaterThanOrEqual(-1e-9);
        expect(p.x).toBeLessThanOrEqual(10 + 1e-9);
        expect(p.y).toBeGreaterThanOrEqual(-1e-9);
        expect(p.y).toBeLessThanOrEqual(10 + 1e-9);
      }
    }
    // Видны две стороны квадрата (нижняя и левая), каждая по 5 см; рёбра на x=15 и y=15 вне рамки
    const lengths = pieces.map((pl) =>
      pl.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - pl[i]!.x, p.y - pl[i]!.y), 0),
    );
    expect(lengths.reduce((a, b) => a + b, 0)).toBeCloseTo(10, 6);
  });

  it('отсекает квадрат, полностью накрывающий рамку: рёбра вне рамки не рисуются', () => {
    const square = [
      { x: -5, y: -5 },
      { x: 15, y: -5 },
      { x: 15, y: 15 },
      { x: -5, y: 15 },
    ];
    expect(clipPolylineToRect(square, true, rect)).toEqual([]);
  });

  it('возвращает пустой список для отрезка вне рамки', () => {
    expect(clipPolylineToRect([{ x: -5, y: -5 }, { x: -1, y: -1 }], false, rect)).toEqual([]);
  });

  it('сохраняет отрезок целиком внутри рамки', () => {
    const pieces = clipPolylineToRect([{ x: 2, y: 2 }, { x: 8, y: 8 }], false, rect);
    expect(pieces).toHaveLength(1);
    expect(pieces[0]).toEqual([{ x: 2, y: 2 }, { x: 8, y: 8 }]);
  });
});

describe('текстовые утилиты', () => {
  it('wrapLines переносит по словам и не теряет слова', () => {
    const text = 'Разложите листы лекал по порядку номеров и проверьте рамки.';
    const lines = wrapLines(text, 5, 8);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe(text);
  });

  it('truncateText обрезает длинный текст с многоточием', () => {
    const out = truncateText('Очень длинное название детали кроя', 2, 8);
    expect(out.endsWith('…')).toBe(true);
    expect(out.length).toBeLessThan(30);
  });
});

describe('buildSheetLayout', () => {
  for (const type of GARMENT_TYPES) {
    it(`корректная раскладка A4 для ${type}`, () => {
      const layout = makeLayout(type);
      checkLayout(layout);
      expect(layout.totalSheets).toBeGreaterThan(INFO_PAGES + 1);
      expect(layout.totalSheets).toBeLessThan(80);
    });
  }

  it('страница 1 содержит заголовок, предупреждения и подсказки по печати', () => {
    const layout = makeLayout('JACKET');
    const t = texts(layout.pages[0]!).join('\n');
    expect(t).toContain('Проверка масштаба');
    expect(t).toContain('10 см');
    expect(t).toContain('Как печатать');
    expect(t).toContain('Важно');
    expect(t).toContain('Листов в PDF');
  });

  it('страница 2 содержит схему и перечень деталей', () => {
    const layout = makeLayout('PANTS');
    const t = texts(layout.pages[1]!).join('\n');
    expect(t).toContain('Схема сборки листов');
    expect(t).toContain('Карта листов');
    expect(t).toContain('Передняя половинка');
    for (const summary of layout.pieceSummaries) {
      expect(t).toContain(String(summary.sheets[0]));
    }
  });

  it('страница 4 содержит детали кроя, рекомендации по ткани и пошиву', () => {
    const t = texts(makeLayout('HAT').pages[3]!).join('\n');
    expect(t).toContain('Детали кроя');
    expect(t).toContain('Рекомендации по ткани');
    expect(t).toContain('Пошив');
    expect(t).toContain('Клин тульи (1/6)');
  });

  it('ориентация листов выбирается под деталь, стыковочные номера согласованы', () => {
    const layout = makeLayout('JACKET');
    // Рукав — широкий и длинный: для него выгоднее альбомные листы
    const sleeve = layout.pieceSummaries.find((p) => p.pieceId === 'jacket-sleeve')!;
    expect(sleeve.orientation).toBe('landscape');
    expect(sleeve.sheets.length).toBeGreaterThan(1);
    const first = layout.pages[sleeve.sheets[0]! - 1]!;
    expect(first.meta.pieceId).toBe('jacket-sleeve');
    expect(first.meta.nextRight ?? first.meta.nextBelow).toBe(sleeve.sheets[1]);
    // Спинка выше, чем шире, но при нахлёсте 1,5 см книжных листов нужно меньше, чем альбомных
    const back = layout.pieceSummaries.find((p) => p.pieceId === 'jacket-back')!;
    expect(back.orientation).toBe('portrait');
    expect(back.sheets.length).toBeGreaterThan(1);
    // Маленькие детали (клапан кармана) помещаются на один книжный лист
    const flap = layout.pieceSummaries.find((p) => p.pieceId === 'jacket-flap')!;
    expect(flap.sheets.length).toBe(1);
    expect(flap.orientation).toBe('portrait');
  });

  it('нахлёст и припуск влияют на раскладку', () => {
    const bigOverlap = makeLayout('PANTS', { size: 'M' }, { ...DEFAULT_PDF_SETTINGS, overlap: 2 });
    const smallOverlap = makeLayout('PANTS', { size: 'M' }, { ...DEFAULT_PDF_SETTINGS, overlap: 1 });
    expect(smallOverlap.settings.overlap).toBe(1);
    expect(bigOverlap.settings.overlap).toBe(2);
    // При большем нахлёсте листов не меньше
    expect(bigOverlap.tileSheets).toBeGreaterThanOrEqual(smallOverlap.tileSheets);

    const zeroSa = makeLayout('JACKET', { size: 'M' }, { ...DEFAULT_PDF_SETTINGS, seamAllowance: 0 });
    const bigSa = makeLayout('JACKET', { size: 'M' }, { ...DEFAULT_PDF_SETTINGS, seamAllowance: 2.5 });
    expect(bigSa.tileSheets).toBeGreaterThanOrEqual(zeroSa.tileSheets);
    checkLayout(zeroSa);
    checkLayout(bigSa);
  });

  it('без подкладки и мелких деталей объём PDF меньше', () => {
    const full = makeLayout('JACKET');
    const trimmed = makeLayout('JACKET', { size: 'M' }, { ...DEFAULT_PDF_SETTINGS, includeLining: false, includeDetails: false });
    expect(trimmed.totalSheets).toBeLessThan(full.totalSheets);
    expect(trimmed.pieceSummaries.some((p) => p.pieceName.includes('подкладка'))).toBe(false);
    expect(trimmed.pieceSummaries.some((p) => p.pieceName.includes('Карман'))).toBe(false);
    checkLayout(trimmed);
  });

  it('лист с нахлёстом содержит линию нахлёста и подпись склейки', () => {
    const layout = makeLayout('JACKET');
    const page = layout.pages.find((p) => p.meta.kind === 'tile' && p.meta.nextRight !== undefined);
    expect(page, 'есть лист с нахлёстом справа').toBeTruthy();
    if (!page) return;
    expect(page.elements.some((e) => e.type === 'polyline' && e.style === 'overlap')).toBe(true);
    const glue = texts(page).find((t) => t.startsWith('Склейка:'));
    expect(glue).toBeDefined();
    expect(glue).toContain(`справа → лист ${page.meta.nextRight}`);
  });
});

describe('renderPdf', () => {
  it('создаёт валидный PDF формата A4 со всеми страницами', async () => {
    const layout = makeLayout('HAT', { head: 56 });
    const fonts = await loadNodePdfFonts();
    const bytes = await renderPdf(layout, fonts);
    expect(bytes.byteLength).toBeGreaterThan(15_000);
    // Сигнатура PDF
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe('%PDF-');

    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(layout.pages.length);
    doc.getPages().forEach((page, i) => {
      const { width, height } = page.getSize();
      const lp = layout.pages[i]!;
      expect(width).toBeCloseTo(lp.width * CM_TO_PT, 1);
      expect(height).toBeCloseTo(lp.height * CM_TO_PT, 1);
      // A4 в пунктах (с точностью до 0.1 pt)
      const a4Portrait = Math.abs(width - 595.28) < 0.1 && Math.abs(height - 841.89) < 0.1;
      const a4Landscape = Math.abs(width - 841.89) < 0.1 && Math.abs(height - 595.28) < 0.1;
      expect(a4Portrait || a4Landscape, `страница ${i + 1} — A4`).toBe(true);
    });
    expect(doc.getTitle()).toContain('Шапка');
  }, 30_000);
});
