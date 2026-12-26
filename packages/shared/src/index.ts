export * from './garments';
export * from './schemas';

import type { PdfSettings } from './garments';
import { DEFAULT_PDF_SETTINGS } from './garments';
import type { GarmentAnalysis, PatternParams } from './schemas';

/* ------------------------------- DTO API ------------------------------- */

export type { PdfSettings };

export interface UserDto {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
}

export interface PhotoDto {
  id: string;
  kind: import('./garments').PhotoKind | null;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  createdAt: string;
}

export interface ProjectDto {
  id: string;
  title: string;
  garmentType: import('./garments').GarmentType;
  status: import('./garments').ProjectStatus;
  analysis: GarmentAnalysis | null;
  params: PatternParamsDto | null;
  photos: PhotoDto[];
  createdAt: string;
  updatedAt: string;
}

/** Параметры построения лекал, сохраняемые в проекте. */
export type PatternParamsDto = PatternParams;

export interface AuthResponse {
  user: UserDto;
}

export interface ApiError {
  error: string;
}

export function withDefaultPdfSettings(pdf?: Partial<PdfSettings> | null): PdfSettings {
  return { ...DEFAULT_PDF_SETTINGS, ...(pdf ?? {}) };
}
