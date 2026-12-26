import type { GarmentType } from '@tailor/shared';

export interface AnalyzePhoto {
  data: Buffer;
  mimeType: string;
}

export interface AnalyzeInput {
  garmentType: GarmentType;
  photos: AnalyzePhoto[];
}
