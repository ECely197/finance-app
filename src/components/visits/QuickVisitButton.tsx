import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, MessageSquare, UserPlus, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { recordStoreVisit, subscribeTodayStoreVisits } from '../../services/visitService';

const QUICK_COMMENT_CHIPS = ['Solo mirando', 'Preguntó precio', 'Sin talla / stock', 'Vuelve luego'];

export const QuickVisitButton = () => {
  const {
    user,
    userRole,
    businessId,
    ownerUid,
    currentProfile,
    userDisplayName,
    isPomodoroRunning,
    isTransactionModalOpen,
  } = useAppStore();

  const effectiveBusinessId = businessId || ownerUid || user?.uid || '';
  const isSeller = userRole === 'seller';

  const [isOpen, setIsOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [todayCount, setTodayCount] = useState(0);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!effectiveBusinessId) return;
    return subscribeTodayStoreVisits(effectiveBusinessId, (visits) => {
      setTodayCount(visits.length);
    });
  }, [effectiveBusinessId]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 120);
    } else {
      setErrorMsg(null);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!user || !effectiveBusinessId || isPomodoroRunning) return null;

  const handleRegisterVisit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (saving) return;

    setSaving(true);
    setErrorMsg(null);

    try {
      await recordStoreVisit({
        businessId: effectiveBusinessId,
        profileId: currentProfile?.id,
        createdByUid: user.uid,
        createdByName: userDisplayName || user.displayName || user.email || 'Usuario',
        comment,
      });

      const nextNum = todayCount + 1;
      setComment('');
      setIsOpen(false);
      setFeedbackMsg(`Cliente #${nextNum} registrado`);
      setTimeout(() => setFeedbackMsg(null), 2400);
    } catch (err: unknown) {
      console.error('[QuickVisitButton] Error registrando visita:', err);
      setErrorMsg('No se pudo guardar el ingreso. Verifica tu conexión o permisos.');
    } finally {
      setSaving(false);
    }
  };

  // Posición flotante: encima de la barra inferior en móvil para Dueño, más abajo para Vendedor
  const bottomOffsetClass = isSeller
    ? 'bottom-5 md:bottom-6'
    : 'bottom-20 md:bottom-6';

  return (
    <>
      {/* Toast de confirmación rápida */}
      <AnimatePresence>
        {feedbackMsg && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            className={`fixed ${bottomOffsetClass} right-4 md:right-6 -translate-y-14 z-50 pointer-events-none`}
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-emerald-600 text-white text-xs font-semibold shadow-lg">
              <CheckCircle2 size={15} />
              <span>{feedbackMsg}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Botón flotante de fácil acceso */}
      {!isTransactionModalOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Registrar cliente que ingresa al local"
          className={`fixed ${bottomOffsetClass} right-4 md:right-6 z-40 h-12 px-4 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white font-semibold text-sm flex items-center gap-2 shadow-[0_8px_24px_rgba(26,115,232,0.38)] active:scale-95 transition`}
        >
          <UserPlus size={18} strokeWidth={2.4} />
          <span>+ Cliente</span>
          <span className="min-w-[22px] h-5 px-1.5 rounded-full bg-white/20 text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
            {todayCount}
          </span>
        </button>
      )}

      {/* Sheet / Modal compacto con campo de comentario opcional */}
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
            />

            <motion.div
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 36 }}
              role="dialog"
              aria-modal="true"
              aria-label="Contabilizar ingreso de cliente"
              className="relative w-full max-w-md bg-white dark:bg-[#141416] sm:rounded-[28px] rounded-t-[28px] shadow-2xl z-10 p-5 border border-slate-200/70 dark:border-white/[0.08]"
            >
              <div className="w-9 h-1 bg-slate-300 dark:bg-zinc-700 rounded-full mx-auto mb-3 sm:hidden" />

              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-2xl bg-[#1A73E8]/12 text-[#1A73E8] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                    <UserPlus size={20} strokeWidth={2.2} />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                      Ingresó un cliente
                    </h2>
                    <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                      Hoy llevas <b className="text-slate-800 dark:text-zinc-200 tabular-nums">{todayCount}</b> {todayCount === 1 ? 'ingreso' : 'ingresos'} al local
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="w-8 h-8 flex items-center justify-center rounded-full bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white active:scale-90 transition"
                  aria-label="Cerrar"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleRegisterVisit} className="space-y-3">
                <div>
                  <label
                    htmlFor="quick-visit-comment"
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5"
                  >
                    <MessageSquare size={13} />
                    <span>Comentario (opcional)</span>
                  </label>
                  <input
                    ref={inputRef}
                    id="quick-visit-comment"
                    type="text"
                    maxLength={140}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Ej. Buscaba talla 38, solo mirando..."
                    className="w-full h-11 px-3.5 rounded-2xl bg-[#F4F6F9] dark:bg-[#1F1F23] border border-slate-200/80 dark:border-white/[0.08] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#1A73E8]/40"
                  />
                </div>

                {/* Etiquetas rápidas de comentario */}
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_COMMENT_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setComment((prev) => (prev === chip ? '' : chip))}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition ${
                        comment === chip
                          ? 'bg-[#1A73E8]/15 text-[#1A73E8] dark:text-[#60A5FA] border border-[#1A73E8]/30'
                          : 'bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                {errorMsg && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full h-12 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition disabled:opacity-50"
                >
                  <UserPlus size={18} />
                  <span>{saving ? 'Registrando...' : 'Contar ingreso (+1)'}</span>
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
