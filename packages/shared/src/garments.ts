/** Доменные константы и типы предметной области (изделия, мерки, размеры). */

export const GARMENT_TYPES = ['JACKET', 'PANTS', 'HAT', 'TOY'] as const;
export type GarmentType = (typeof GARMENT_TYPES)[number];

export interface GarmentMeta {
  label: string;
  labelGenitive: string;
  short: string;
  description: string;
}

export const GARMENT_META: Record<GarmentType, GarmentMeta> = {
  JACKET: {
    label: 'Куртка',
    labelGenitive: 'куртки',
    short: 'Куртка',
    description: 'Прямая куртка на молнии с рукавами, воротником или капюшоном, подкладкой и карманами.',
  },
  PANTS: {
    label: 'Штаны',
    labelGenitive: 'штанов',
    short: 'Штаны',
    description: 'Прямые брюки на резинке с боковыми карманами и поясом.',
  },
  HAT: {
    label: 'Шапка',
    labelGenitive: 'шапки',
    short: 'Шапка',
    description: 'Шапка-бини из шести клиньев с отворотом и подкладкой.',
  },
  TOY: {
    label: 'Игрушка',
    labelGenitive: 'игрушки',
    short: 'Игрушка',
    description: 'Мягкая игрушка-мишка из парных деталей с наполнителем.',
  },
};

export const GARMENT_TYPE_HINTS: Record<GarmentType, string> = {
  JACKET: 'Куртка, ветровка, бомбер, парка',
  PANTS: 'Брюки, джоггеры, классические штаны',
  HAT: 'Шапка-бини, вязаная или шитая шапка',
  TOY: 'Мягкая игрушка, сшитая из ткани',
};

export const PROJECT_STATUSES = ['DRAFT', 'UPLOADED', 'RECOGNIZED', 'CONFIRMED', 'COMPLETED'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  DRAFT: 'Черновик',
  UPLOADED: 'Фото загружены',
  RECOGNIZED: 'Распознано',
  CONFIRMED: 'Параметры подтверждены',
  COMPLETED: 'PDF сформирован',
};

export const PHOTO_KINDS = ['FRONT', 'BACK', 'DETAIL'] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

export const PHOTO_KIND_LABELS: Record<PhotoKind, string> = {
  FRONT: 'Вид спереди',
  BACK: 'Вид сзади',
  DETAIL: 'Деталь / фасон',
};

export const MAX_PHOTOS = 3;
export const MAX_PHOTO_MB = 10;
export const ALLOWED_PHOTO_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;

/* ------------------------------- Размеры ------------------------------- */

export const CLOTHING_SIZES = ['S', 'M', 'L', 'XL', 'XXL'] as const;
export type ClothingSize = (typeof CLOTHING_SIZES)[number];
export const DEFAULT_CLOTHING_SIZE: ClothingSize = 'M';

export function isClothingSize(value: unknown): value is ClothingSize {
  return typeof value === 'string' && (CLOTHING_SIZES as readonly string[]).includes(value);
}

/* ------------------------------- Куртка -------------------------------- */

export interface JacketMeasurements {
  chest: number;
  length: number;
  sleeveLength: number;
  shoulder: number;
  neck: number;
}

export const JACKET_SIZE_CHART: Record<ClothingSize, JacketMeasurements> = {
  S: { chest: 88, length: 66, sleeveLength: 60, shoulder: 13.5, neck: 37 },
  M: { chest: 94, length: 68, sleeveLength: 61, shoulder: 14, neck: 38.5 },
  L: { chest: 100, length: 70, sleeveLength: 62, shoulder: 14.5, neck: 40 },
  XL: { chest: 108, length: 71, sleeveLength: 63, shoulder: 15, neck: 41.5 },
  XXL: { chest: 116, length: 72, sleeveLength: 64, shoulder: 15.5, neck: 43 },
};

export interface MeasurementField {
  key: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}

export const JACKET_MEASUREMENT_FIELDS: MeasurementField[] = [
  { key: 'chest', label: 'Обхват груди', unit: 'см', min: 70, max: 140, step: 1 },
  { key: 'length', label: 'Длина изделия', unit: 'см', min: 45, max: 95, step: 1 },
  { key: 'sleeveLength', label: 'Длина рукава', unit: 'см', min: 45, max: 80, step: 1 },
  { key: 'shoulder', label: 'Ширина плеча', unit: 'см', min: 9, max: 22, step: 0.5 },
  { key: 'neck', label: 'Обхват шеи', unit: 'см', min: 28, max: 52, step: 0.5 },
];

