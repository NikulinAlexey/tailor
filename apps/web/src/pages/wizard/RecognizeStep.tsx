import { useEffect, useState } from 'react';
import {
  DEFAULT_CLOTHING_SIZE,
  ELEMENT_DEFS,
  GARMENT_META,
  GARMENT_TYPES,
  HAT_HEAD_DEFAULT,
  TOY_HEIGHT_DEFAULT,
  defaultElements,
  isClothingSize,
  type GarmentAnalysis,
  type GarmentType,
  type PatternParams,
} from '@tailor/shared';
import { api } from '../../api/client';
import { GarmentIcon } from '../../components/GarmentIcon';
import { AlertIcon, ArrowLeftIcon, ArrowRightIcon, InfoIcon, RefreshIcon, SparklesIcon } from '../../components/icons';
import type { StepProps } from './types';

const EXTRA_HINTS: Record<string, string> = {
  collar: 'Стойка из основной ткани; при включённом капюшоне не строится.',
  hood: 'Две боковые части капюшона; заменяет воротник-стойку.',
  patchPockets: 'Накладной карман 14 × 16 см и клапан 14 × 5 см.',
  lining: 'Детали подкладки повторяют основные и укорачиваются по низу на 2 см.',
  waistband: 'Пояс под резинку: полоса 9 см, в готовом виде около 4,5 см.',
  sidePockets: 'Мешковина и обтачка входа в боковой карман.',
  cuff: 'Отворот высотой 11 см (в готовом виде 5,5 см).',
  ears: 'Круглые уши, по 2 детали на каждое.',
  muzzle: 'Мордочка и нос из контрастной ткани или фетра.',
};

function elementsFromAnalysis(type: GarmentType, analysis: GarmentAnalysis | null): Record<string, boolean> {
  const map = defaultElements(type);
  if (analysis && analysis.garmentType === type) {
    for (const el of analysis.elements) {
      if (el.key in map) map[el.key] = el.present;
    }
  }
  return map;
}

/**
 * Набор элементов для переключателей: свежий результат распознавания,
 * а если пользователь уже подтверждал параметры — его сохранённый выбор.
 */
function initialElements(
  type: GarmentType,
  analysis: GarmentAnalysis | null,
  savedElements: Record<string, boolean> | undefined,
  status: string,
): Record<string, boolean> {
  const map = elementsFromAnalysis(type, analysis);
  const confirmed = status === 'CONFIRMED' || status === 'COMPLETED';
  if (confirmed && savedElements) {
    for (const [key, value] of Object.entries(savedElements)) {
      if (key in map && typeof value === 'boolean') map[key] = value;
    }
  }
  return map;
}

