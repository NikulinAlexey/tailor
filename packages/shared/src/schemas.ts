import { z } from 'zod';
import {
  GARMENT_TYPES,
  PHOTO_KINDS,
  PROJECT_STATUSES,
  SEAM_ALLOWANCE_MAX,
  SEAM_ALLOWANCE_MIN,
} from './garments';

/* ----------------------------- Авторизация ----------------------------- */

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email('Некорректный email'),
  password: z.string().min(6, 'Пароль должен быть не короче 6 символов').max(100),
  name: z.string().trim().max(60, 'Слишком длинное имя').optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Некорректный email'),
  password: z.string().min(1, 'Введите пароль'),
});

/* ----------------------------- Параметры ------------------------------- */

export const garmentTypeSchema = z.enum(GARMENT_TYPES);
export const photoKindSchema = z.enum(PHOTO_KINDS);
export const projectStatusSchema = z.enum(PROJECT_STATUSES);

export const pdfSettingsSchema = z.object({
  seamAllowance: z.number().min(SEAM_ALLOWANCE_MIN).max(SEAM_ALLOWANCE_MAX),
  includeLining: z.boolean(),
  includeDetails: z.boolean(),
  overlap: z.number().min(1).max(2),
});

export const patternParamsSchema = z.object({
  size: z.string().optional(),
  measurements: z.record(z.number().finite()).optional(),
  head: z.number().min(35).max(70).optional(),
  height: z.number().min(5).max(100).optional(),
  elements: z.record(z.boolean()).optional(),
  pdf: pdfSettingsSchema.optional(),
});

export const analysisElementSchema = z.object({
  key: z.string(),
  label: z.string(),
  present: z.boolean(),
});

export const garmentAnalysisSchema = z.object({
  garmentType: garmentTypeSchema,
  styleName: z.string(),
  summary: z.string(),
  confidence: z.number().min(0).max(1),
  elements: z.array(analysisElementSchema),
  recommended: z
    .object({
      size: z.string().optional(),
      head: z.number().optional(),
      height: z.number().optional(),
    })
    .default({}),
  warnings: z.array(z.string()).default([]),
  provider: z.string(),
  /** Служебное примечание (например, что сработал локальный режим) */
  notice: z.string().optional(),
});

export type GarmentAnalysis = z.infer<typeof garmentAnalysisSchema>;
export type PatternParams = z.infer<typeof patternParamsSchema>;

/* ------------------------------ Проекты -------------------------------- */

export const projectCreateSchema = z.object({
  title: z.string().trim().min(1, 'Введите название').max(120, 'Слишком длинное название'),
  garmentType: garmentTypeSchema,
});

export const projectUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    garmentType: garmentTypeSchema.optional(),
    status: projectStatusSchema.optional(),
    params: patternParamsSchema.optional(),
  })
  .strict();

export const emailSchema = z.string().trim().toLowerCase().email();
