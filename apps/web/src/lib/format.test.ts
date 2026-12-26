import { describe, expect, it } from 'vitest';
import type { GarmentType, PatternParams } from '@tailor/shared';
import { fmtNum, hasBuildParams, pdfFileName, resumeStep, sizeBadge } from './format';

describe('fmtNum', () => {
  it('пишет дробные числа через запятую и убирает лишние нули', () => {
    expect(fmtNum(1.5)).toBe('1,5');
    expect(fmtNum(1)).toBe('1');
    expect(fmtNum(2.049)).toBe('2');
    expect(fmtNum(14.55, 2)).toBe('14,55');
  });
});

describe('sizeBadge', () => {
  it('показывает размер для одежды и параметры для шапки/игрушки', () => {
    expect(sizeBadge('JACKET', { size: 'L' })).toBe('размер L');
    expect(sizeBadge('PANTS', { size: 'S' })).toBe('размер S');
    expect(sizeBadge('HAT', { head: 56 })).toBe('обхват 56 см');
    expect(sizeBadge('TOY', { height: 25 })).toBe('высота 25 см');
  });

  it('сообщает, если размер ещё не задан', () => {
    expect(sizeBadge('JACKET', null)).toBe('размер не задан');
    expect(sizeBadge('JACKET', {})).toBe('размер не задан');
    expect(sizeBadge('HAT', {})).toBe('обхват не задан');
    expect(sizeBadge('TOY', null)).toBe('высота не задана');
  });
});

describe('pdfFileName', () => {
  it('собирает имя файла с категорией и размером', () => {
    expect(pdfFileName('JACKET', { size: 'M' })).toBe('Лекала_Куртка_M.pdf');
    expect(pdfFileName('PANTS', { size: 'XXL' })).toBe('Лекала_Штаны_XXL.pdf');
    expect(pdfFileName('HAT', { head: 56 })).toBe('Лекала_Шапка_56см.pdf');
    expect(pdfFileName('TOY', { height: 32 })).toBe('Лекала_Игрушка_32см.pdf');
  });

  it('не добавляет размер, если параметр не задан', () => {
    expect(pdfFileName('JACKET', null)).toBe('Лекала_Куртка.pdf');
    expect(pdfFileName('TOY', {})).toBe('Лекала_Игрушка.pdf');
  });
});

describe('hasBuildParams', () => {
  it('для одежды нужен непустой размер', () => {
    expect(hasBuildParams('JACKET', null)).toBe(false);
    expect(hasBuildParams('JACKET', {})).toBe(false);
    expect(hasBuildParams('JACKET', { size: '' })).toBe(false);
    expect(hasBuildParams('PANTS', { size: 'M' })).toBe(true);
  });

  it('для шапки и игрушки нужен конечный числовой параметр', () => {
    expect(hasBuildParams('HAT', { head: 56 })).toBe(true);
    expect(hasBuildParams('HAT', { head: NaN })).toBe(false);
    expect(hasBuildParams('HAT', { size: 'M' })).toBe(false);
    expect(hasBuildParams('TOY', { height: 25 })).toBe(true);
    expect(hasBuildParams('TOY', { height: Infinity })).toBe(false);
  });
});

describe('resumeStep', () => {
  const base = { garmentType: 'JACKET' as GarmentType, photos: [{}] };

  it('завершённый проект с параметрами открывается на шаге PDF', () => {
    const params: PatternParams = { size: 'M' };
    expect(resumeStep({ ...base, status: 'COMPLETED', params })).toBe('pdf');
  });

  it('завершённый проект без размера не отправляет на PDF (например, после смены категории)', () => {
    expect(resumeStep({ ...base, status: 'COMPLETED', params: {} })).toBe('measure');
    expect(resumeStep({ ...base, status: 'CONFIRMED', params: null })).toBe('measure');
  });

  it('подтверждённый проект с параметрами открывается на лекалах', () => {
    expect(resumeStep({ ...base, status: 'CONFIRMED', params: { size: 'L' } })).toBe('preview');
  });

  it('распознанный проект открывается на распознавании', () => {
    expect(resumeStep({ ...base, status: 'RECOGNIZED', params: {} })).toBe('recognize');
  });

  it('без фотографий всегда открывается на шаге фото', () => {
    expect(resumeStep({ ...base, photos: [], status: 'RECOGNIZED', params: {} })).toBe('photos');
    expect(resumeStep({ ...base, photos: [], status: 'COMPLETED', params: { size: 'M' } })).toBe('photos');
  });

  it('черновик открывается на фото', () => {
    expect(resumeStep({ ...base, status: 'DRAFT', params: null })).toBe('photos');
    expect(resumeStep({ ...base, status: 'UPLOADED', params: null })).toBe('photos');
  });

  it('учитывает категорию: для шапки достаточно обхвата головы', () => {
    const hat = { status: 'COMPLETED', garmentType: 'HAT' as GarmentType, photos: [{}] };
    expect(resumeStep({ ...hat, params: { head: 58 } })).toBe('pdf');
    expect(resumeStep({ ...hat, params: { size: 'M' } })).toBe('measure');
  });
});
