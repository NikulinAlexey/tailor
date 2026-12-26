import { GARMENT_META, type GarmentType, type PatternParams } from '@tailor/shared';

const dateFmt = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : dateFmt.format(d);
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : dateTimeFmt.format(d);
}

/** Число с запятой в русской записи: 1.5 → «1,5». */
export function fmtNum(value: number, digits = 1): string {
  const rounded = Number(value.toFixed(digits));
  return String(rounded).replace('.', ',');
}

/** Плашка-подпись размера для карточек проекта. */
export function sizeBadge(type: GarmentType, params: PatternParams | null): string {
  switch (type) {
    case 'JACKET':
    case 'PANTS':
      return params?.size ? `размер ${params.size}` : 'размер не задан';
    case 'HAT':
      return typeof params?.head === 'number' && Number.isFinite(params.head)
        ? `обхват ${params.head} см`
        : 'обхват не задан';
    case 'TOY':
      return typeof params?.height === 'number' && Number.isFinite(params.height)
        ? `высота ${params.height} см`
        : 'высота не задана';
  }
}

/** Безопасное имя файла для скачивания. */
export function pdfFileName(type: GarmentType, params: PatternParams | null): string {
  const label = GARMENT_META[type].label;
  let detail = '';
  if (params) {
    if ((type === 'JACKET' || type === 'PANTS') && params.size) detail = `_${params.size}`;
    else if (type === 'HAT' && params.head) detail = `_${params.head}см`;
    else if (type === 'TOY' && params.height) detail = `_${params.height}см`;
  }
  return `Лекала_${label}${detail}.pdf`;
}

/** Достаточно ли параметров, чтобы построить лекала (размер / обхват / высота). */
export function hasBuildParams(type: GarmentType, params: PatternParams | null | undefined): boolean {
  if (!params) return false;
  switch (type) {
    case 'JACKET':
    case 'PANTS':
      return typeof params.size === 'string' && params.size !== '';
    case 'HAT':
      return typeof params.head === 'number' && Number.isFinite(params.head);
    case 'TOY':
      return typeof params.height === 'number' && Number.isFinite(params.height);
  }
}

/** Шаг мастера, на который логично открыть проект из истории. */
export function resumeStep(project: {
  status: string;
  garmentType: GarmentType;
  params: PatternParams | null;
  photos: unknown[];
}): 'photos' | 'recognize' | 'measure' | 'preview' | 'pdf' {
  if (project.photos.length === 0) return 'photos';
  if (project.status === 'RECOGNIZED') return 'recognize';
  if (project.status === 'CONFIRMED' || project.status === 'COMPLETED') {
    // Статус мог сохраниться без размера/обхвата (например, после смены категории) — тогда сначала мерки
    if (!hasBuildParams(project.garmentType, project.params)) return 'measure';
    return project.status === 'COMPLETED' ? 'pdf' : 'preview';
  }
  return 'photos';
}
