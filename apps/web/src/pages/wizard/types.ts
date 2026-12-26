import type { PdfSettings, PatternParams, ProjectDto, ProjectStatus } from '@tailor/shared';

export type StepKey = 'photos' | 'recognize' | 'measure' | 'preview' | 'pdf';

export interface WizardCtx {
  project: ProjectDto;
  /** Заменить проект в состоянии мастера (после ответа API). */
  applyProject: (project: ProjectDto) => void;
  /** Сохранить параметры построения (с текущими настройками PDF) и вернуть обновлённый проект. */
  saveParams: (patch: Partial<PatternParams>, extra?: { status?: ProjectStatus }) => Promise<ProjectDto>;
  pdfSettings: PdfSettings;
  updateSettings: (next: PdfSettings) => void;
  /** Принудительно сохранить настройки PDF, если есть несохранённые изменения. */
  persistSettings: () => Promise<ProjectDto | null>;
  goTo: (step: StepKey) => void;
}

export interface StepProps {
  ctx: WizardCtx;
}
