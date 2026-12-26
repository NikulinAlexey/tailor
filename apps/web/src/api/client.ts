import type {
  AuthResponse,
  GarmentType,
  PatternParams,
  PhotoKind,
  ProjectDto,
  ProjectStatus,
  UserDto,
} from '@tailor/shared';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers();
  let body: BodyInit | undefined;
  if (options.body instanceof FormData) {
    body = options.body;
  } else if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(options.body);
  }

  let res: Response;
  try {
    res = await fetch(path, {
      method: options.method ?? 'GET',
      headers,
      body,
      credentials: 'include',
    });
  } catch {
    throw new ApiError(0, 'Не удалось связаться с сервером. Проверьте, что API запущен (npm run dev).');
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    let message = `Ошибка запроса (${res.status})`;
    if (data && typeof data === 'object' && 'error' in data) {
      const err = (data as { error?: unknown }).error;
      if (typeof err === 'string' && err.trim() !== '') message = err;
    }
    throw new ApiError(res.status, message);
  }

  return data as T;
}

export interface ProjectUpdateBody {
  title?: string;
  garmentType?: GarmentType;
  status?: ProjectStatus;
  params?: PatternParams;
}

export const api = {
  me: () => request<{ user: UserDto }>('/api/auth/me'),
  register: (body: { email: string; password: string; name?: string }) =>
    request<AuthResponse>('/api/auth/register', { method: 'POST', body }),
  login: (body: { email: string; password: string }) =>
    request<AuthResponse>('/api/auth/login', { method: 'POST', body }),
  logout: () => request<{ ok: true }>('/api/auth/logout', { method: 'POST' }),

  listProjects: () => request<{ projects: ProjectDto[] }>('/api/projects'),
  createProject: (body: { title: string; garmentType: GarmentType }) =>
    request<{ project: ProjectDto }>('/api/projects', { method: 'POST', body }),
  getProject: (id: string) => request<{ project: ProjectDto }>(`/api/projects/${id}`),
  updateProject: (id: string, body: ProjectUpdateBody) =>
    request<{ project: ProjectDto }>(`/api/projects/${id}`, { method: 'PATCH', body }),
  deleteProject: (id: string) => request<void>(`/api/projects/${id}`, { method: 'DELETE' }),

  uploadPhoto: (id: string, file: File, kind: PhotoKind | null) => {
    const form = new FormData();
    if (kind) form.append('kind', kind);
    form.append('file', file, file.name);
    return request<{ project: ProjectDto }>(`/api/projects/${id}/photos`, { method: 'POST', body: form });
  },
  updatePhotoKind: (id: string, photoId: string, kind: PhotoKind) =>
    request<{ project: ProjectDto }>(`/api/projects/${id}/photos/${photoId}`, { method: 'PATCH', body: { kind } }),
  deletePhoto: (id: string, photoId: string) =>
    request<{ project: ProjectDto }>(`/api/projects/${id}/photos/${photoId}`, { method: 'DELETE' }),

  analyze: (id: string) => request<{ project: ProjectDto }>(`/api/projects/${id}/analyze`, { method: 'POST' }),
};
