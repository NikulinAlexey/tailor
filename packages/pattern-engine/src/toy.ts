import {
  TOY_HEIGHT_DEFAULT,
  TOY_HEIGHT_MAX,
  TOY_HEIGHT_MIN,
  mergeElements,
  withDefaultPdfSettings,
  type PatternParams,
} from '@tailor/shared';
import { eggPoints, ellipsePoints } from './geometry';
import { makePiece, type GenerateOptions, type PatternPiece, type PatternSet } from './piece';

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function buildToy(params: PatternParams, options: GenerateOptions = {}): PatternSet {
  const H = clamp(params.height ?? TOY_HEIGHT_DEFAULT, TOY_HEIGHT_MIN, TOY_HEIGHT_MAX);
  const elements = mergeElements('TOY', params.elements);
  const includeEars = elements.ears !== false;
  const includeMuzzle = elements.muzzle !== false;
  const pdf = withDefaultPdfSettings(options.pdf ?? params.pdf);

  const pieces: PatternPiece[] = [];
  const add = (p: Parameters<typeof makePiece>[0]) => pieces.push(makePiece(p));

  add({
    id: 'toy-head',
    name: 'Голова',
    count: 2,
    fabric: 'main',
    outline: ellipsePoints(0, 0, 0.205 * H, 0.175 * H, 48),
    notes: 'Стачать две детали, оставив отверстие для набивки.',
  });

  add({
    id: 'toy-body',
    name: 'Туловище',
    count: 2,
    fabric: 'main',
    outline: eggPoints(0, 0, 0.15 * H, 0.2 * H, 0.21 * H, 48),
    notes: 'Стачать две детали, оставив отверстие для набивки.',
  });

  add({
    id: 'toy-arm',
    name: 'Лапа верхняя (рука)',
    count: 4,
    fabric: 'main',
    outline: ellipsePoints(0, 0, 0.065 * H, 0.16 * H, 36),
    notes: 'По 2 детали на каждую лапу (передняя и задняя стороны).',
  });

  add({
    id: 'toy-leg',
    name: 'Лапа нижняя (нога)',
    count: 4,
    fabric: 'main',
    outline: ellipsePoints(0, 0, 0.082 * H, 0.16 * H, 36),
    notes: 'По 2 детали на каждую лапу (передняя и задняя стороны).',
  });

  if (includeEars) {
    add({
      id: 'toy-ear',
      name: 'Ухо',
      count: 4,
      fabric: 'main',
      outline: ellipsePoints(0, 0, 0.07 * H, 0.07 * H, 32),
      notes: 'По 2 детали на каждое ухо; можно использовать контрастную ткань.',
    });
  }

  if (includeMuzzle) {
    add({
      id: 'toy-muzzle',
      name: 'Мордочка',
      count: 2,
      fabric: 'other',
      outline: ellipsePoints(0, 0, 0.085 * H, 0.06 * H, 36),
      notes: 'Контрастная ткань или фетр; стачать и слегка набить.',
    });
    if (options.includeDetails ?? true) {
      add({
        id: 'toy-nose',
        name: 'Нос',
        count: 1,
        fabric: 'other',
        outline: ellipsePoints(0, 0, 0.03 * H, 0.022 * H, 24),
        notes: 'Из фетра или плотной ткани; пришить вручную.',
      });
    }
  }

  const totalParts = pieces.reduce((sum, p) => sum + p.count, 0);

  return {
    garmentType: 'TOY',
    title: 'Мягкая игрушка «Мишка» — базовый крой',
    sizeLabel: `Высота ${H} см`,
    paramSummary: [
      { label: 'Высота игрушки', value: `${H} см` },
      { label: 'Голова', value: `${(0.41 * H).toFixed(1)} × ${(0.35 * H).toFixed(1)} см` },
      { label: 'Туловище', value: `${(0.4 * H).toFixed(1)} × ${(0.42 * H).toFixed(1)} см` },
      { label: 'Лапы', value: 'верхние и нижние, 4 детали на пару' },
      { label: 'Уши', value: includeEars ? 'да' : 'нет' },
      { label: 'Мордочка', value: includeMuzzle ? 'да' : 'нет' },
      { label: 'Деталей кроя всего', value: `${totalParts} шт.` },
    ],
    pieces,
    fabricNotes: [
      'Основная ткань: плюш, велсофт, флис, хлопковый трикотаж, лён.',
      'Отделка: фетр или контрастная ткань для мордочки и носа.',
      'Наполнитель: синтепух, холлофайбер или ватин; для устойчивости можно добавить гранулят в лапы.',
      'Расход основной ткани при ширине 140 см: около 0,5 м на игрушку высотой 25 см (пропорционально высоте).',
    ],
    sewingNotes: [
      'Сложите парные детали лицевыми сторонами внутрь и стачайте по контуру, оставив отверстия для набивки: голова, туловище, лапы, уши, мордочка.',
      'Надсеките припуски в местах скруглений, выверните детали и расправьте швы.',
      'Набейте голову, туловище и лапы наполнителем достаточно плотно.',
      'Пришейте уши к голове, мордочку и нос — к лицевой стороне головы потайным швом.',
      'Пришейте лапы к туловищу, затем голову; проверьте симметрию.',
    ],
    warnings: [
      'Выкройка игрушки упрощённая: пропорции даны относительно высоты, перед раскроем проверьте размеры деталей на макете.',
      'Для игрушек маленьких детей используйте только безопасные материалы и не используйте мелкие твёрдые детали.',
    ],
    generatedAt: new Date().toISOString(),
    settings: { seamAllowance: pdf.seamAllowance, overlap: pdf.overlap },
  };
}
