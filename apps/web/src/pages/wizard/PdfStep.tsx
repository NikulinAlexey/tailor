import { useEffect, useRef, useState } from 'react';
import { INFO_TITLES, renderPdf } from '@tailor/pdf';
import { api } from '../../api/client';
import {
  AlertIcon,
  ArrowLeftIcon,
  CheckIcon,
  DownloadIcon,
  ExternalIcon,
  FilePdfIcon,
  InfoIcon,
} from '../../components/icons';
import { fmtNum, pdfFileName } from '../../lib/format';
import { createPdfUrl, formatBytes, loadPdfFonts, triggerDownload } from '../../lib/pdf';
import { canonicalKey, usePatternProjection } from '../../lib/usePattern';
import type { StepProps } from './types';

function formatSheetList(sheets: number[]): string {
  if (sheets.length === 0) return '—';
  const out: string[] = [];
  let start = sheets[0]!;
  let prev = sheets[0]!;
  for (let i = 1; i <= sheets.length; i++) {
    const cur = sheets[i];
    if (cur !== undefined && cur === prev + 1) {
      prev = cur;
      continue;
    }
    out.push(start === prev ? `${start}` : `${start}–${prev}`);
    if (cur !== undefined) {
      start = cur;
      prev = cur;
    }
  }
  return out.join(', ');
}

interface PdfResult {
  url: string;
  size: number;
  pages: number;
}

