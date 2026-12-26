import { useMemo, useState } from 'react';
import {
  CLOTHING_SIZES,
  DEFAULT_CLOTHING_SIZE,
  HAT_HEAD_DEFAULT,
  HAT_HEAD_MAX,
  HAT_HEAD_MIN,
  HAT_HEAD_STEP,
  JACKET_MEASUREMENT_FIELDS,
  JACKET_SIZE_CHART,
  PANTS_MEASUREMENT_FIELDS,
  PANTS_SIZE_CHART,
  TOY_HEIGHT_DEFAULT,
  TOY_HEIGHT_MAX,
  TOY_HEIGHT_MIN,
  hatHeightFor,
  isClothingSize,
  type ClothingSize,
  type MeasurementField,
} from '@tailor/shared';
import { AlertIcon, ArrowLeftIcon, ArrowRightIcon } from '../../components/icons';
import { fmtNum } from '../../lib/format';
import type { StepProps, WizardCtx } from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function chartValues(type: 'JACKET' | 'PANTS', size: ClothingSize): Record<string, number> {
  return type === 'JACKET' ? { ...JACKET_SIZE_CHART[size] } : { ...PANTS_SIZE_CHART[size] };
}

function buildValues(
  chart: Record<string, number>,
  overrides: Record<string, number> | undefined,
  fields: MeasurementField[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    const v = overrides?.[f.key];
    out[f.key] = String(typeof v === 'number' && Number.isFinite(v) ? v : (chart[f.key] ?? ''));
  }
  return out;
}

function sanityWarnings(type: 'JACKET' | 'PANTS', m: Record<string, number>): string[] {
  const out: string[] = [];
  if (type === 'PANTS') {
    const { waist, hip, length, seatDepth, legOpening } = m as Record<string, number> & {
      waist: number;
      hip: number;
      length: number;
      seatDepth: number;
      legOpening: number;
    };
    if (hip - waist < 4) out.push('Обхват бёдер должен быть больше обхвата талии хотя бы на 4 см — проверьте мерки.');
    if (hip - waist > 42) {
      out.push('Разница между бёдрами и талией больше 42 см — проверьте мерки: лекала могут получиться непропорциональными.');
    }
    if (seatDepth > length * 0.45) out.push('Высота сидения необычно большая для этой длины изделия — проверьте мерку.');
    if (legOpening > hip / 2) out.push('Обхват брючины внизу больше половины обхвата бёдер — брюки получатся очень широкими.');
  } else {
    const { chest, length, sleeveLength, shoulder, neck } = m as Record<string, number> & {
      chest: number;
      length: number;
      sleeveLength: number;
      shoulder: number;
      neck: number;
    };
    if (chest - neck < 40) out.push('Обхват груди слишком мал относительно обхвата шеи — проверьте мерки.');
    if (sleeveLength > length + 5) out.push('Длина рукава больше длины изделия — проверьте мерки.');
    if (shoulder > chest / 4) out.push('Ширина плеча необычно большая для этого обхвата груди — проверьте мерку.');
    if (length < 55) out.push('Длина изделия меньше 55 см — для куртки это коротко; убедитесь, что это задумано.');
  }
  return out;
}

const TIPS: Record<'JACKET' | 'PANTS', string[]> = {
  JACKET: [
    'Обхват груди — по самой выступающей точке груди, лента строго горизонтально.',
    'Длина изделия — от высшей точки плеча у шеи до желаемого низа.',
    'Длина рукава — от плечевого шва до косточки запястья.',
    'Ширина плеча — от основания шеи до плечевого сустава.',
    'Обхват шеи — по основанию шеи, лента проходит над ключицами.',
  ],
  PANTS: [
    'Обхват талии — по линии, где будет сидеть пояс (для брюк на резинке — по естественной талии).',
    'Обхват бёдер — по самым выступающим точкам ягодиц, лента горизонтально.',
    'Длина по боку — от линии талии до желаемого низа.',
    'Высота сидения — сидя на твёрдом стуле, от линии талии до поверхности стула.',
    'Обхват брючины внизу — желаемая ширина штанины по кругу.',
  ],
};

/* ------------------------------ Одежда (S–XXL) --------------------------- */

