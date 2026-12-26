import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PdfFontBytes } from './render';

/** Загружает TTF-шрифты PT Sans (кириллица) из assets/fonts для генерации PDF в Node.js. */
export async function loadNodePdfFonts(): Promise<PdfFontBytes> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const fontsDir = path.resolve(here, '../assets/fonts');
  const [regular, bold] = await Promise.all([
    readFile(path.join(fontsDir, 'PT_Sans-Web-Regular.ttf')),
    readFile(path.join(fontsDir, 'PT_Sans-Web-Bold.ttf')),
  ]);
  return { regular, bold };
}
