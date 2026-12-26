import fontkit from '@pdf-lib/fontkit';
import { LineCapStyle, PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';
import { CM_TO_PT, type LayoutElement, type LineStyle, type PdfLayout } from './layout';

export interface PdfFontBytes {
  regular: Uint8Array | ArrayBuffer;
  bold: Uint8Array | ArrayBuffer;
}

interface StyleDef {
  width: number;
  color: string;
  dash?: number[];
  cap: 'round' | 'butt';
}

/** Стили линий в точках PDF (1 pt = 1/72 дюйма). */
export const LINE_STYLES: Record<LineStyle, StyleDef> = {
  cut: { width: 1.05, color: '#2B2723', cap: 'round' },
  seam: { width: 0.6, color: '#8A7F72', dash: [2.6, 1.8], cap: 'butt' },
  overlap: { width: 0.85, color: '#B85C38', dash: [4, 2.5], cap: 'butt' },
  frame: { width: 0.6, color: '#CDBFAE', cap: 'butt' },
  thin: { width: 0.5, color: '#B3A898', cap: 'butt' },
  accent: { width: 0.8, color: '#B85C38', cap: 'round' },
  grain: { width: 0.65, color: '#5E564D', cap: 'round' },
};

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function drawElement(page: PDFPage, el: LayoutElement, pageHpt: number, regular: PDFFont, bold: PDFFont): void {
  const toY = (yCm: number): number => pageHpt - yCm * CM_TO_PT;

  if (el.type === 'polyline') {
    const st = LINE_STYLES[el.style];
    const color = hexToRgb(st.color);
    for (let i = 1; i < el.points.length; i++) {
      const a = el.points[i - 1]!;
      const b = el.points[i]!;
      page.drawLine({
        start: { x: a.x * CM_TO_PT, y: toY(a.y) },
        end: { x: b.x * CM_TO_PT, y: toY(b.y) },
        thickness: st.width,
        color,
        dashArray: st.dash,
        lineCap: st.cap === 'round' ? LineCapStyle.Round : LineCapStyle.Butt,
      });
    }
    return;
  }

  if (el.type === 'rect') {
    const strokeDef = el.stroke ? LINE_STYLES[el.stroke] : undefined;
    page.drawRectangle({
      x: el.x * CM_TO_PT,
      y: toY(el.y + el.h),
      width: el.w * CM_TO_PT,
      height: el.h * CM_TO_PT,
      color: el.fill ? hexToRgb(el.fill) : undefined,
      opacity: el.fill ? (el.fillOpacity ?? 1) : undefined,
      borderColor: el.stroke ? hexToRgb(el.strokeColor ?? strokeDef!.color) : undefined,
      borderWidth: el.stroke ? (el.strokeWidth ?? strokeDef!.width) : undefined,
      borderDashArray: el.stroke ? strokeDef!.dash : undefined,
      borderOpacity: el.stroke ? 1 : undefined,
    });
    return;
  }

  // Текст
  const font = el.bold ? bold : regular;
  const width = font.widthOfTextAtSize(el.text, el.size);
  const align = el.align ?? 'left';
  const xPt = el.x * CM_TO_PT - (align === 'center' ? width / 2 : align === 'right' ? width : 0);
  page.drawText(el.text, {
    x: xPt,
    y: toY(el.y),
    size: el.size,
    font,
    color: hexToRgb(el.color ?? '#2B2723'),
  });
}

/** Рендерит раскладку в векторный PDF (A4, единицы страниц вычисляются из см). */
export async function renderPdf(layout: PdfLayout, fonts: PdfFontBytes): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const regular = await pdf.embedFont(fonts.regular, { subset: true });
  const bold = await pdf.embedFont(fonts.bold, { subset: true });

  pdf.setTitle(layout.documentTitle);
  pdf.setAuthor('Tailor');
  pdf.setSubject('Лекала для печати на A4, масштаб 1:1');
  pdf.setCreator('Tailor');
  pdf.setProducer('Tailor · pdf-lib');
  pdf.setCreationDate(new Date(layout.createdAt));

  for (const lp of layout.pages) {
    const pageW = lp.width * CM_TO_PT;
    const pageH = lp.height * CM_TO_PT;
    const page = pdf.addPage([pageW, pageH]);
    for (const el of lp.elements) {
      drawElement(page, el, pageH, regular, bold);
    }
  }

  return pdf.save();
}
