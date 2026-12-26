import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  DEFAULT_PDF_SETTINGS,
  GARMENT_META,
  STATUS_LABELS,
  withDefaultPdfSettings,
  type PatternParams,
  type PdfSettings,
  type ProjectDto,
  type ProjectStatus,
} from '@tailor/shared';
import { ApiError, api, type ProjectUpdateBody } from '../../api/client';
import { Stepper, type StepDef } from '../../components/Stepper';
import { AlertIcon, ArrowLeftIcon } from '../../components/icons';
import { hasBuildParams, resumeStep } from '../../lib/format';
import { useAuth } from '../../store/auth';
import { MeasureStep } from './MeasureStep';
import { PdfStep } from './PdfStep';
import { PhotosStep } from './PhotosStep';
import { PreviewStep } from './PreviewStep';
import { RecognizeStep } from './RecognizeStep';
import type { StepKey, WizardCtx } from './types';

const STEPS: StepDef<StepKey>[] = [
  { key: 'photos', label: 'Фото' },
  { key: 'recognize', label: 'Распознавание' },
  { key: 'measure', label: 'Мерки' },
  { key: 'preview', label: 'Лекала' },
  { key: 'pdf', label: 'PDF' },
];

function isStepKey(value: string | undefined): value is StepKey {
  return value === 'photos' || value === 'recognize' || value === 'measure' || value === 'preview' || value === 'pdf';
}

function stepAvailable(step: StepKey, project: ProjectDto): boolean {
  switch (step) {
    case 'photos':
      return true;
    case 'recognize':
    case 'measure':
      return project.photos.length > 0;
    case 'preview':
    case 'pdf':
      return hasBuildParams(project.garmentType, project.params);
  }
}

function fallbackStep(project: ProjectDto): StepKey {
  const preferred = resumeStep(project);
  if (stepAvailable(preferred, project)) return preferred;
  if (stepAvailable('measure', project)) return 'measure';
  return 'photos';
}

/** Последовательная очередь сетевых сохранений, чтобы ответы не обгоняли друг друга. */
function chainTask<T>(chain: { current: Promise<unknown> }, task: () => Promise<T>): Promise<T> {
  const run = chain.current.then(task, task);
  chain.current = run.catch(() => undefined);
  return run;
}

