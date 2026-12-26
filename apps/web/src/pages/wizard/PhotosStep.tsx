import { useRef, useState, type DragEvent } from 'react';
import {
  MAX_PHOTOS,
  MAX_PHOTO_MB,
  PHOTO_KINDS,
  PHOTO_KIND_LABELS,
  type PhotoDto,
  type PhotoKind,
} from '@tailor/shared';
import { api } from '../../api/client';
import { ArrowRightIcon, SparklesIcon, UploadIcon } from '../../components/icons';
import type { StepProps } from './types';

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = MAX_PHOTO_MB * 1024 * 1024;

function nextMissingKind(photos: PhotoDto[]): PhotoKind | null {
  return PHOTO_KINDS.find((k) => !photos.some((p) => p.kind === k)) ?? null;
}

export function PhotosStep({ ctx }: StepProps) {
  const { project, applyProject, goTo } = ctx;
  const photos = project.photos;

  const [kind, setKind] = useState<PhotoKind>(() => nextMissingKind(photos) ?? 'FRONT');
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [busyPhoto, setBusyPhoto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const full = photos.length >= MAX_PHOTOS;

  const uploadFiles = async (files: File[]) => {
    if (uploading || files.length === 0) return;
    setError(null);

    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) {
      setError(`Можно загрузить не более ${MAX_PHOTOS} фотографий. Удалите лишнюю, чтобы добавить новую.`);
      return;
    }

    const accepted: File[] = [];
    const problems: string[] = [];
    for (const file of files.slice(0, remaining)) {
      if (!ACCEPTED.includes(file.type)) {
        problems.push(`«${file.name}» — неподдерживаемый формат (нужен JPEG, PNG или WebP)`);
      } else if (file.size > MAX_BYTES) {
        problems.push(`«${file.name}» — больше ${MAX_PHOTO_MB} МБ`);
      } else {
        accepted.push(file);
      }
    }
    if (files.length > remaining) problems.push(`можно загрузить не более ${MAX_PHOTOS} фото — лишние файлы пропущены`);
    if (problems.length > 0) setError(`Не загружено: ${problems.join('; ')}.`);
    if (accepted.length === 0) return;

    setUploading(true);
    try {
      let currentKind: PhotoKind | null = kind;
      for (const file of accepted) {
        const { project: updated } = await api.uploadPhoto(project.id, file, currentKind);
        applyProject(updated);
        const next = nextMissingKind(updated.photos);
        currentKind = next;
        if (next) setKind(next);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить фото');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (uploading || full) return;
    void uploadFiles(Array.from(e.dataTransfer.files ?? []));
  };

  const removePhoto = async (photo: PhotoDto) => {
    setError(null);
    setBusyPhoto(photo.id);
    try {
      const { project: updated } = await api.deletePhoto(project.id, photo.id);
      applyProject(updated);
      const next = nextMissingKind(updated.photos);
      if (next) setKind(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить фото');
    } finally {
      setBusyPhoto(null);
    }
  };

  const changeKind = async (photo: PhotoDto, nextKind: PhotoKind) => {
    if (photo.kind === nextKind) return;
    setError(null);
    setBusyPhoto(photo.id);
    try {
      const { project: updated } = await api.updatePhotoKind(project.id, photo.id, nextKind);
      applyProject(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось изменить тип фото');
    } finally {
      setBusyPhoto(null);
    }
  };

  const analyze = async () => {
    if (photos.length === 0 || analyzing || uploading) return;
    setError(null);
    setAnalyzing(true);
    try {
      const { project: updated } = await api.analyze(project.id);
      applyProject(updated);
      goTo('recognize');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось распознать изделие');
    } finally {
      setAnalyzing(false);
    }
  };

  const openPicker = () => {
    if (!uploading && !full) inputRef.current?.click();
  };

  return (
    <div>
      <div className="step-head">
        <h2>Фото изделия</h2>
        <p>
          Загрузите 1–3 фотографии: вид спереди, сзади и деталь (воротник, карман, застёжка). Чем понятнее
          фото, тем точнее распознавание фасона.
        </p>
      </div>

      {error && (
        <div className="notice notice--error" role="alert" style={{ marginBottom: 16 }}>
          <span className="notice__icon">!</span>
          <div className="notice__body">{error}</div>
        </div>
      )}

      <div className="photos-layout">
        <div className="card">
          <div
            className={`dropzone${dragOver ? ' is-drag' : ''}${uploading || full ? ' is-disabled' : ''}`}
            role="button"
            tabIndex={0}
            aria-label="Загрузить фотографии"
            onClick={openPicker}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openPicker();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (!uploading && !full) setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
          >
            <span className="dropzone__icon">
              {uploading ? <span className="spinner spinner--lg" /> : <UploadIcon width={28} height={28} />}
            </span>
            <span className="dropzone__title">
              {uploading
                ? 'Загружаем фото…'
                : full
                  ? 'Загружены все 3 фото'
                  : 'Перетащите фото сюда или нажмите, чтобы выбрать'}
            </span>
            <span className="dropzone__text">
              JPEG, PNG или WebP · до {MAX_PHOTO_MB} МБ · не более {MAX_PHOTOS} фото. Можно выбрать сразу
              несколько файлов.
            </span>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              hidden
              onChange={(e) => void uploadFiles(Array.from(e.target.files ?? []))}
            />
          </div>

          <div className="photo-grid">
            {photos.map((photo) => (
              <div className="photo-card" key={photo.id}>
                <div className="photo-card__img">
                  <img src={photo.url} alt={photo.kind ? PHOTO_KIND_LABELS[photo.kind] : photo.originalName} />
                  <button
                    type="button"
                    className="photo-card__del"
                    title="Удалить фото"
                    aria-label={`Удалить фото «${photo.originalName}»`}
                    disabled={busyPhoto === photo.id || uploading}
                    onClick={() => void removePhoto(photo)}
                  >
                    {busyPhoto === photo.id ? '…' : '×'}
                  </button>
                </div>
                <div className="photo-card__body">
                  <div className="photo-card__kind" role="group" aria-label="Тип фото">
                    {PHOTO_KINDS.map((k) => (
                      <button
                        key={k}
                        type="button"
                        className={photo.kind === k ? 'is-active' : ''}
                        disabled={busyPhoto === photo.id || uploading}
                        onClick={() => void changeKind(photo, k)}
                      >
                        {PHOTO_KIND_LABELS[k]}
                      </button>
                    ))}
                  </div>
                  <div className="photo-card__name" title={photo.originalName}>
                    {photo.originalName}
                  </div>
                </div>
              </div>
            ))}
            {Array.from({ length: Math.max(0, MAX_PHOTOS - photos.length) }).map((_, i) => (
              <div className="photo-slot" key={`slot-${i}`}>
                <span>
                  Место для фото
                  <br />№ {photos.length + i + 1}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <div className="kind-picker">
              <div className="kind-picker__label">Что на следующем фото?</div>
              <div className="segmented segmented--block" role="group" aria-label="Тип следующего фото">
                {PHOTO_KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={kind === k ? 'is-active' : ''}
                    disabled={uploading}
                    onClick={() => setKind(k)}
                  >
                    {PHOTO_KIND_LABELS[k]}
                  </button>
                ))}
              </div>
              <div className="kind-picker__hint">
                Подпись помогает распознаванию: спереди видно застёжку и карманы, сзади — кокетку и капюшон,
                на детали — воротник, манжеты и фурнитуру. Тип уже загруженного фото можно поменять под
                снимком.
              </div>
            </div>
          </div>

          <div className="card card--soft">
            <div className="section-title">Советы для хорошего фото</div>
            <ul className="fact-list">
              <li>
                <span className="fact-list__mark">1</span>
                Снимайте изделие целиком при дневном свете, на однотонном фоне.
              </li>
              <li>
                <span className="fact-list__mark">2</span>
                Разложите вещь ровно или повесьте на плечики — без сильных складок.
              </li>
              <li>
                <span className="fact-list__mark">3</span>
                Для деталей (воротник, карман, манжета) сделайте отдельный крупный кадр.
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="wizard__nav">
        <span className="muted small">
          {photos.length === 0
            ? 'Добавьте хотя бы одно фото, чтобы продолжить'
            : `Загружено ${photos.length} из ${MAX_PHOTOS} фото`}
        </span>
        <div className="wizard__nav-group">
          {project.analysis && (
            <button type="button" className="btn btn--secondary" onClick={() => goTo('recognize')} disabled={analyzing}>
              К результату распознавания
            </button>
          )}
          <button
            type="button"
            className="btn btn--primary btn--lg"
            disabled={photos.length === 0 || uploading || analyzing}
            onClick={() => void analyze()}
          >
            {analyzing ? (
              <>
                <span className="spinner" /> Анализируем фото…
              </>
            ) : (
              <>
                <SparklesIcon width={19} height={19} />
                {project.analysis ? 'Распознать заново' : 'Распознать изделие'}
                <ArrowRightIcon width={18} height={18} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
