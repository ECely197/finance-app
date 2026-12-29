import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Home, Plus, TrendingUp, Settings, LogOut,
  ScrollText, Target, CheckSquare, Moon, Sun, CalendarClock, X, Sparkles, Store
} from 'lucide-react';
import { ProfileSelector } from './ProfileSelector';
import { TransactionForm } from '../transactions/TransactionForm';
import { AIChatSheet } from '../ai/AIChatSheet';
import { GlobalTaskTicker } from './GlobalTaskTicker';
import { GlobalCommandPalette } from './GlobalCommandPalette';
import { DailyClosingModal } from '../dashboard/DailyClosingModal';
import { QuickVisitButton } from '../visits/QuickVisitButton';
import { auth } from '../../lib/firebase';
import { signOut } from 'firebase/auth';
import { useAppStore } from '../../store/useAppStore';

const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 36,
};

export const MainLayout = () => {
  const location = useLocation();
  const [showClosingModal, setShowClosingModal] = useState(false);

  const {
    userRole,
    isPomodoroRunning,
    isDarkMode,
    toggleDarkMode,
    isTransactionModalOpen,
    transactionPreset,
    openTransactionModal,
    closeTransactionModal,
    isAIChatOpen,
    openAIChat,
    closeAIChat,
  } = useAppStore();

  const isSeller = userRole === 'seller';

  const navItems = isSeller
    ? [{ name: 'Caja del Día', path: '/caja', icon: Store }]
    : [
        { name: 'Inicio', path: '/dashboard', icon: Home },
        { name: 'Historial', path: '/transactions', icon: ScrollText },
        { name: 'Deudas y metas', path: '/obligations', icon: Target },
        { name: 'Inversiones', path: '/investments', icon: TrendingUp },
        { name: 'Gastos fijos', path: '/recurring', icon: CalendarClock },
        { name: 'Proyectos', path: '/projects', icon: CheckSquare },
        { name: 'Ajustes', path: '/settings', icon: Settings },
      ];

  // 4 pestañas limpias para barra flotante One UI 9.5 (adaptable desde 280px)
  const mobileNavItems = [
    { name: 'Inicio', path: '/dashboard', icon: Home },
    { name: 'Historial', path: '/transactions', icon: ScrollText },
    { name: 'Deudas', path: '/obligations', icon: Target },
    { name: 'Ajustes', path: '/settings', icon: Settings },
  ];

  const handleLogout = () => {
    signOut(auth);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTransactionModalOpen) {
        e.preventDefault();
        closeTransactionModal();
        return;
      }

      const target = e.target as HTMLElement;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if (e.key.toLowerCase() === 'n' || e.key.toLowerCase() === 'a') {
        e.preventDefault();
        if (isTransactionModalOpen) closeTransactionModal();
        else openTransactionModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTransactionModalOpen, openTransactionModal, closeTransactionModal]);

  return (
    <>
      {!isSeller && <GlobalCommandPalette />}
      {!isSeller && <GlobalTaskTicker />}
      {!isSeller && <DailyClosingModal isOpen={showClosingModal} onClose={() => setShowClosingModal(false)} />}
      {!isSeller && <AIChatSheet isOpen={isAIChatOpen} onClose={closeAIChat} />}

      <div className="min-h-screen bg-[#F4F6F9] dark:bg-black text-slate-900 dark:text-zinc-100 flex flex-col md:flex-row overflow-x-hidden selection:bg-[#1A73E8]/15 selection:text-[#1A73E8]">

        {/* Sidebar Desktop */}
        <aside className="hidden md:flex flex-col w-64 bg-white dark:bg-[#141416] p-5 fixed h-full z-10 border-r border-slate-200/70 dark:border-white/[0.06]">
          <div className="mb-6 flex items-center justify-between px-1">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-[#1A73E8] text-white flex items-center justify-center font-bold text-base shadow-sm">
                S
              </div>
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">SofiLu</span>
            </div>
            <button
              onClick={toggleDarkMode}
              className="w-9 h-9 flex items-center justify-center rounded-full bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-600 dark:text-zinc-300 hover:text-[#1A73E8] active:scale-95 transition"
              title={isDarkMode ? 'Modo claro' : 'Modo oscuro AMOLED'}
              aria-label={isDarkMode ? 'Modo claro' : 'Modo oscuro AMOLED'}
            >
              {isDarkMode ? <Sun size={17} className="text-amber-400" /> : <Moon size={17} />}
            </button>
          </div>

          <button
            onClick={() => openTransactionModal()}
            className="w-full mb-6 bg-[#1A73E8] hover:bg-[#1557B0] text-white flex items-center justify-center gap-2 h-11 rounded-full font-semibold text-sm shadow-sm active:scale-[0.98] transition"
          >
            <Plus size={18} strokeWidth={2.5} />
            <span>Nuevo movimiento</span>
          </button>

          <nav className="flex-1 space-y-1 overflow-y-auto custom-scrollbar">
            {navItems.map((item) => (
              <NavLink
                key={item.name}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 h-11 rounded-full font-medium text-sm transition-colors ${
                    isActive
                      ? 'bg-[#1A73E8]/10 text-[#1A73E8] dark:text-[#60A5FA] font-semibold'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-[#EEF2F6]/70 dark:hover:bg-[#1F1F23]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <item.icon size={18} strokeWidth={isActive ? 2.4 : 1.9} />
                    <span className="truncate">{item.name}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="mt-auto pt-3 border-t border-slate-200/70 dark:border-white/[0.06] space-y-1">
            {!isSeller && (
              <button
                onClick={() => setShowClosingModal(true)}
                className="flex items-center gap-3 px-3.5 h-10 text-slate-600 dark:text-zinc-400 hover:text-[#1A73E8] hover:bg-[#EEF2F6]/70 dark:hover:bg-[#1F1F23] rounded-full transition-colors w-full font-medium text-sm"
              >
                <CalendarClock size={18} />
                <span>Cierre del día</span>
              </button>
            )}
            <button
              onClick={handleLogout}
              className="flex items-center gap-3 px-3.5 h-10 text-slate-600 dark:text-zinc-400 hover:text-rose-600 hover:bg-rose-500/10 rounded-full transition-colors w-full font-medium text-sm"
            >
              <LogOut size={18} />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 md:ml-64 pb-24 md:pb-8 w-full min-h-screen flex flex-col min-w-0">
          <header className="sticky top-0 z-40 bg-[#F4F6F9]/90 dark:bg-black/90 backdrop-blur-md px-4 md:px-8 py-2.5 flex items-center gap-2 border-b border-slate-200/60 dark:border-white/[0.06]">
            <div className="md:hidden flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#1A73E8] text-white flex items-center justify-center font-bold text-sm shrink-0">S</div>
              <span className="font-bold tracking-tight text-slate-900 dark:text-white text-[15px] truncate max-[320px]:hidden">SofiLu</span>
            </div>

            <div className="ml-auto flex items-center gap-1.5 shrink-0">
              {!isSeller && (
                <button
                  onClick={openAIChat}
                  className="h-10 px-3 max-[360px]:w-10 max-[360px]:px-0 flex items-center justify-center gap-1.5 bg-gradient-to-r from-[#1A73E8]/12 to-indigo-500/12 hover:from-[#1A73E8]/18 hover:to-indigo-500/18 text-[#1A73E8] dark:text-[#60A5FA] border border-[#1A73E8]/20 rounded-full text-xs font-semibold active:scale-95 transition"
                  title="Preguntar a la IA"
                  aria-label="Preguntar a la IA"
                >
                  <Sparkles size={16} strokeWidth={2.2} className="shrink-0" />
                  <span className="max-[360px]:hidden">IA</span>
                </button>
              )}
              <button
                onClick={toggleDarkMode}
                className="md:hidden w-10 h-10 flex items-center justify-center text-slate-600 dark:text-zinc-300 bg-white dark:bg-[#141416] border border-slate-200/70 dark:border-white/[0.06] rounded-full active:scale-95 transition"
                title={isDarkMode ? 'Modo claro' : 'Modo oscuro AMOLED'}
                aria-label={isDarkMode ? 'Modo claro' : 'Modo oscuro AMOLED'}
              >
                {isDarkMode ? <Sun size={17} className="text-amber-400" /> : <Moon size={17} />}
              </button>
              {isSeller ? (
                <button
                  onClick={handleLogout}
                  className="h-10 px-3 flex items-center justify-center gap-1.5 text-rose-600 dark:text-rose-400 bg-white dark:bg-[#141416] border border-slate-200/70 dark:border-white/[0.06] rounded-full text-xs font-semibold active:scale-95 transition"
                  title="Cerrar sesión"
                >
                  <LogOut size={15} />
                  <span>Salir</span>
                </button>
              ) : (
                <ProfileSelector />
              )}
            </div>
          </header>

          <div className="flex-1 px-3.5 py-4 sm:px-6 md:px-8 max-w-5xl mx-auto w-full">
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </div>
        </main>

        {/* Barra inferior flotante One UI 9.5 tipo capsula (solo Dueño) */}
        {!isSeller && (
        <div className="md:hidden fixed bottom-3 left-3 right-3 max-[340px]:left-2 max-[340px]:right-2 z-50 flex justify-center pointer-events-none pb-[env(safe-area-inset-bottom)]">
          <nav
            className="pointer-events-auto w-full max-w-md rounded-full backdrop-blur-xl bg-white/85 dark:bg-[#18181B]/85 border border-slate-200/70 dark:border-white/[0.08] shadow-[0_8px_28px_rgba(15,23,42,0.12)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.65)] p-1.5 grid grid-cols-4 gap-1"
            aria-label="Navegación principal"
          >
            {mobileNavItems.map((item) => (
              <NavLink
                key={item.name}
                to={item.path}
                className={({ isActive }) =>
                  `relative min-w-0 h-12 max-[320px]:h-11 rounded-full flex flex-col items-center justify-center gap-0.5 px-1 select-none transition-colors active:scale-95 ${
                    isActive
                      ? 'text-[#1A73E8] dark:text-[#60A5FA] font-semibold'
                      : 'text-slate-500 dark:text-zinc-400 font-medium'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="oneui-nav-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-[#1A73E8]/12 dark:bg-[#1A73E8]/20"
                      />
                    )}
                    <item.icon size={19} strokeWidth={isActive ? 2.4 : 1.9} className="relative z-10 shrink-0 max-[320px]:w-[17px] max-[320px]:h-[17px]" />
                    <span className="relative z-10 text-[11px] max-[320px]:text-[10px] leading-none tracking-tight truncate max-w-full">
                      {item.name}
                    </span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>
        )}

        {/* FocusLock Overlay */}
        <AnimatePresence>
          {isPomodoroRunning && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[998] bg-black/90 pointer-events-auto"
            />
          )}
        </AnimatePresence>

        {/* Botón rápido flotante para contabilizar clientes que ingresan al local */}
        <QuickVisitButton />

        {/* Single-View Bottom Sheet Modal */}
        <AnimatePresence>
          {isTransactionModalOpen && !isPomodoroRunning && (
            <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={closeTransactionModal}
                className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
              />

              <motion.div
                initial={{ y: '100%', opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: '100%', opacity: 0 }}
                transition={SHEET_SPRING}
                role="dialog"
                aria-modal="true"
                aria-label="Registrar movimiento"
                className="relative w-full max-w-md bg-white dark:bg-[#141416] sm:rounded-[28px] rounded-t-[28px] shadow-2xl z-10 max-h-[90dvh] flex flex-col overflow-hidden border border-slate-200/70 dark:border-white/[0.08]"
              >
                {/* Handle */}
                <div className="w-9 h-1 bg-slate-300 dark:bg-zinc-700 rounded-full mx-auto mt-2.5 mb-1 shrink-0 sm:hidden" />

                <button
                  onClick={closeTransactionModal}
                  className="absolute top-3.5 right-3.5 z-20 w-9 h-9 flex items-center justify-center bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white rounded-full active:scale-90 transition"
                  aria-label="Cerrar"
                >
                  <X size={18} />
                </button>
                <TransactionForm
                  key={transactionPreset?.type ?? 'libre'}
                  preset={transactionPreset}
                  onComplete={closeTransactionModal}
                />
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
};
