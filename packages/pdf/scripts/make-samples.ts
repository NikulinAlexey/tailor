/**
 * Генерирует примеры PDF для всех четырёх категорий в папку samples/ в корне проекта.
 * Запуск: npm run samples -w @tailor/pdf
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generatePattern } from '@tailor/pattern-engine';
import { DEFAULT_PDF_SETTINGS, type GarmentType, type PatternParams } from '@tailor/shared';
import { buildSheetLayout, renderPdf } from '../src/index';
import { loadNodePdfFonts } from '../src/node';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '../../../samples');

const samples: Array<{ file: string; type: GarmentType; params: PatternParams }> = [
  { file: 'jacket-M.pdf', type: 'JACKET', params: { size: 'M' } },
  { file: 'jacket-L-hood.pdf', type: 'JACKET', params: { size: 'L', elements: { hood: true, collar: false } } },
  { file: 'pants-M.pdf', type: 'PANTS', params: { size: 'M' } },
  { file: 'hat-56.pdf', type: 'HAT', params: { head: 56 } },
  { file: 'toy-25.pdf', type: 'TOY', params: { height: 25 } },
];

async function main(): Promise<void> {
  await mkdir(outDir, { recursive: true });
  const fonts = await loadNodePdfFonts();
  for (const sample of samples) {
    const pattern = generatePattern(sample.type, { ...sample.params, pdf: DEFAULT_PDF_SETTINGS });
    const layout = buildSheetLayout(pattern);
    const bytes = await renderPdf(layout, fonts);
    const target = path.join(outDir, sample.file);
    await writeFile(target, bytes);
    console.log(
      `${sample.file}: ${layout.totalSheets} стр. (${layout.infoSheets} инстр. + ${layout.tileSheets} лекал), ${(bytes.byteLength / 1024).toFixed(0)} КБ`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