/* ------------------------------- Штаны -------------------------------- */

export interface PantsMeasurements {
  waist: number;
  hip: number;
  length: number;
  seatDepth: number;
  legOpening: number;
}

export const PANTS_SIZE_CHART: Record<ClothingSize, PantsMeasurements> = {
  S: { waist: 76, hip: 92, length: 100, seatDepth: 26, legOpening: 42 },
  M: { waist: 82, hip: 98, length: 102, seatDepth: 27, legOpening: 43 },
  L: { waist: 88, hip: 104, length: 104, seatDepth: 28, legOpening: 44 },
  XL: { waist: 94, hip: 110, length: 105, seatDepth: 29, legOpening: 45 },
  XXL: { waist: 100, hip: 116, length: 106, seatDepth: 30, legOpening: 46 },
};

export const PANTS_MEASUREMENT_FIELDS: MeasurementField[] = [
  { key: 'waist', label: 'Обхват талии', unit: 'см', min: 55, max: 130, step: 1 },
  { key: 'hip', label: 'Обхват бёдер', unit: 'см', min: 75, max: 150, step: 1 },
  { key: 'length', label: 'Длина по боку', unit: 'см', min: 80, max: 120, step: 1 },
  { key: 'seatDepth', label: 'Высота сидения', unit: 'см', min: 20, max: 38, step: 0.5 },
  { key: 'legOpening', label: 'Обхват брючины внизу', unit: 'см', min: 30, max: 64, step: 1 },
];

/* ------------------------------- Шапка -------------------------------- */

export const HAT_HEAD_MIN = 44;
export const HAT_HEAD_MAX = 62;
export const HAT_HEAD_STEP = 2;
export const HAT_HEAD_DEFAULT = 56;

export function hatHeightFor(head: number): number {
  const clamped = Math.min(HAT_HEAD_MAX, Math.max(HAT_HEAD_MIN, head));
  return Math.round((23 + (clamped - 44) * 0.16) * 10) / 10;
}

export function hatSizeLabel(head: number): string {
  return `Обхват головы ${head} см`;
}

/* ------------------------------ Игрушка ------------------------------- */

export const TOY_HEIGHT_MIN = 12;
export const TOY_HEIGHT_MAX = 60;
export const TOY_HEIGHT_DEFAULT = 25;

export function toySizeLabel(height: number): string {
  return `Высота ${height} см`;
}

/* ----------------------- Элементы (детали) изделия --------------------- */

export interface ElementDef {
  key: string;
  label: string;
  hint?: string;
  default: boolean;
}

export const ELEMENT_DEFS: Record<GarmentType, ElementDef[]> = {
  JACKET: [
    { key: 'collar', label: 'Воротник-стойка', default: true },
    { key: 'hood', label: 'Капюшон', hint: 'Если включить, воротник-стойка не строится', default: false },
    { key: 'patchPockets', label: 'Накладные карманы с клапанами', default: true },
    { key: 'lining', label: 'Подкладка', default: true },
  ],
  PANTS: [
    { key: 'waistband', label: 'Пояс на резинке', default: true },
    { key: 'sidePockets', label: 'Боковые карманы', default: true },
  ],
  HAT: [
    { key: 'cuff', label: 'Отворот', default: true },
    { key: 'lining', label: 'Подкладка', default: true },
  ],
  TOY: [
    { key: 'ears', label: 'Уши', default: true },
    { key: 'muzzle', label: 'Мордочка и нос', default: true },
  ],
};

export function defaultElements(type: GarmentType): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const def of ELEMENT_DEFS[type]) out[def.key] = def.default;
  return out;
}

export function mergeElements(type: GarmentType, elements?: Record<string, boolean> | null): Record<string, boolean> {
  return { ...defaultElements(type), ...(elements ?? {}) };
}

/* ------------------------- Умолчания и опции --------------------------- */

export interface PdfSettings {
  /** Припуск на шов, см */
  seamAllowance: number;
  /** Включать детали подкладки */
  includeLining: boolean;
  /** Включать мелкие детали (карманы, клапаны, обтачки, подборта, пояс и т.п.) */
  includeDetails: boolean;
  /** Нахлёст листов A4 при склейке, см */
  overlap: number;
}

export const DEFAULT_PDF_SETTINGS: PdfSettings = {
  seamAllowance: 1,
  includeLining: true,
  includeDetails: true,
  overlap: 1.5,
};

export const SEAM_ALLOWANCE_MIN = 0;
export const SEAM_ALLOWANCE_MAX = 2.5;
export const OVERLAP_OPTIONS = [1, 1.5, 2] as const;
