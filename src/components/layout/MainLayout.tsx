import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Home, Plus, TrendingUp, Settings, LogOut,
  ScrollText, Target, CheckSquare, Moon, Sun, CalendarClock, X
} from 'lucide-react';
import { ProfileSelector } from './ProfileSelector';
import { TransactionForm } from '../transactions/TransactionForm';
import { GlobalTaskTicker } from './GlobalTaskTicker';
import { GlobalCommandPalette } from './GlobalCommandPalette';

import { DailyClosingModal } from '../dashboard/DailyClosingModal';
import { auth } from '../../lib/firebase';
import { signOut } from 'firebase/auth';
import { useAppStore } from '../../store/useAppStore';

const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32
};

export const MainLayout = () => {
  const location = useLocation();
  const [showClosingModal, setShowClosingModal] = useState(false);

  const {
    isPomodoroRunning,
    isDarkMode,
    toggleDarkMode,
    isTransactionModalOpen,
    transactionPreset,
    openTransactionModal,
    closeTransactionModal,
  } = useAppStore();

  // Menu lateral (computador): todas las secciones, con nombres cotidianos
  const navItems = [
    { name: 'Inicio', path: '/dashboard', icon: Home },
    { name: 'Movimientos', path: '/transactions', icon: ScrollText },
    { name: 'Metas y deudas', path: '/obligations', icon: Target },
    { name: 'Inversiones', path: '/investments', icon: TrendingUp },
    { name: 'Pagos fijos', path: '/recurring', icon: CalendarClock },
    { name: 'Proyectos', path: '/projects', icon: CheckSquare },
    { name: 'Ajustes', path: '/settings', icon: Settings },
  ];

  // Barra inferior (celular): solo 4 pestañas claras. "short" se usa en ventanas muy angostas.
  const mobileNavItems = [
    { name: 'Inicio', short: 'Inicio', path: '/dashboard', icon: Home },
    { name: 'Movimientos', short: 'Historial', path: '/transactions', icon: ScrollText },
    { name: 'Metas / Deudas', short: 'Metas', path: '/obligations', icon: Target },
    { name: 'Ajustes', short: 'Ajustes', path: '/settings', icon: Settings },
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
      <GlobalCommandPalette />
      <GlobalTaskTicker />
      <DailyClosingModal isOpen={showClosingModal} onClose={() => setShowClosingModal(false)} />

      <div className="min-h-screen bg-[#F6F7F9] dark:bg-[#0B0B0D] text-[#111827] dark:text-[#F3F4F6] flex flex-col md:flex-row overflow-x-hidden selection:bg-[#2563EB]/20 selection:text-[#1D4ED8]">

        {/* Menu lateral (solo computador) */}
        <aside className="hidden md:flex flex-col w-72 bg-white dark:bg-[#111113] p-6 fixed h-full z-10 border-r border-slate-200/70 dark:border-white/[0.08]">
          <div className="mb-8 flex items-center justify-between px-1">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-[18px] bg-[#2563EB] text-white flex items-center justify-center font-black text-xl">
                S
              </div>
              <span className="text-xl font-extrabold tracking-tight text-[#111827] dark:text-white">SofiLu</span>
            </div>
            <button
              onClick={toggleDarkMode}
              className="w-12 h-12 flex items-center justify-center rounded-full bg-slate-100 dark:bg-zinc-800 text-[#4B5563] dark:text-zinc-300 hover:text-[#2563EB] active:scale-95 transition"
              title={isDarkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              aria-label={isDarkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            >
              {isDarkMode ? <Sun size={22} className="text-amber-400" /> : <Moon size={22} />}
            </button>
          </div>

          <button
            onClick={() => openTransactionModal()}
            className="w-full mb-8 bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center gap-3 min-h-[56px] rounded-[20px] font-bold text-lg active:scale-[0.97] transition"
          >
            <Plus size={24} strokeWidth={3} />
            <span>Nuevo registro</span>
          </button>

          <nav className="flex-1 space-y-1.5 overflow-y-auto custom-scrollbar">
            {navItems.map((item) => (
              <NavLink
                key={item.name}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center gap-3.5 px-4 min-h-[52px] rounded-[18px] font-semibold text-base transition-colors ${
                    isActive
                      ? 'bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                      : 'text-[#4B5563] dark:text-zinc-400 hover:text-[#111827] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <item.icon size={22} strokeWidth={isActive ? 2.5 : 2} />
                    <span>{item.name}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="mt-auto pt-4 border-t border-slate-200/70 dark:border-white/[0.08] space-y-1">
            <button
              onClick={() => setShowClosingModal(true)}
              className="flex items-center gap-3.5 px-4 min-h-[52px] text-[#4B5563] dark:text-zinc-400 hover:text-[#2563EB] hover:bg-slate-100 dark:hover:bg-zinc-900 rounded-[18px] transition-colors w-full font-semibold text-base"
            >
              <Moon size={22} />
              <span>Cierre del día</span>
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center gap-3.5 px-4 min-h-[52px] text-[#4B5563] dark:text-zinc-400 hover:text-[#DC2626] hover:bg-red-50 dark:hover:bg-zinc-900 rounded-[18px] transition-colors w-full font-semibold text-base"
            >
              <LogOut size={22} />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </aside>

        {/* Contenido principal */}
        <main className="flex-1 md:ml-72 pb-28 md:pb-0 w-full min-h-screen flex flex-col min-w-0">
          <header className="sticky top-0 z-40 bg-[#F6F7F9] dark:bg-[#0B0B0D] px-4 md:px-10 py-3 flex items-center gap-2 border-b border-slate-200/70 dark:border-white/[0.08]">
            <div className="md:hidden flex items-center gap-2.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center font-black text-lg shrink-0">S</div>
              <span className="font-extrabold tracking-tight text-[#111827] dark:text-white text-lg truncate max-[340px]:hidden">SofiLu</span>
            </div>

            <div className="ml-auto flex items-center gap-2 shrink-0">
              <button
                onClick={toggleDarkMode}
                className="md:hidden w-12 h-12 flex items-center justify-center text-[#4B5563] dark:text-zinc-300 bg-white dark:bg-[#161618] border border-slate-200/70 dark:border-white/[0.08] rounded-full active:scale-95 transition"
                title={isDarkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                aria-label={isDarkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              >
                {isDarkMode ? <Sun size={22} className="text-amber-400" /> : <Moon size={22} />}
              </button>
              <button
                onClick={() => setShowClosingModal(true)}
                className="md:hidden w-12 h-12 flex items-center justify-center text-[#2563EB] bg-white dark:bg-[#161618] border border-slate-200/70 dark:border-white/[0.08] rounded-full active:scale-95 transition max-[340px]:hidden"
                title="Cierre del día"
                aria-label="Cierre del día"
              >
                <CalendarClock size={22} />
              </button>
              <ProfileSelector />
            </div>
          </header>

          <div className="flex-1 p-4 sm:p-6 md:p-10 max-w-6xl mx-auto w-full">
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </div>
        </main>

        {/* Barra inferior: 4 pestañas, icono + palabra siempre visibles */}
        <nav
          className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white dark:bg-[#111113] border-t border-slate-200 dark:border-white/[0.08] grid grid-cols-4 px-1 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
          aria-label="Navegación principal"
        >
          {mobileNavItems.map((item) => (
            <NavLink
              key={item.name}
              to={item.path}
              className={({ isActive }) =>
                `min-w-0 min-h-[60px] flex flex-col items-center justify-center gap-1 rounded-2xl px-1 text-center select-none active:scale-95 transition ${
                  isActive
                    ? 'text-[#2563EB] dark:text-[#60A5FA] bg-[#2563EB]/10 font-bold'
                    : 'text-[#4B5563] dark:text-zinc-400 font-semibold'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon size={26} strokeWidth={isActive ? 2.6 : 2.1} className="shrink-0" />
                  <span className="text-[13px] max-[340px]:text-[12px] leading-tight w-full">
                    <span className="max-[300px]:hidden">{item.name}</span>
                    <span className="hidden max-[300px]:inline">{item.short}</span>
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Pantalla de concentracion (temporizador) */}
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

        {/* Asistente de registro (hoja inferior en celular, ventana en computador) */}
        <AnimatePresence>
          {isTransactionModalOpen && !isPomodoroRunning && (
            <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={closeTransactionModal}
                className="absolute inset-0 bg-black/50"
              />

              <motion.div
                initial={{ y: '100%', opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: '100%', opacity: 0 }}
                transition={SHEET_SPRING}
                role="dialog"
                aria-modal="true"
                aria-label="Nuevo registro"
                className="relative w-full max-w-xl bg-white dark:bg-[#161618] sm:rounded-[32px] rounded-t-[32px] shadow-2xl z-10 h-[94dvh] sm:h-auto sm:max-h-[90vh] sm:min-h-[560px] flex flex-col overflow-hidden border border-slate-200/70 dark:border-white/[0.08]"
              >
                <button
                  onClick={closeTransactionModal}
                  className="absolute top-3 right-3 z-20 w-12 h-12 flex items-center justify-center bg-slate-100 dark:bg-zinc-800 text-[#4B5563] dark:text-zinc-300 rounded-full active:scale-90 transition"
                  aria-label="Cerrar"
                >
                  <X size={22} />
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
