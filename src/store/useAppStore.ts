import { create } from 'zustand';
import type { User } from 'firebase/auth';

export interface Profile {
  id: string;
  name: string;
  type: 'Personal' | 'Business' | 'Project';
  createdAt?: any;
}

export type UserRole = 'owner' | 'seller';

interface AppState {
  user: User | null;
  setUser: (user: User | null) => void;
  userRole: UserRole;
  businessId: string | null;
  ownerUid: string | null;
  userDisplayName: string;
  sellerActive: boolean;
  telegramChatId: string | number | null;
  setRoleContext: (ctx: {
    userRole: UserRole;
    businessId: string | null;
    ownerUid: string | null;
    userDisplayName: string;
    sellerActive?: boolean;
    telegramChatId?: string | number | null;
  }) => void;
  profiles: Profile[];
  setProfiles: (profiles: Profile[]) => void;
  currentProfile: Profile | null;
  setCurrentProfile: (profile: Profile | null) => void;
  isLoading: boolean;
  setIsLoading: (isLoading: boolean) => void;
  isPomodoroRunning: boolean;
  setIsPomodoroRunning: (isRunning: boolean) => void;
  workspaceActiveTab: 'list' | 'kanban' | 'notes' | 'calendar';
  setWorkspaceActiveTab: (tab: 'list' | 'kanban' | 'notes' | 'calendar') => void;
  selectedNoteId: string | null;
  setSelectedNoteId: (id: string | null) => void;
  isFocusModeActive: boolean;
  setIsFocusModeActive: (active: boolean) => void;
  isDarkMode: boolean;
  setDarkMode: (dark: boolean) => void;
  toggleDarkMode: () => void;
  isTransactionModalOpen: boolean;
  transactionPreset: TransactionPreset | null;
  openTransactionModal: (preset?: TransactionPreset) => void;
  closeTransactionModal: () => void;
  isAIChatOpen: boolean;
  openAIChat: () => void;
  closeAIChat: () => void;
}

// Permite abrir el asistente de registro con el tipo ya elegido (ej. desde el Inicio)
export interface TransactionPreset {
  type: 'ingreso' | 'gasto_fijo' | 'gasto_variable' | 'inversion' | 'apartado';
}

const getInitialDarkMode = (): boolean => {
  if (typeof window === 'undefined') return false;
  const stored = localStorage.getItem('sofilu_dark_mode');
  // Modo claro de alto contraste por defecto; solo es oscuro si la persona lo eligio
  if (stored !== null) return stored === 'true';
  return false;
};

const initialDark = getInitialDarkMode();
if (typeof document !== 'undefined') {
  if (initialDark) {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

export const useAppStore = create<AppState>((set) => ({
  user: null,
  setUser: (user) => set({ user }),
  userRole: 'owner',
  businessId: null,
  ownerUid: null,
  userDisplayName: '',
  sellerActive: true,
  telegramChatId: null,
  setRoleContext: ({ userRole, businessId, ownerUid, userDisplayName, sellerActive = true, telegramChatId = null }) =>
    set({ userRole, businessId, ownerUid, userDisplayName, sellerActive, telegramChatId }),
  profiles: [],
  setProfiles: (profiles) => set({ profiles }),
  currentProfile: null,
  setCurrentProfile: (profile) => set({ currentProfile: profile }),
  isLoading: true,
  setIsLoading: (isLoading) => set({ isLoading }),
  isPomodoroRunning: false,
  setIsPomodoroRunning: (isPomodoroRunning) => set({ isPomodoroRunning }),
  workspaceActiveTab: 'list',
  setWorkspaceActiveTab: (tab) => set({ workspaceActiveTab: tab }),
  selectedNoteId: null,
  setSelectedNoteId: (id) => set({ selectedNoteId: id }),
  isFocusModeActive: false,
  setIsFocusModeActive: (active) => set({ isFocusModeActive: active }),
  isDarkMode: initialDark,
  setDarkMode: (isDarkMode) => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', isDarkMode);
      localStorage.setItem('sofilu_dark_mode', isDarkMode ? 'true' : 'false');
    }
    set({ isDarkMode });
  },
  isTransactionModalOpen: false,
  transactionPreset: null,
  openTransactionModal: (preset) => set({ isTransactionModalOpen: true, transactionPreset: preset ?? null }),
  closeTransactionModal: () => set({ isTransactionModalOpen: false, transactionPreset: null }),
  isAIChatOpen: false,
  openAIChat: () => set({ isAIChatOpen: true }),
  closeAIChat: () => set({ isAIChatOpen: false }),
  toggleDarkMode: () => {
    set((state) => {
      const next = !state.isDarkMode;
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next);
        localStorage.setItem('sofilu_dark_mode', next ? 'true' : 'false');
      }
      return { isDarkMode: next };
    });
  },
}));