export function RecognizeStep({ ctx }: StepProps) {
  const { project, applyProject, saveParams, pdfSettings, goTo } = ctx;
  const type = project.garmentType;
  const analysis = project.analysis;
  const savedElements = project.params?.elements;
  const status = project.status;

  const [elements, setElements] = useState<Record<string, boolean>>(() =>
    initialElements(type, analysis, savedElements, status),
  );
  const [busy, setBusy] = useState<'analyze' | 'type' | 'confirm' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setElements(initialElements(type, analysis, savedElements, status));
  }, [type, analysis, savedElements, status]);

  const runAnalyze = async () => {
    if (busy) return;
    setError(null);
    setBusy('analyze');
    try {
      const { project: updated } = await api.analyze(project.id);
      applyProject(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось распознать изделие');
    } finally {
      setBusy(null);
    }
  };

  const changeType = async (next: GarmentType) => {
    if (busy || next === type) return;
    setError(null);
    setBusy('type');
    try {
      // Смена категории сбрасывает прежнее распознавание и параметры; настройки PDF сохраняем
      const { project: cleared } = await api.updateProject(project.id, {
        garmentType: next,
        params: { pdf: pdfSettings },
      });
      applyProject(cleared);
      const { project: recognized } = await api.analyze(project.id);
      applyProject(recognized);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сменить категорию изделия');
    } finally {
      setBusy(null);
    }
  };

  const toggle = (key: string) => {
    setElements((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (type === 'JACKET' && key === 'hood') {
        // Капюшон и воротник-стойка взаимоисключающие
        next.collar = !next.hood;
      }
      return next;
    });
  };

  const confirm = async () => {
    if (busy) return;
    setError(null);
    setBusy('confirm');
    try {
      const base = project.params ?? {};
      const rec = analysis?.recommended ?? {};
      const patch: Partial<PatternParams> = { ...base, elements };

      if (type === 'JACKET' || type === 'PANTS') {
        if (!isClothingSize(base.size)) {
          patch.size = isClothingSize(rec.size) ? rec.size : DEFAULT_CLOTHING_SIZE;
          delete patch.measurements;
        }
      } else if (type === 'HAT') {
        if (typeof base.head !== 'number') {
          patch.head = typeof rec.head === 'number' ? rec.head : HAT_HEAD_DEFAULT;
        }
      } else {
        if (typeof base.height !== 'number') {
          patch.height = typeof rec.height === 'number' ? rec.height : TOY_HEIGHT_DEFAULT;
        }
      }

      await saveParams(patch, { status: 'CONFIRMED' });
      goTo('measure');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить параметры');
    } finally {
      setBusy(null);
    }
  };

  const defs = ELEMENT_DEFS[type];
  const busyAny = busy !== null;

  return (
    <div>
      <div className="step-head">
        <h2>Распознавание изделия</h2>
        <p>
          Проверьте, что Tailor увидел на фото. Если фасон или элементы определены неверно — поправьте
          переключателями: лекала построятся по подтверждённому набору.
        </p>
      </div>

      {error && (
        <div className="notice notice--error" role="alert" style={{ marginBottom: 16 }}>
          <span className="notice__icon">!</span>
          <div className="notice__body">{error}</div>
        </div>
      )}

      {!analysis ? (
        <div className="card stack" style={{ alignItems: 'flex-start' }}>
          <div className="notice notice--info">
            <span className="notice__icon">
              <InfoIcon width={18} height={18} />
            </span>
            <div className="notice__body">
              <div className="notice__title">Распознавание ещё не запускалось</div>
              Фото загружены, но анализ не выполнялся. Запустите распознавание — или сразу перейдите к меркам,
              если хотите построить базовый крой без анализа.
            </div>
          </div>
          <div className="row">
            <button type="button" className="btn btn--primary" onClick={() => void runAnalyze()} disabled={busyAny}>
              {busy === 'analyze' ? (
                <>
                  <span className="spinner" /> Анализируем фото…
                </>
              ) : (
                <>
                  <SparklesIcon width={18} height={18} /> Распознать изделие
                </>
              )}
            </button>
            <button type="button" className="btn btn--secondary" onClick={() => goTo('measure')} disabled={busyAny}>
              Перейти к меркам
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="recognize-grid">
            <div className="stack stack--lg">
              <div className="card">
                <div className="analysis-hero">
                  <div>
                    <span className="badge badge--outline">Фасон по фото</span>
                    <div className="analysis-hero__style">{analysis.styleName}</div>
                    <p className="analysis-hero__summary">{analysis.summary}</p>
                  </div>
                  <div className="analysis-hero__side">
                    <span
                      className={`confidence confidence--${
                        analysis.confidence >= 0.75 ? 'high' : analysis.confidence >= 0.5 ? 'mid' : 'low'
                      }`}
                    >
                      <span className="confidence__dot" />
                      {analysis.confidence >= 0.75
                        ? 'Высокая уверенность'
                        : analysis.confidence >= 0.5
                          ? 'Средняя уверенность'
                          : 'Низкая уверенность'}{' '}
                      · {Math.round(analysis.confidence * 100)}%
                    </span>
                    <span className="analysis-hero__provider">
                      {analysis.provider === 'openai'
                        ? 'Распознано через OpenAI Vision'
                        : 'Локальный режим: эвристика без анализа фото'}
                    </span>
                  </div>
                </div>

                {analysis.notice && (
                  <div className="notice notice--warn" style={{ marginTop: 18 }}>
                    <span className="notice__icon">
                      <AlertIcon width={18} height={18} />
                    </span>
                    <div className="notice__body">{analysis.notice}</div>
                  </div>
                )}

                {analysis.warnings.length > 0 && (
                  <div className="notice notice--warn" style={{ marginTop: 12 }}>
                    <span className="notice__icon">
                      <AlertIcon width={18} height={18} />
                    </span>
                    <div className="notice__body">
                      <div className="notice__title">На что обратить внимание</div>
                      <ul style={{ paddingLeft: 18, display: 'grid', gap: 4 }}>
                        {analysis.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>

              <div className="card">
                <div className="card__head">
                  <div>
                    <div className="card__title">Элементы кроя</div>
                    <div className="card__subtitle">
                      Включите то, что есть у вашего изделия. От этих переключателей зависит набор деталей в
                      лекалах.
                    </div>
                  </div>
                </div>
                <div className="elements-list">
                  {defs.map((def) => {
                    const on = elements[def.key] ?? def.default;
                    const lockedByHood = type === 'JACKET' && def.key === 'collar' && elements.hood === true;
                    const disabled = busyAny || lockedByHood;
                    const hint = lockedByHood
                      ? 'Не используется вместе с капюшоном — выключите капюшон, чтобы вернуть стойку.'
                      : (def.hint ?? EXTRA_HINTS[def.key]);
                    return (
                      <label
                        key={def.key}
                        className={`element-row${on ? ' is-on' : ''}${disabled ? ' is-disabled' : ''}`}
                      >
                        <span className="element-row__text">
                          <span className="element-row__label">{def.label}</span>
                          {hint && <span className="element-row__hint">{hint}</span>}
                        </span>
                        <span className="switch">
                          <input
                            type="checkbox"
                            checked={on}
                            disabled={disabled}
                            onChange={() => toggle(def.key)}
                          />
                          <span className="switch__track" />
                          <span className="switch__thumb" />
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <aside className="recognize-side">
              <div className="card">
                <div className="card__title" style={{ marginBottom: 6 }}>
                  Категория изделия
                </div>
                <div className="card__subtitle" style={{ marginBottom: 14 }}>
                  Если ошиблись при создании проекта — переключите категорию. Распознавание запустится заново
                  для нового шаблона.
                </div>
                <div className="type-picker" role="radiogroup" aria-label="Категория изделия">
                  {GARMENT_TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={t === type}
                      className={t === type ? 'is-active' : ''}
                      disabled={busyAny}
                      onClick={() => void changeType(t)}
                    >
                      <GarmentIcon type={t} />
                      {GARMENT_META[t].label}
                    </button>
                  ))}
                </div>
                {busy === 'type' && (
                  <div className="muted small" style={{ marginTop: 10 }}>
                    <span className="spinner" style={{ width: 13, height: 13, verticalAlign: -2, marginRight: 6 }} />
                    Перестраиваем шаблон…
                  </div>
                )}
              </div>

              <div className="card card--soft">
                <div className="section-title">Фото для распознавания</div>
                <div className="row" style={{ gap: 8 }}>
                  {project.photos.map((p) => (
                    <img
                      key={p.id}
                      src={p.url}
                      alt={p.originalName}
                      style={{
                        width: 74,
                        height: 74,
                        objectFit: 'cover',
                        borderRadius: 10,
                        border: '1px solid var(--line)',
                      }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  style={{ marginTop: 12 }}
                  disabled={busyAny}
                  onClick={() => void runAnalyze()}
                >
                  <RefreshIcon width={16} height={16} />
                  {busy === 'analyze' ? 'Распознаём…' : 'Распознать заново'}
                </button>
              </div>
            </aside>
          </div>

          <div className="wizard__nav">
            <button type="button" className="btn btn--secondary" onClick={() => goTo('photos')} disabled={busyAny}>
              <ArrowLeftIcon width={17} height={17} /> К фото
            </button>
            <button type="button" className="btn btn--primary btn--lg" onClick={() => void confirm()} disabled={busyAny}>
              {busy === 'confirm' ? (
                <>
                  <span className="spinner" /> Сохраняем…
                </>
              ) : (
                <>
                  Подтвердить и перейти к меркам <ArrowRightIcon width={18} height={18} />
                </>
              )}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
