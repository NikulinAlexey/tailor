import type { UserDto } from '@tailor/shared';
import { create } from 'zustand';
import { api } from '../api/client';

interface AuthState {
  user: UserDto | null;
  /** Проверка сессии при старте приложения завершена */
  initialized: boolean;
  init: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name?: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  initialized: false,

  init: async () => {
    try {
      const { user } = await api.me();
      set({ user, initialized: true });
    } catch {
      set({ user: null, initialized: true });
    }
  },

  login: async (email, password) => {
    const { user } = await api.login({ email, password });
    set({ user });
  },

  register: async (email, password, name) => {
    const { user } = await api.register({ email, password, name });
    set({ user });
  },

  logout: async () => {
    try {
      await api.logout();
    } catch {
      // даже если сервер недоступен, локально выходим из аккаунта
    } finally {
      set({ user: null });
    }
  },
}));