export function ProjectWizardPage() {
  const { id, step: stepParam } = useParams<{ id: string; step?: string }>();
  const navigate = useNavigate();

  const [project, setProject] = useState<ProjectDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ status: number; message: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [settings, setSettings] = useState<PdfSettings>(DEFAULT_PDF_SETTINGS);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const projectRef = useRef<ProjectDto | null>(null);
  const settingsRef = useRef<PdfSettings>(DEFAULT_PDF_SETTINGS);
  const dirtyRef = useRef(false);
  const versionRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const chainRef = useRef<Promise<unknown>>(Promise.resolve());

  const applyProject = useCallback((next: ProjectDto) => {
    projectRef.current = next;
    setProject(next);
  }, []);

  /* ------------------------- Загрузка проекта ------------------------- */

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    setLoading(true);
    setLoadError(null);
    setProject(null);
    setSettingsError(null);
    projectRef.current = null;
    dirtyRef.current = false;
    versionRef.current = 0;
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    chainRef.current = Promise.resolve();

    api
      .getProject(id)
      .then(({ project: loaded }) => {
        if (cancelled) return;
        const pdf = withDefaultPdfSettings(loaded.params?.pdf);
        settingsRef.current = pdf;
        setSettings(pdf);
        applyProject(loaded);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const status = err instanceof ApiError ? err.status : 0;
        if (status === 401) {
          void useAuth
            .getState()
            .logout()
            .finally(() => navigate('/login', { replace: true }));
          return;
        }
        setLoadError({
          status,
          message: err instanceof Error ? err.message : 'Не удалось загрузить проект',
        });
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, reloadKey, applyProject, navigate]);

  /* --------------------- Сохранение настроек PDF ---------------------- */

  const persistSettings = useCallback((): Promise<ProjectDto | null> => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!dirtyRef.current) return Promise.resolve(null);
    const version = versionRef.current;
    const pdf = settingsRef.current;
    return chainTask(chainRef, async () => {
      const cur = projectRef.current;
      // До появления параметров сохранять настройки некуда — они уйдут вместе с первым saveParams
      if (!cur || !cur.params) return null;
      try {
        const { project: updated } = await api.updateProject(cur.id, {
          params: { ...cur.params, pdf },
        });
        applyProject(updated);
        if (versionRef.current === version) {
          dirtyRef.current = false;
          setSettingsError(null);
        }
        return updated;
      } catch (err) {
        dirtyRef.current = true;
        setSettingsError(err instanceof Error ? err.message : 'Не удалось сохранить настройки PDF');
        throw err;
      }
    });
  }, [applyProject]);

  const updateSettings = useCallback(
    (next: PdfSettings) => {
      versionRef.current += 1;
      settingsRef.current = next;
      setSettings(next);
      dirtyRef.current = true;
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        void persistSettings().catch(() => undefined);
      }, 600);
    },
    [persistSettings],
  );

  const saveParams = useCallback(
    (patch: Partial<PatternParams>, extra?: { status?: ProjectStatus }): Promise<ProjectDto> => {
      const pdf = settingsRef.current;
      const version = versionRef.current;
      return chainTask(chainRef, async () => {
        const cur = projectRef.current;
        if (!cur) throw new Error('Проект не загружен');
        const params: PatternParams = { ...(cur.params ?? {}), ...patch, pdf };
        const body: ProjectUpdateBody = { params };
        if (extra?.status) body.status = extra.status;
        const { project: updated } = await api.updateProject(cur.id, body);
        applyProject(updated);
        if (versionRef.current === version) {
          dirtyRef.current = false;
          setSettingsError(null);
        }
        return updated;
      });
    },
    [applyProject],
  );

  // При уходе со страницы мастера сохраняем отложенные настройки
  useEffect(
    () => () => {
      if (timerRef.current != null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (dirtyRef.current) void persistSettings().catch(() => undefined);
    },
    [persistSettings],
  );

  /* ------------------------------ Маршрут ----------------------------- */

  const requested: StepKey | null = isStepKey(stepParam) ? stepParam : null;
  const activeStep: StepKey | null = project && requested && stepAvailable(requested, project) ? requested : null;

  useEffect(() => {
    if (!project) return;
    if (requested && stepAvailable(requested, project)) return;
    navigate(`/projects/${project.id}/${fallbackStep(project)}`, { replace: true });
  }, [project, requested, navigate]);

  useEffect(() => {
    // Мгновенно, без плавной прокрутки из CSS: иначе при смене длинных шагов прокрутка «доезжает» не туда
    if (activeStep) window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeStep]);

  const goTo = useCallback(
    (step: StepKey) => {
      if (!id) return;
      navigate(`/projects/${id}/${step}`);
    },
    [id, navigate],
  );

  const onSelectStep = (step: StepKey) => {
    // Уходя с шага лекал, досрочно сохраняем настройки, если таймер ещё не сработал
    if (dirtyRef.current) void persistSettings().catch(() => undefined);
    goTo(step);
  };

  const retrySettings = () => {
    dirtyRef.current = true;
    void persistSettings().catch(() => undefined);
  };

  const ctx: WizardCtx | null = useMemo(() => {
    if (!project) return null;
    return {
      project,
      applyProject,
      saveParams,
      pdfSettings: settings,
      updateSettings,
      persistSettings,
      goTo,
    };
  }, [project, applyProject, saveParams, settings, updateSettings, persistSettings, goTo]);

  /* ------------------------------ Рендер ------------------------------ */

  if (loading) {
    return (
      <div className="loader-block">
        <span className="spinner spinner--lg" />
        <span>Загружаем проект…</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="card stack" style={{ maxWidth: 640, margin: '24px auto' }}>
        <h2>{loadError.status === 404 ? 'Проект не найден' : 'Не удалось открыть проект'}</h2>
        <div className="notice notice--error" role="alert">
          <span className="notice__icon">
            <AlertIcon width={18} height={18} />
          </span>
          <div className="notice__body">{loadError.message}</div>
        </div>
        <div className="row">
          <Link to="/" className="btn btn--primary">
            <ArrowLeftIcon width={17} height={17} /> Все проекты
          </Link>
          {loadError.status !== 404 && (
            <button type="button" className="btn btn--secondary" onClick={() => setReloadKey((k) => k + 1)}>
              Повторить
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!project || !ctx || !activeStep) {
    return (
      <div className="loader-block">
        <span className="spinner spinner--lg" />
        <span>Переходим к нужному шагу…</span>
      </div>
    );
  }

  return (
    <div className="wizard">
      <Link to="/" className="wizard__back">
        <ArrowLeftIcon width={16} height={16} /> Все проекты
      </Link>

      <div className="wizard__head">
        <h1>{project.title}</h1>
        <span className={`badge badge--${project.status.toLowerCase()}`}>{STATUS_LABELS[project.status]}</span>
        <span className="badge badge--outline">{GARMENT_META[project.garmentType].label}</span>
      </div>

      <div className="wizard__stepper">
        <Stepper steps={STEPS} current={activeStep} isAvailable={(key) => stepAvailable(key, project)} onSelect={onSelectStep} />
      </div>

      {settingsError && (
        <div className="notice notice--warn" role="alert" style={{ marginBottom: 16 }}>
          <span className="notice__icon">
            <AlertIcon width={18} height={18} />
          </span>
          <div className="notice__body">
            <div className="notice__title">Настройки PDF не сохранились</div>
            {settingsError}. Если закрыть страницу сейчас, при следующем открытии проекта настройки вернутся к
            прежним.{' '}
            <button type="button" className="btn btn--secondary btn--sm" style={{ marginLeft: 8 }} onClick={retrySettings}>
              Повторить
            </button>
          </div>
        </div>
      )}

      {activeStep === 'photos' && <PhotosStep ctx={ctx} />}
      {activeStep === 'recognize' && <RecognizeStep ctx={ctx} />}
      {activeStep === 'measure' && <MeasureStep ctx={ctx} />}
      {activeStep === 'preview' && <PreviewStep ctx={ctx} />}
      {activeStep === 'pdf' && <PdfStep ctx={ctx} />}
    </div>
  );
}
