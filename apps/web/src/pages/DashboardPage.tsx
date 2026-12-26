import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  GARMENT_META,
  GARMENT_TYPE_HINTS,
  GARMENT_TYPES,
  STATUS_LABELS,
  type GarmentType,
  type ProjectDto,
} from '@tailor/shared';
import { api } from '../api/client';
import { GarmentIcon } from '../components/GarmentIcon';
import { PlusIcon, ScissorsIcon, SparklesIcon, TrashIcon, UploadIcon } from '../components/icons';
import { formatDate, resumeStep, sizeBadge } from '../lib/format';

function defaultTitle(type: GarmentType): string {
  const date = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(new Date());
  return `${GARMENT_META[type].label} — ${date}`;
}

export function DashboardPage() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<ProjectDto[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [type, setType] = useState<GarmentType>('JACKET');
  const [title, setTitle] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.listProjects();
      setProjects(res.projects);
      setLoadError(null);
    } catch (err) {
      setProjects([]);
      setLoadError(err instanceof Error ? err.message : 'Не удалось загрузить проекты');
    }
  }, []);

  useEffect(() => {
    void load();
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [load]);

  const openCreate = () => {
    setCreating(true);
    setActionError(null);
    setTitleTouched(false);
    setTitle('');
  };

  const effectiveTitle = titleTouched && title.trim() !== '' ? title.trim() : defaultTitle(type);

  const onCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const { project } = await api.createProject({ title: effectiveTitle, garmentType: type });
      navigate(`/projects/${project.id}/photos`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Не удалось создать проект');
      setBusy(false);
    }
  };

  const onDelete = async (project: ProjectDto) => {
    const ok = window.confirm(
      `Удалить проект «${project.title}»?\nФотографии и сохранённые параметры будут удалены без возможности восстановления.`,
    );
    if (!ok) return;
    setDeletingId(project.id);
    setActionError(null);
    try {
      await api.deleteProject(project.id);
      setProjects((list) => (list ?? []).filter((p) => p.id !== project.id));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Не удалось удалить проект');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="dashboard">
      <div className="dashboard__head">
        <div>
          <h1>Мои проекты</h1>
          <p className="dashboard__lead">
            Загрузите фото изделия — Tailor поможет распознать фасон, построит лекала по меркам и соберёт
            PDF для печати на A4. Все параметры сохраняются, PDF можно сформировать заново в любой момент.
          </p>
        </div>
        {!creating && (
          <button type="button" className="btn btn--primary btn--lg" onClick={openCreate}>
            <PlusIcon width={19} height={19} />
            Новое изделие
          </button>
        )}
      </div>

      {actionError && (
        <div className="notice notice--error" role="alert" style={{ marginBottom: 18 }}>
          <span className="notice__icon">!</span>
          <div className="notice__body">{actionError}</div>
        </div>
      )}

      {creating && (
        <form className="card create-panel" onSubmit={onCreate}>
          <div className="create-panel__title">Что будем шить?</div>
          <p className="create-panel__lead">
            Выберите категорию изделия — от неё зависит набор лекал и мерки. Категорию можно будет поменять на
            шаге распознавания.
          </p>

          <div className="field">
            <label className="field__label" htmlFor="project-title">
              Название проекта
            </label>
            <input
              id="project-title"
              className="input"
              type="text"
              maxLength={120}
              placeholder={defaultTitle(type)}
              value={titleTouched ? title : ''}
              onChange={(e) => {
                setTitleTouched(true);
                setTitle(e.target.value);
              }}
            />
            <span className="field__hint">Если оставить поле пустым, проект получит имя «{defaultTitle(type)}».</span>
          </div>

          <div className="create-panel__types" role="radiogroup" aria-label="Категория изделия">
            {GARMENT_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={type === t}
                className={`type-card${type === t ? ' is-active' : ''}`}
                onClick={() => setType(t)}
              >
                <span className="type-card__icon">
                  <GarmentIcon type={t} />
                </span>
                <span className="type-card__name">{GARMENT_META[t].label}</span>
                <span className="type-card__hint">{GARMENT_TYPE_HINTS[t]}</span>
              </button>
            ))}
          </div>

          <div className="create-panel__actions">
            <button type="submit" className="btn btn--primary" disabled={busy}>
              {busy && <span className="spinner" />}
              {busy ? 'Создаём…' : 'Создать проект и перейти к фото'}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => setCreating(false)} disabled={busy}>
              Отмена
            </button>
          </div>
        </form>
      )}

      {loadError && (
        <div className="notice notice--error" role="alert" style={{ marginBottom: 18 }}>
          <span className="notice__icon">!</span>
          <div className="notice__body">
            <div className="notice__title">Не удалось загрузить проекты</div>
            {loadError}
          </div>
        </div>
      )}

      {projects === null ? (
        <div className="loader-block">
          <span className="spinner spinner--lg" />
          <span>Загружаем проекты…</span>
        </div>
      ) : projects.length === 0 ? (
        creating ? null : (
        <div className="card empty-state">
          <div className="empty-state__art" aria-hidden="true">
            <span className="empty-state__step">
              <UploadIcon />
            </span>
            <span className="empty-state__arrow">→</span>
            <span className="empty-state__step">
              <SparklesIcon />
            </span>
            <span className="empty-state__arrow">→</span>
            <span className="empty-state__step">
              <ScissorsIcon />
            </span>
          </div>
          <div className="empty-state__title">Пока нет ни одного проекта</div>
          <p className="empty-state__text">
            Начните с фотографии: куртка, брюки, шапка или мягкая игрушка. Дальше Tailor подскажет, что
            уточнить, построит лекала и подготовит PDF для печати на A4.
          </p>
          <button type="button" className="btn btn--primary btn--lg" onClick={openCreate}>
            <PlusIcon width={19} height={19} />
            Создать первый проект
          </button>
        </div>
        )
      ) : (
        <div className="projects-grid">
          {projects.map((project) => {
            const step = resumeStep(project);
            return (
              <article key={project.id} className="card project-card">
                <div className="project-card__top">
                  <span className="project-card__type">
                    <GarmentIcon type={project.garmentType} />
                    {GARMENT_META[project.garmentType].label}
                  </span>
                  <span className={`badge badge--${project.status.toLowerCase()}`}>
                    {STATUS_LABELS[project.status]}
                  </span>
                </div>
                <h3 className="project-card__title">{project.title}</h3>
                <div className="project-card__meta">
                  <span>
                    {project.photos.length > 0
                      ? `Фото: ${project.photos.length} из 3`
                      : 'Фото не загружены'}
                  </span>
                  <span>{sizeBadge(project.garmentType, project.params)}</span>
                  <span>обновлён {formatDate(project.updatedAt)}</span>
                </div>
                <div className="project-card__foot">
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => navigate(`/projects/${project.id}/${step}`)}
                  >
                    {project.status === 'COMPLETED' ? 'Открыть PDF' : 'Продолжить'}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="Удалить проект"
                    aria-label={`Удалить проект «${project.title}»`}
                    disabled={deletingId === project.id}
                    onClick={() => void onDelete(project)}
                  >
                    {deletingId === project.id ? <span className="spinner" /> : <TrashIcon width={17} height={17} />}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
