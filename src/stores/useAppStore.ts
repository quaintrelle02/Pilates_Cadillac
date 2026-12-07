import { create } from 'zustand';
import { getDefaultSettings, raterRepo, settingsRepo } from '../db/repositories';
import type { AppSettings, Rater } from '../db/types';
import { getTranslations, type LanguageCode, type TranslationDict } from '../i18n';

export interface ToastMessage {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

interface AppState {
  settings: AppSettings;
  activeRater: Rater | null;
  initialized: boolean;
  toasts: ToastMessage[];
  t: TranslationDict;
  init: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  setLanguage: (lang: LanguageCode) => Promise<void>;
  toggleDarkMode: () => Promise<void>;
  setActiveRater: (rater: Rater) => void;
  pushToast: (type: ToastMessage['type'], message: string) => void;
  dismissToast: (id: string) => void;
}

function applyDarkClass(isDark: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', isDark);
}

export const useAppStore = create<AppState>((set, get) => ({
  settings: getDefaultSettings(),
  activeRater: null,
  initialized: false,
  toasts: [],
  t: getTranslations('id'),

  async init() {
    try {
      const [settings, defaultRater] = await Promise.all([
        settingsRepo.get(),
        raterRepo.ensureDefaultRater(),
      ]);
      applyDarkClass(settings.darkMode);
      set({
        settings,
        activeRater: defaultRater,
        initialized: true,
        t: getTranslations(settings.language),
      });
    } catch (error) {
      console.error('Gagal inisialisasi aplikasi:', error);
      set({ initialized: true });
    }
  },

  async updateSettings(patch) {
    const current = get().settings;
    const next: AppSettings = { ...current, ...patch, id: 'default' };
    await settingsRepo.save(next);
    applyDarkClass(next.darkMode);
    set({
      settings: next,
      t: getTranslations(next.language),
    });
  },

  async setLanguage(lang) {
    await get().updateSettings({ language: lang });
  },

  async toggleDarkMode() {
    const next = !get().settings.darkMode;
    await get().updateSettings({ darkMode: next });
  },

  setActiveRater(rater) {
    set({ activeRater: rater });
  },

  pushToast(type, message) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({ toasts: [...state.toasts, { id, type, message }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 4500);
  },

  dismissToast(id) {
    set((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) }));
  },
}));
