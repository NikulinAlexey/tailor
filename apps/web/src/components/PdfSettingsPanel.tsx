import {
  OVERLAP_OPTIONS,
  SEAM_ALLOWANCE_MAX,
  SEAM_ALLOWANCE_MIN,
  type GarmentType,
  type PdfSettings,
} from '@tailor/shared';
import { fmtNum } from '../lib/format';

interface ToggleDef {
  label: string;
  hint: string;
}

const DETAILS: Partial<Record<GarmentType, ToggleDef>> = {
  JACKET: {
    label: 'Мелкие детали',
    hint: 'Подборта, обтачка горловины спинки, накладные карманы и клапаны.',
  },
  PANTS: {
    label: 'Мелкие детали',
    hint: 'Мешковина и обтачка входа в боковой карман (если карманы включены на шаге распознавания).',
  },
  TOY: {
    label: 'Мелкие детали',
    hint: 'Нос из фетра или плотной ткани (если мордочка включена на шаге распознавания).',
  },
};

const LINING: Partial<Record<GarmentType, ToggleDef>> = {
  JACKET: {
    label: 'Детали подкладки',
    hint: 'Спинка, полочки, рукава и капюшон из подкладочной ткани (укорачиваются по низу на 2 см).',
  },
  HAT: {
    label: 'Детали подкладки',
    hint: 'Клинья тульи и отворот из подкладочной ткани.',
  },
};

interface PdfSettingsPanelProps {
  type: GarmentType;
  settings: PdfSettings;
  onChange: (next: PdfSettings) => void;
  disabled?: boolean;
}

export function PdfSettingsPanel({ type, settings, onChange, disabled = false }: PdfSettingsPanelProps) {
  const seamFill = ((settings.seamAllowance - SEAM_ALLOWANCE_MIN) / (SEAM_ALLOWANCE_MAX - SEAM_ALLOWANCE_MIN)) * 100;
  const details = DETAILS[type];
  const lining = LINING[type];

  const patch = (part: Partial<PdfSettings>) => onChange({ ...settings, ...part });
  const seamRounded = Math.round(settings.seamAllowance * 10) / 10;

  return (
    <div className="settings-panel">
      <div className="settings-panel__title">Настройки PDF</div>

      <div className="setting">
        <div className="setting__head">
          <label className="setting__label" htmlFor="seam-allowance">
            Припуск на шов
          </label>
          <span className="setting__value">{fmtNum(settings.seamAllowance)} см</span>
        </div>
        <input
          id="seam-allowance"
          className="range"
          type="range"
          min={SEAM_ALLOWANCE_MIN}
          max={SEAM_ALLOWANCE_MAX}
          step={0.1}
          value={settings.seamAllowance}
          disabled={disabled}
          style={{ ['--fill' as string]: `${seamFill}%` }}
          onChange={(e) => patch({ seamAllowance: Math.round(Number(e.target.value) * 10) / 10 })}
        />
        <div className="setting__hint">
          {seamRounded === 0
            ? 'Без припуска: печатается только линия шва — удобно, если вы добавляете припуск при раскрое сами.'
            : `Контур детали увеличится на ${fmtNum(seamRounded)} см по всему периметру. Сплошная линия — линия реза, пунктир — линия шва.`}
        </div>
      </div>

      <div className="setting">
        <div className="setting__head">
          <span className="setting__label" id="overlap-label">
            Нахлёст листов A4
          </span>
          <span className="setting__value">{fmtNum(settings.overlap)} см</span>
        </div>
        <div className="segmented segmented--block" role="group" aria-labelledby="overlap-label">
          {OVERLAP_OPTIONS.map((o) => (
            <button
              key={o}
              type="button"
              className={Math.abs(settings.overlap - o) < 0.01 ? 'is-active' : ''}
              aria-pressed={Math.abs(settings.overlap - o) < 0.01}
              disabled={disabled}
              onClick={() => patch({ overlap: o })}
            >
              {fmtNum(o)} см
            </button>
          ))}
        </div>
        <div className="setting__hint">
          Зона нахлёста при склейке соседних листов. Больше нахлёст — проще склеивать, но чуть больше листов.
        </div>
      </div>

      {(details || lining) && (
        <>
          <hr className="divider" />
          {details && (
            <label className={`setting setting--switch${disabled ? ' is-disabled' : ''}`}>
              <span className="setting__head">
                <span className="setting__label">{details.label}</span>
                <span className="setting__hint">{details.hint}</span>
              </span>
              <span className="switch">
                <input
                  type="checkbox"
                  checked={settings.includeDetails}
                  disabled={disabled}
                  onChange={(e) => patch({ includeDetails: e.target.checked })}
                />
                <span className="switch__track" />
                <span className="switch__thumb" />
              </span>
            </label>
          )}
          {lining && (
            <label className={`setting setting--switch${disabled ? ' is-disabled' : ''}`}>
              <span className="setting__head">
                <span className="setting__label">{lining.label}</span>
                <span className="setting__hint">{lining.hint}</span>
              </span>
              <span className="switch">
                <input
                  type="checkbox"
                  checked={settings.includeLining}
                  disabled={disabled}
                  onChange={(e) => patch({ includeLining: e.target.checked })}
                />
                <span className="switch__track" />
                <span className="switch__thumb" />
              </span>
            </label>
          )}
        </>
      )}
    </div>
  );
}
