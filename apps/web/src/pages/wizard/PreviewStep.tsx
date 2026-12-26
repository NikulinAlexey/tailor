import { useEffect, useState } from 'react';
import { AlertIcon, ArrowLeftIcon, ArrowRightIcon, InfoIcon } from '../../components/icons';
import { PageSvg } from '../../components/PageSvg';
import { PatternPreview } from '../../components/PatternPreview';
import { PdfSettingsPanel } from '../../components/PdfSettingsPanel';
import { fmtNum } from '../../lib/format';
import { usePatternProjection } from '../../lib/usePattern';
import type { StepProps } from './types';

type ViewerTab = 'pieces' | 'sheets';

/** «5–9, 12» — компактный список номеров страниц. */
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

export function PreviewStep({ ctx }: StepProps) {
  const { project, pdfSettings, updateSettings, persistSettings, goTo } = ctx;
  const { pattern, layout, error } = usePatternProjection(project.garmentType, project.params, pdfSettings);

  const [tab, setTab] = useState<ViewerTab>('pieces');
  const [pageIndex, setPageIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [navError, setNavError] = useState<string | null>(null);

  const pagesCount = layout?.pages.length ?? 0;
  useEffect(() => {
    setPageIndex((i) => Math.min(i, Math.max(0, pagesCount - 1)));
  }, [pagesCount]);

  // При смене настроек остаёмся на разумной странице
  const safeIndex = Math.min(pageIndex, Math.max(0, pagesCount - 1));
  const currentPage = layout?.pages[safeIndex];

  if (!pattern || !layout) {
    return (
      <div>
        <div className="step-head">
          <h2>Лекала</h2>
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
              <div className="notice__title">Лекала ещё не построены</div>
              Сначала укажите размер и мерки изделия — после этого здесь появится предпросмотр деталей и листов
              PDF.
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

  const totalParts = pattern.pieces.reduce((sum, p) => sum + p.count, 0);
  const pieceWord = pattern.pieces.length === 1 ? 'деталь' : pattern.pieces.length < 5 ? 'детали' : 'деталей';

  const goPdf = async () => {
    if (busy) return;
    setBusy(true);
    setNavError(null);
    try {
      await persistSettings();
      goTo('pdf');
    } catch (err) {
      setNavError(err instanceof Error ? err.message : 'Не удалось сохранить настройки');
      setBusy(false);
    }
  };

  const pageMeta = currentPage?.meta;

  return (
    <div>
      <div className="step-head">
        <h2>Лекала и настройки PDF</h2>
        <p>
          Проверьте детали кроя и раскладку на листах A4. Меняйте припуск, нахлёст и состав набора — чертёж и
          листы пересчитываются сразу, а параметры сохраняются в проекте.
        </p>
      </div>

      {navError && (
        <div className="notice notice--error" role="alert" style={{ marginBottom: 16 }}>
          <span className="notice__icon">!</span>
          <div className="notice__body">{navError}</div>
        </div>
      )}

      <div className="preview-grid">
        <div className="stack stack--lg">
          <div className="card viewer">
            <div className="viewer__bar">
              <div className="segmented" role="tablist" aria-label="Вид предпросмотра">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'pieces'}
                  className={tab === 'pieces' ? 'is-active' : ''}
                  onClick={() => setTab('pieces')}
                >
                  Детали
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'sheets'}
                  className={tab === 'sheets' ? 'is-active' : ''}
                  onClick={() => setTab('sheets')}
                >
                  Листы PDF
                </button>
              </div>

              {tab === 'sheets' ? (
                <div className="viewer__pager">
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Предыдущая страница"
                    disabled={safeIndex <= 0}
                    onClick={() => setPageIndex((i) => Math.max(0, i - 1))}
                  >
                    ‹
                  </button>
                  <span>
                    Стр. {safeIndex + 1} из {pagesCount}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Следующая страница"
                    disabled={safeIndex >= pagesCount - 1}
                    onClick={() => setPageIndex((i) => Math.min(pagesCount - 1, i + 1))}
                  >
                    ›
                  </button>
                </div>
              ) : (
                <span className="muted small">
                  {pattern.pieces.length} {pieceWord} · {totalParts} шт. кроя
                </span>
              )}
            </div>

            {tab === 'pieces' ? (
              <>
                <div className="viewer__canvas">
                  <PatternPreview pattern={pattern} seamAllowance={pdfSettings.seamAllowance} />
                </div>
                <div className="legend-row" style={{ justifyContent: 'center' }}>
                  <span>
                    <i className="is-cut" /> линия реза (с припуском {fmtNum(pdfSettings.seamAllowance)} см)
                  </span>
                  <span>
                    <i className="is-seam" /> линия шва
                  </span>
                  <span>
                    <i className="is-grain" /> долевая нить
                  </span>
                  <span>
                    <i className="is-fabric" /> основная ткань
                  </span>
                  <span>
                    <i className="is-lining" /> подкладка
                  </span>
                </div>
                <div className="viewer__caption">
                  Обзорный чертёж всех деталей набора без деления на листы. Настоящая раскладка по листам A4 — во
                  вкладке «Листы PDF».
                </div>
              </>
            ) : (
              <>
                <div className="viewer__canvas">
                  {currentPage ? <PageSvg page={currentPage} /> : null}
                </div>
                {pageMeta && (
                  <div className="viewer__caption">
                    {pageMeta.kind === 'tile' ? (
                      <>
                        Деталь «{pageMeta.pieceName}» · фрагмент {pageMeta.row}/{pageMeta.rows} × {pageMeta.col}/
                        {pageMeta.cols} · {pageMeta.orientation === 'landscape' ? 'альбомная' : 'книжная'}{' '}
                        ориентация листа.
                        {pageMeta.nextRight !== undefined && ` Справа стыкуется с листом ${pageMeta.nextRight}.`}
                        {pageMeta.nextBelow !== undefined && ` Снизу стыкуется с листом ${pageMeta.nextBelow}.`}
                      </>
                    ) : (
                      <>Инструкция PDF: «{pageMeta.title}».</>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="card">
            <div className="card__head">
              <div>
                <div className="card__title">Состав набора лекал</div>
                <div className="card__subtitle">
                  {pattern.title} · {pattern.sizeLabel}. Номера страниц — в готовом PDF (стр. 1–
                  {layout.infoSheets} — инструкции).
                </div>
              </div>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Деталь</th>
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
                        {s.count} шт.{s.mirror ? ', зеркально' : ''}
                      </td>
                      <td className="muted">{s.fabric}</td>
                      <td className="num">{s.sheets.length}</td>
                      <td>{formatSheetList(s.sheets)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="chips" style={{ marginTop: 14 }}>
              {pattern.paramSummary.map((item) => (
                <span className="chip" key={item.label}>
                  <span className="chip__label">{item.label}</span>
                  <span className="chip__value">{item.value}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        <aside className="preview-side">
          <div className="card">
            <PdfSettingsPanel
              type={project.garmentType}
              settings={pdfSettings}
              onChange={updateSettings}
              disabled={busy}
            />
          </div>
          <div className="notice notice--info">
            <span className="notice__icon">
              <InfoIcon width={18} height={18} />
            </span>
            <div className="notice__body">
              Изменения сохраняются автоматически. Всего в PDF: <strong>{layout.totalSheets}</strong> стр.{' '}
              {layout.tileSheets} листов лекал и {layout.infoSheets} страницы инструкций.
            </div>
          </div>
        </aside>
      </div>

      <div className="wizard__nav">
        <button type="button" className="btn btn--secondary" onClick={() => goTo('measure')} disabled={busy}>
          <ArrowLeftIcon width={17} height={17} /> К меркам
        </button>
        <button type="button" className="btn btn--primary btn--lg" onClick={() => void goPdf()} disabled={busy}>
          {busy ? (
            <>
              <span className="spinner" /> Сохраняем настройки…
            </>
          ) : (
            <>
              Перейти к PDF <ArrowRightIcon width={18} height={18} />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