export function PdfStep({ ctx }: StepProps) {
  const { project, applyProject, pdfSettings, persistSettings, goTo } = ctx;
  const { pattern, layout, error } = usePatternProjection(project.garmentType, project.params, pdfSettings);

  const [busy, setBusy] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [result, setResult] = useState<PdfResult | null>(null);
  const urlRef = useRef<string | null>(null);

  // Содержимое документа: если параметры или настройки изменились, готовый файл устаревает
  const projectionKey = canonicalKey({
    type: project.garmentType,
    params: project.params,
    settings: pdfSettings,
  });

  useEffect(() => {
    setResult(null);
    setGenError(null);
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
  }, [projectionKey]);

  useEffect(
    () => () => {
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
      }
    },
    [],
  );

  if (!pattern || !layout) {
    return (
      <div>
        <div className="step-head">
          <h2>PDF для печати</h2>
        </div>
        {error ? (
          <div className="notice notice--error" role="alert" style={{ marginBottom: 16 }}>
            <span className="notice__icon">
              <AlertIcon width={18} height={18} />
            </span>
            <div className="notice__body">
              <div className="notice__title">Не удалось построить лекала</div>
              {error}
            </div>
          </div>
        ) : (
          <div className="notice notice--info" style={{ marginBottom: 16 }}>
            <span className="notice__icon">
              <InfoIcon width={18} height={18} />
            </span>
            <div className="notice__body">
              <div className="notice__title">Сначала постройте лекала</div>
              Для формирования PDF нужны размер и мерки изделия.
            </div>
          </div>
        )}
        <div className="row">
          <button type="button" className="btn btn--primary" onClick={() => goTo('measure')}>
            <ArrowLeftIcon width={17} height={17} /> К меркам
          </button>
        </div>
      </div>
    );
  }

  const type = project.garmentType;
  const fileName = pdfFileName(type, project.params);
  const showLiningChip = (type === 'JACKET' || type === 'HAT') && project.params?.elements?.lining !== false;
  const showDetailsChip = type !== 'HAT';

  const markCompleted = async () => {
    if (project.status === 'COMPLETED') return;
    try {
      const { project: updated } = await api.updateProject(project.id, { status: 'COMPLETED' });
      applyProject(updated);
    } catch {
      // Статус — вспомогательная информация: если не сохранился, PDF уже у пользователя
    }
  };

  const generate = async (openInNewTab: boolean) => {
    if (busy || !pattern || !layout) return;
    setGenError(null);

    // Повторное скачивание уже сформированного файла — без пересборки
    if (result) {
      if (openInNewTab) {
        const win = window.open(result.url, '_blank', 'noopener');
        if (!win) setGenError('Браузер заблокировал новую вкладку — воспользуйтесь ссылкой «Открыть PDF» ниже.');
      } else {
        triggerDownload(result.url, fileName);
      }
      return;
    }

    setBusy(true);
    try {
      // Сохраняем настройки в проект, чтобы PDF всегда можно было пересобрать из истории
      await persistSettings().catch(() => undefined);
      const fonts = await loadPdfFonts();
      const bytes = await renderPdf(layout, fonts);

      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const url = createPdfUrl(bytes);
      urlRef.current = url;
      setResult({ url, size: bytes.byteLength, pages: layout.pages.length });

      if (openInNewTab) {
        const win = window.open(url, '_blank', 'noopener');
        if (!win) {
          setGenError('Браузер заблокировал новую вкладку — воспользуйтесь ссылкой «Открыть PDF» ниже.');
        }
      } else {
        triggerDownload(url, fileName);
      }

      await markCompleted();
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Не удалось сформировать PDF');
    } finally {
      setBusy(false);
    }
  };

  const totalPages = layout.pages.length;

  return (
    <div>
      <div className="step-head">
        <h2>PDF для печати на A4</h2>
        <p>
          PDF собирается прямо в браузере — файл не хранится на сервере, а параметры проекта сохраняются, чтобы
          вы могли сформировать документ заново в любой момент.
        </p>
      </div>

      {genError && (
        <div className="notice notice--warn" role="alert" style={{ marginBottom: 16 }}>
          <span className="notice__icon">
            <AlertIcon width={18} height={18} />
          </span>
          <div className="notice__body">{genError}</div>
        </div>
      )}

      <div className="pdf-grid">
        <div className="stack stack--lg">
          <div className="card pdf-hero">
            <div className="row" style={{ gap: 14, flexWrap: 'nowrap', alignItems: 'flex-start' }}>
              <span className="step-tile" aria-hidden="true">
                <FilePdfIcon />
              </span>
              <div>
                <div className="pdf-hero__title">{layout.documentTitle}</div>
                <div className="muted small" style={{ marginTop: 4 }}>
                  {pattern.title} · один размер на документ · масштаб 1:1
                </div>
              </div>
            </div>

            <div className="pdf-hero__stats">
              <div className="stat">
                <div className="stat__value">{totalPages}</div>
                <div className="stat__label">
                  страниц PDF: {layout.infoSheets} инструкции + {layout.tileSheets} листов лекал
                </div>
              </div>
              <div className="stat">
                <div className="stat__value">{pattern.pieces.length}</div>
                <div className="stat__label">
                  деталей в наборе · {pattern.pieces.reduce((s, p) => s + p.count, 0)} шт. кроя
                </div>
              </div>
              <div className="stat">
                <div className="stat__value">{result ? formatBytes(result.size) : '—'}</div>
                <div className="stat__label">{result ? 'размер готового файла' : 'размер после формирования'}</div>
              </div>
            </div>

            <div className="chips">
              <span className="chip">
                <span className="chip__label">Формат</span>
                <span className="chip__value">A4</span>
              </span>
              <span className="chip">
                <span className="chip__label">Припуск</span>
                <span className="chip__value">{fmtNum(pdfSettings.seamAllowance)} см</span>
              </span>
              <span className="chip">
                <span className="chip__label">Нахлёст</span>
                <span className="chip__value">{fmtNum(pdfSettings.overlap)} см</span>
              </span>
              {showLiningChip && (
                <span className="chip">
                  <span className="chip__label">Подкладка</span>
                  <span className="chip__value">{pdfSettings.includeLining ? 'да' : 'нет'}</span>
                </span>
              )}
              {showDetailsChip && (
                <span className="chip">
                  <span className="chip__label">Мелкие детали</span>
                  <span className="chip__value">{pdfSettings.includeDetails ? 'да' : 'нет'}</span>
                </span>
              )}
              <span className="chip">
                <span className="chip__label">Контрольный квадрат</span>
                <span className="chip__value">10 × 10 см</span>
              </span>
            </div>

            <div className="pdf-hero__actions">
              <button
                type="button"
                className="btn btn--primary btn--lg"
                disabled={busy}
                onClick={() => void generate(false)}
              >
                {busy ? (
                  <>
                    <span className="spinner" /> Формируем PDF…
                  </>
                ) : (
                  <>
                    <DownloadIcon width={19} height={19} />
                    {result ? 'Скачать PDF ещё раз' : 'Скачать PDF'}
                  </>
                )}
              </button>
              {!result && (
                <button
                  type="button"
                  className="btn btn--secondary btn--lg"
                  disabled={busy}
                  onClick={() => void generate(true)}
                >
                  <ExternalIcon width={18} height={18} />
                  Сформировать и открыть
                </button>
              )}
            </div>

            {result && (
              <div className="notice notice--success" role="status">
                <span className="notice__icon">
                  <CheckIcon width={18} height={18} />
                </span>
                <div className="notice__body">
                  <div className="notice__title">
                    PDF готов: {result.pages} стр., {formatBytes(result.size)}
                  </div>
                  Файл «{fileName}» сформирован. Если скачивание не началось или хотите посмотреть документ в
                  браузере —{' '}
                  <a href={result.url} target="_blank" rel="noreferrer">
                    открыть PDF в новой вкладке
                  </a>
                  .
                </div>
              </div>
            )}

            <div className="notice notice--warn">
              <span className="notice__icon">
                <AlertIcon width={18} height={18} />
              </span>
              <div className="notice__body">
                <div className="notice__title">Перед раскроем основной ткани</div>
                <ul style={{ paddingLeft: 18, display: 'grid', gap: 4, marginTop: 4 }}>
                  {pattern.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card__head">
              <div>
                <div className="card__title">Что внутри PDF</div>
                <div className="card__subtitle">
                  Сначала идут {layout.infoSheets} страницы инструкций, затем листы лекал в порядке сборки.
                </div>
              </div>
            </div>

            <div className="pdf-contents">
              <div className="pdf-contents__label">Инструкции · стр. 1–{layout.infoSheets}</div>
              <ol className="pdf-contents__info">
                {INFO_TITLES.map((title, i) => (
                  <li key={title}>
                    <span>{i + 1}</span>
                    {title}
                  </li>
                ))}
              </ol>
            </div>

            <div className="table-wrap" style={{ marginTop: 16 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Деталь кроя</th>
                    <th>Кол-во</th>
                    <th>Материал</th>
                    <th className="num">Листов</th>
                    <th>Страницы PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {layout.pieceSummaries.map((s) => (
                    <tr key={s.pieceId}>
                      <td>
                        <span className="table__swatch" style={{ background: s.color }} />
                        {s.pieceName}
                      </td>
                      <td>
                        {s.count} шт.{s.mirror ? ', зерк.' : ''}
                      </td>
                      <td className="muted">{s.fabric}</td>
                      <td className="num">{s.sheets.length}</td>
                      <td>{formatSheetList(s.sheets)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="muted small" style={{ marginTop: 10 }}>
              Листы лекал: стр. {layout.infoSheets + 1}–{layout.totalSheets}. Раскладка {layout.tileSheets} листов
              A4, ориентация каждого листа выбирается автоматически.
            </div>
          </div>
        </div>

        <aside className="preview-side">
          <div className="card">
            <div className="card__title" style={{ marginBottom: 12 }}>
              Как напечатать в масштабе 1:1
            </div>
            <ol className="pdf-steps">
              <li>
                Скачайте PDF и откройте его в любой программе просмотра (Adobe Acrobat, браузер, просмотрщик
                Windows/macOS).
              </li>
              <li>
                В диалоге печати выберите бумагу <strong>A4</strong> и масштаб <strong>100%</strong> или
                «Реальный размер». Отключите «По размеру страницы», «Уместить» и двустороннюю печать.
              </li>
              <li>
                Ориентацию оставьте автоматической («по размеру страницы»): листы лекал бывают и книжными, и
                альбомными.
              </li>
              <li>
                Сначала напечатайте стр. 1 и измерьте контрольный квадрат — он должен быть ровно{' '}
                <strong>10 × 10 см</strong>. Только потом печатайте остальные листы.
              </li>
              <li>
                Склейте листы лекал по номерам и меткам «Склейка: справа → лист N / снизу ↓ лист N», затем
                вырежьте детали по сплошной линии реза.
              </li>
            </ol>
          </div>

          <div className="card card--soft">
            <div className="section-title">Нужно поправить?</div>
            <p className="muted small" style={{ marginBottom: 12 }}>
              Припуск, нахлёст и состав деталей можно изменить на шаге «Лекала» — PDF пересоберётся с новыми
              параметрами и размером.
            </p>
            <button
              type="button"
              className="btn btn--secondary btn--sm btn--block"
              onClick={() => goTo('preview')}
              disabled={busy}
            >
              <ArrowLeftIcon width={16} height={16} /> Вернуться к лекалам
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
