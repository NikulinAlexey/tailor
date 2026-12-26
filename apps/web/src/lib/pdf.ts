import type { PdfFontBytes } from '@tailor/pdf';

let fontsPromise: Promise<PdfFontBytes> | null = null;

async function fetchFont(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Не удалось загрузить шрифт ${url} (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

/** Загружает TTF-шрифты PT Sans из public/fonts (один раз за сессию). */
export function loadPdfFonts(): Promise<PdfFontBytes> {
  if (!fontsPromise) {
    fontsPromise = Promise.all([
      fetchFont('/fonts/PT_Sans-Web-Regular.ttf'),
      fetchFont('/fonts/PT_Sans-Web-Bold.ttf'),
    ])
      .then(([regular, bold]) => ({ regular, bold }))
      .catch((err: unknown) => {
        fontsPromise = null;
        throw err;
      });
  }
  return fontsPromise;
}

/** Создаёт Blob-URL для готового PDF. */
export function createPdfUrl(bytes: Uint8Array): string {
  const copy = new Uint8Array(bytes);
  const blob = new Blob([copy], { type: 'application/pdf' });
  return URL.createObjectURL(blob);
}

/** Запускает скачивание PDF по уже созданному Blob-URL. */
export function triggerDownload(url: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Создаёт Blob-URL для PDF и запускает скачивание файла. Возвращает URL (для «Открыть PDF»). */
export function downloadPdf(bytes: Uint8Array, fileName: string): string {
  const url = createPdfUrl(bytes);
  triggerDownload(url, fileName);
  return url;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}