function ClothingMeasure({ ctx, type }: { ctx: WizardCtx; type: 'JACKET' | 'PANTS' }) {
  const { project, saveParams, goTo } = ctx;
  const params = project.params ?? {};
  const fields = type === 'JACKET' ? JACKET_MEASUREMENT_FIELDS : PANTS_MEASUREMENT_FIELDS;

  const [size, setSize] = useState<ClothingSize>(() =>
    isClothingSize(params.size) ? params.size : DEFAULT_CLOTHING_SIZE,
  );
  const [values, setValues] = useState<Record<string, string>>(() =>
    buildValues(chartValues(type, isClothingSize(params.size) ? params.size : DEFAULT_CLOTHING_SIZE), params.measurements, fields),
  );
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = useMemo(() => {
    const out: Record<string, number | null> = {};
    for (const f of fields) {
      const raw = (values[f.key] ?? '').replace(',', '.').trim();
      const n = raw === '' ? NaN : Number(raw);
      out[f.key] = Number.isFinite(n) ? n : null;
    }
    return out;
  }, [values, fields]);

  const fieldErrors: Record<string, string> = {};
  for (const f of fields) {
    const n = parsed[f.key];
    if (n == null) fieldErrors[f.key] = 'Введите число';
    else if (n < f.min || n > f.max) fieldErrors[f.key] = `Допустимо от ${f.min} до ${f.max} см`;
  }
  const hasErrors = Object.keys(fieldErrors).length > 0;

  const warnings = useMemo(() => {
    if (hasErrors) return [];
    const m: Record<string, number> = {};
    for (const f of fields) m[f.key] = parsed[f.key] as number;
    return sanityWarnings(type, m);
  }, [hasErrors, parsed, fields, type]);

  const chooseSize = (next: ClothingSize) => {
    setSize(next);
    setValues(buildValues(chartValues(type, next), undefined, fields));
    setTouched(true);
  };

  const save = async () => {
    setTouched(true);
    if (hasErrors || busy) return;
    setBusy(true);
    setError(null);
    try {
      const measurements: Record<string, number> = {};
      for (const f of fields) measurements[f.key] = parsed[f.key] as number;
      await saveParams({ size, measurements });
      goTo('preview');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить мерки');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="step-head">
        <h2>Мерки и размер</h2>
        <p>
          Выберите размер — поля заполнятся типовыми мерками. Если снимали мерки с себя или с готового
          изделия, поправьте значения: лекала построятся точно по ним.
        </p>
      </div>

      {error && (
        <div className="notice notice--error" role="alert" style={{ marginBottom: 16 }}>
          <span className="notice__icon">!</span>
          <div className="notice__body">{error}</div>
        </div>
      )}

      <div className="measure-grid">
        <div className="stack stack--lg">
          <div className="card">
            <div className="card__title" style={{ marginBottom: 4 }}>
              Размер
            </div>
            <div className="card__subtitle" style={{ marginBottom: 14 }}>
              Типовые мерки для взрослых S–XXL. При смене размера индивидуальные поправки сбрасываются.
            </div>
            <div className="size-picker" role="group" aria-label="Размер">
              {CLOTHING_SIZES.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={s === size ? 'is-active' : ''}
                  aria-pressed={s === size}
                  onClick={() => chooseSize(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card__head">
              <div>
                <div className="card__title">Мерки изделия</div>
                <div className="card__subtitle">
                  Все значения в сантиметрах. Допустимые диапазоны подсказаны под полями.
                </div>
              </div>
            </div>
            <div className="fields-grid">
              {fields.map((f) => {
                const invalid = touched && Boolean(fieldErrors[f.key]);
                return (
                  <div className="field" key={f.key}>
                    <label className="field__label" htmlFor={`m-${f.key}`}>
                      {f.label}
                    </label>
                    <div className="input-group">
                      <input
                        id={`m-${f.key}`}
                        className={`input input--num${invalid ? ' input--invalid' : ''}`}
                        type="number"
                        inputMode="decimal"
                        step={f.step}
                        min={f.min}
                        max={f.max}
                        value={values[f.key] ?? ''}
                        onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                      />
                      <span className="input-group__suffix">см</span>
                    </div>
                    {invalid ? (
                      <span className="field__error">{fieldErrors[f.key]}</span>
                    ) : (
                      <span className="field__hint">
                        от {f.min} до {f.max} см
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <aside className="measure-aside">
          {warnings.length > 0 && (
            <div className="notice notice--warn">
              <span className="notice__icon">
                <AlertIcon width={18} height={18} />
              </span>
              <div className="notice__body">
                <div className="notice__title">Проверьте мерки</div>
                <ul style={{ paddingLeft: 18, display: 'grid', gap: 4 }}>
                  {warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          <div className="card card--soft">
            <div className="section-title">Как снимать мерки</div>
            <ul className="fact-list">
              {TIPS[type].map((tip, i) => (
                <li key={i}>
                  <span className="fact-list__mark">{i + 1}</span>
                  {tip}
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      <div className="wizard__nav">
        <button type="button" className="btn btn--secondary" onClick={() => goTo('recognize')} disabled={busy}>
          <ArrowLeftIcon width={17} height={17} /> К распознаванию
        </button>
        <button type="button" className="btn btn--primary btn--lg" onClick={() => void save()} disabled={busy}>
          {busy ? (
            <>
              <span className="spinner" /> Сохраняем…
            </>
          ) : (
            <>
              Сохранить и показать лекала <ArrowRightIcon width={18} height={18} />
            </>
          )}
        </button>
      </div>
    </>
  );
}

/* --------------------------------- Шапка --------------------------------- */

function HatMeasure({ ctx }: { ctx: WizardCtx }) {
  const { project, saveParams, goTo } = ctx;
  const params = project.params ?? {};
  const [head, setHead] = useState<number>(() =>
    clamp(Math.round(params.head ?? HAT_HEAD_DEFAULT), HAT_HEAD_MIN, HAT_HEAD_MAX),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const height = hatHeightFor(head);
  const fill = ((head - HAT_HEAD_MIN) / (HAT_HEAD_MAX - HAT_HEAD_MIN)) * 100;
  const cuff = project.params?.elements?.cuff !== false;
  const lining = project.params?.elements?.lining !== false;

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await saveParams({ head });
      goTo('preview');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить мерку');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="step-head">
        <h2>Обхват головы</h2>
        <p>
          Измерьте обхват головы сантиметровой лентой: она проходит через середину лба, над ушами и по самой
          выступающей точке затылка. Шапка строится из шести клиньев с небольшим припуском на облегание.
        </p>
      </div>

      {error && (
        <div className="notice notice--error" role="alert" style={{ marginBottom: 16 }}>
          <span className="notice__icon">!</span>
          <div className="notice__body">{error}</div>
        </div>
      )}

      <div className="measure-grid">
        <div className="card">
          <div className="measure-slider">
            <div className="measure-slider__value">
              <strong>{head}</strong>
              <span>см</span>
            </div>
            <input
              className="range"
              type="range"
              min={HAT_HEAD_MIN}
              max={HAT_HEAD_MAX}
              step={HAT_HEAD_STEP}
              value={head}
              aria-label="Обхват головы, см"
              style={{ ['--fill' as string]: `${fill}%` }}
              onChange={(e) => setHead(Number(e.target.value))}
            />
            <div className="measure-slider__scale">
              <span>{HAT_HEAD_MIN} см</span>
              <span>{Math.round((HAT_HEAD_MIN + HAT_HEAD_MAX) / 2)} см</span>
              <span>{HAT_HEAD_MAX} см</span>
            </div>
          </div>

          <hr className="divider" style={{ margin: '20px 0' }} />

          <div className="result-box">
            <div className="result-box__row">
              <span>Высота шапки</span>
              <strong>{fmtNum(height)} см</strong>
            </div>
            <div className="result-box__row">
              <span>Клиньев тульи</span>
              <strong>6 шт.</strong>
            </div>
            <div className="result-box__row">
              <span>Отворот</span>
              <strong>{cuff ? '5,5 см в готовом виде' : 'не предусмотрен'}</strong>
            </div>
            <div className="result-box__row">
              <span>Подкладка</span>
              <strong>{lining ? 'да' : 'нет'}</strong>
            </div>
          </div>
        </div>

        <aside className="measure-aside">
          <div className="card card--soft">
            <div className="section-title">Подсказки</div>
            <ul className="fact-list">
              <li>
                <span className="fact-list__mark">1</span>
                Диапазон обхватов — от 44 до 62 см, шаг 2 см. Для ребёнка выберите 44–52 см, для взрослого —
                54–62 см.
              </li>
              <li>
                <span className="fact-list__mark">2</span>
                Высота шапки рассчитывается автоматически: {fmtNum(height)} см при обхвате {head} см.
              </li>
              <li>
                <span className="fact-list__mark">3</span>
                Для тянущегося трикотажа отворот можно сделать короче на 2–4 см — подсказка будет в PDF.
              </li>
            </ul>
          </div>
        </aside>
      </div>

      <div className="wizard__nav">
        <button type="button" className="btn btn--secondary" onClick={() => goTo('recognize')} disabled={busy}>
          <ArrowLeftIcon width={17} height={17} /> К распознаванию
        </button>
        <button type="button" className="btn btn--primary btn--lg" onClick={() => void save()} disabled={busy}>
          {busy ? (
            <>
              <span className="spinner" /> Сохраняем…
            </>
          ) : (
            <>
              Сохранить и показать лекала <ArrowRightIcon width={18} height={18} />
            </>
          )}
        </button>
      </div>
    </>
  );
}

/* -------------------------------- Игрушка -------------------------------- */

function ToyMeasure({ ctx }: { ctx: WizardCtx }) {
  const { project, saveParams, goTo } = ctx;
  const params = project.params ?? {};
  const [height, setHeight] = useState<number>(() =>
    clamp(Math.round(params.height ?? TOY_HEIGHT_DEFAULT), TOY_HEIGHT_MIN, TOY_HEIGHT_MAX),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fill = ((height - TOY_HEIGHT_MIN) / (TOY_HEIGHT_MAX - TOY_HEIGHT_MIN)) * 100;
  const ears = project.params?.elements?.ears !== false;
  const muzzle = project.params?.elements?.muzzle !== false;

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await saveParams({ height });
      goTo('preview');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить размер');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="step-head">
        <h2>Высота игрушки</h2>
        <p>
          Выберите желаемую высоту готовой игрушки — все детали (голова, туловище, лапы, уши, мордочка)
          пересчитаются пропорционально. Диапазон — от {TOY_HEIGHT_MIN} до {TOY_HEIGHT_MAX} см.
        </p>
      </div>

      {error && (
        <div className="notice notice--error" role="alert" style={{ marginBottom: 16 }}>
          <span className="notice__icon">!</span>
          <div className="notice__body">{error}</div>
        </div>
      )}

      <div className="measure-grid">
        <div className="card">
          <div className="measure-slider">
            <div className="measure-slider__value">
              <strong>{height}</strong>
              <span>см</span>
            </div>
            <input
              className="range"
              type="range"
              min={TOY_HEIGHT_MIN}
              max={TOY_HEIGHT_MAX}
              step={1}
              value={height}
              aria-label="Высота игрушки, см"
              style={{ ['--fill' as string]: `${fill}%` }}
              onChange={(e) => setHeight(Number(e.target.value))}
            />
            <div className="measure-slider__scale">
              <span>{TOY_HEIGHT_MIN} см</span>
              <span>36 см</span>
              <span>{TOY_HEIGHT_MAX} см</span>
            </div>
          </div>

          <hr className="divider" style={{ margin: '20px 0' }} />

          <div className="result-box">
            <div className="result-box__row">
              <span>Голова (ширина × высота)</span>
              <strong>
                {fmtNum(0.41 * height)} × {fmtNum(0.35 * height)} см
              </strong>
            </div>
            <div className="result-box__row">
              <span>Туловище (ширина × высота)</span>
              <strong>
                {fmtNum(0.4 * height)} × {fmtNum(0.42 * height)} см
              </strong>
            </div>
            <div className="result-box__row">
              <span>Верхние лапы</span>
              <strong>
                {fmtNum(0.13 * height)} × {fmtNum(0.32 * height)} см, 4 шт.
              </strong>
            </div>
            <div className="result-box__row">
              <span>Нижние лапы</span>
              <strong>
                {fmtNum(0.164 * height)} × {fmtNum(0.32 * height)} см, 4 шт.
              </strong>
            </div>
            <div className="result-box__row">
              <span>Уши / мордочка</span>
              <strong>
                {ears ? 'да' : 'нет'} / {muzzle ? 'да' : 'нет'}
              </strong>
            </div>
          </div>
        </div>

        <aside className="measure-aside">
          <div className="card card--soft">
            <div className="section-title">Подсказки</div>
            <ul className="fact-list">
              <li>
                <span className="fact-list__mark">1</span>
                Высота 25 см — удобный настольный мишка; 40–60 см — игрушка, которую можно обнять.
              </li>
              <li>
                <span className="fact-list__mark">2</span>
                Все детали строятся по пропорциям от высоты, поэтому выкройка остаётся узнаваемой в любом
                размере.
              </li>
              <li>
                <span className="fact-list__mark">3</span>
                Для маленьких детей не используйте мелкие твёрдые детали и выбирайте безопасные материалы.
              </li>
            </ul>
          </div>
        </aside>
      </div>

      <div className="wizard__nav">
        <button type="button" className="btn btn--secondary" onClick={() => goTo('recognize')} disabled={busy}>
          <ArrowLeftIcon width={17} height={17} /> К распознаванию
        </button>
        <button type="button" className="btn btn--primary btn--lg" onClick={() => void save()} disabled={busy}>
          {busy ? (
            <>
              <span className="spinner" /> Сохраняем…
            </>
          ) : (
            <>
              Сохранить и показать лекала <ArrowRightIcon width={18} height={18} />
            </>
          )}
        </button>
      </div>
    </>
  );
}

export function MeasureStep({ ctx }: StepProps) {
  const type = ctx.project.garmentType;
  if (type === 'JACKET' || type === 'PANTS') return <ClothingMeasure ctx={ctx} type={type} />;
  if (type === 'HAT') return <HatMeasure ctx={ctx} />;
  return <ToyMeasure ctx={ctx} />;
}
