import {
  GARMENT_META,
  withDefaultPdfSettings,
  type GarmentType,
  type PatternParams,
} from '@tailor/shared';
import { buildHat } from './hat';
import { buildJacket } from './jacket';
import { buildPants } from './pants';
import { buildToy } from './toy';
import type { GenerateOptions, PatternSet } from './piece';

export * from './geometry';
export * from './piece';
export * from './arrange';
export { buildJacket } from './jacket';
export { buildPants } from './pants';
export { buildHat } from './hat';
export { buildToy } from './toy';

const COMMON_WARNINGS = [
  'Лекала построены по типовым меркам и формулам; перед раскроем основной ткани сшейте пробный макет.',
  'Припуск на шов не входит в контур детали: он добавляется при построении PDF с выбранной вами величиной.',
];

/**
 * Строит набор лекал для изделия.
 * Настройки PDF (припуск, подкладка, мелкие детали) берутся из options, иначе из params.pdf.
 */
export function generatePattern(
  garmentType: GarmentType,
  params: PatternParams = {},
  options: GenerateOptions = {},
): PatternSet {
  const pdf = withDefaultPdfSettings(options.pdf ?? params.pdf);
  const resolved: GenerateOptions = {
    includeLining: options.includeLining ?? pdf.includeLining,
    includeDetails: options.includeDetails ?? pdf.includeDetails,
    pdf,
  };

  let set: PatternSet;
  switch (garmentType) {
    case 'JACKET':
      set = buildJacket(params, resolved);
      break;
    case 'PANTS':
      set = buildPants(params, resolved);
      break;
    case 'HAT':
      set = buildHat(params, resolved);
      break;
    case 'TOY':
      set = buildToy(params, resolved);
      break;
    default: {
      const exhaustive: never = garmentType;
      throw new Error(`Неизвестный тип изделия: ${String(exhaustive)}`);
    }
  }

  set.warnings = [...set.warnings, ...COMMON_WARNINGS];
  if (!GARMENT_META[garmentType]) throw new Error('Неизвестный тип изделия');
  return set;
}
