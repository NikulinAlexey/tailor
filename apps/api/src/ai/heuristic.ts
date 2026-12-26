import {
  ELEMENT_DEFS,
  GARMENT_META,
  defaultElements,
  type GarmentAnalysis,
  type GarmentType,
} from '@tailor/shared';

interface HeuristicTemplate {
  styleName: string;
  summary: string;
  recommended: GarmentAnalysis['recommended'];
  warnings: string[];
}

const TEMPLATES: Record<GarmentType, HeuristicTemplate> = {
  JACKET: {
    styleName: 'Куртка на молнии (базовый крой)',
    summary:
      'Прямая куртка на молнии с длинными рукавами, воротником-стойкой или капюшоном, накладными карманами и подкладкой. Крой унисекс, прямой силуэт.',
    recommended: { size: 'M' },
    warnings: ['Проверьте, подходит ли базовый прямой силуэт: локальный режим не анализирует фасон по фото.'],
  },
  PANTS: {
    styleName: 'Прямые брюки на резинке',
    summary:
      'Прямые брюки средней посадки на эластичном поясе, с боковыми карманами. Крой унисекс, без вытачек и гульфика.',
    recommended: { size: 'M' },
    warnings: ['Проверьте длину и ширину брюк: локальный режим не анализирует фасон по фото.'],
  },
  HAT: {
    styleName: 'Шапка-бини из шести клиньев',
    summary: 'Шапка-бини из шести клиньев с отворотом и подкладкой. Подходит для трикотажа и флиса.',
    recommended: { head: 56 },
    warnings: ['Обхват головы по умолчанию — 56 см; уточните мерку на шаге «Мерки».'],
  },
  TOY: {
    styleName: 'Мягкая игрушка «Мишка»',
    summary: 'Мягкая игрушка-мишка из парных деталей: голова, туловище, верхние и нижние лапы, уши, мордочка и нос.',
    recommended: { height: 25 },
    warnings: ['Высота игрушки по умолчанию — 25 см; уточните желаемый размер на шаге «Мерки».'],
  },
};

/** Локальный режим: анализ строится по типу изделия из проекта и базовому шаблону. */
export function heuristicAnalysis(garmentType: GarmentType): GarmentAnalysis {
  const tpl = TEMPLATES[garmentType];
  const defaults = defaultElements(garmentType);
  return {
    garmentType,
    styleName: tpl.styleName,
    summary: tpl.summary,
    confidence: 0.5,
    elements: ELEMENT_DEFS[garmentType].map((def) => ({
      key: def.key,
      label: def.label,
      present: defaults[def.key] ?? def.default,
    })),
    recommended: { ...tpl.recommended },
    warnings: [...tpl.warnings],
    provider: 'heuristic',
    notice: `AI-провайдер не подключён — сработал локальный режим: тип изделия «${GARMENT_META[garmentType].label}» взят из проекта, фасон и детали — по базовому шаблону. Проверьте элементы вручную. Чтобы включить распознавание по фото, укажите OPENAI_API_KEY в .env.`,
  };
}
