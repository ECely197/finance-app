import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useObligationsData } from '../../hooks/useObligationsData';
import { useAppStore } from '../../store/useAppStore';
import {
  Target,
  Plus,
  CheckCircle2,
  Trash2,
  Pencil,
  Calendar as CalendarIcon,
  Clock,
  X,
  Flag,
  RotateCcw,
} from 'lucide-react';
import { createObligation, deleteObligation, updateObligation } from '../../lib/firestore';
import { formatToColombiaDate } from '../../utils/dateUtils';

const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 36,
};

export const ObligationsView = () => {
  const { user, currentProfile } = useAppStore();
  const { processedObligations, loading } = useObligationsData();

  const [showModal, setShowModal] = useState(false);
  const [editingOb, setEditingOb] = useState<any | null>(null);
  const [titulo, setTitulo] = useState('');
  const [monto, setMonto] = useState('');
  const [fechaLimite, setFechaLimite] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const openCreateModal = () => {
    setEditingOb(null);
    setTitulo('');
    setMonto('');
    setFechaLimite('');
    setShowModal(true);
  };

  const openEditModal = (ob: any) => {
    setEditingOb(ob);
    setTitulo(ob.titulo || '');
    setMonto(String(ob.montoObjetivo || ''));
    setFechaLimite(formatToColombiaDate(ob.fechaLimite || ob.fLimit));
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !currentProfile || !titulo.trim() || !monto || !fechaLimite) return;
    setIsSubmitting(true);
    try {
      if (editingOb) {
        await updateObligation(user.uid, currentProfile.id, editingOb.id, {
          titulo: titulo.trim(),
          montoObjetivo: parseFloat(monto),
          fechaLimite: new Date(`${fechaLimite}T23:59:59-05:00`),
        });
        showToast('Meta actualizada');
      } else {
        await createObligation(user.uid, currentProfile.id, {
          titulo: titulo.trim(),
          montoObjetivo: parseFloat(monto),
          fechaLimite: new Date(`${fechaLimite}T23:59:59-05:00`),
          fechaInicio: new Date(),
          cumplida: false,
          createdAt: new Date(),
        });
        showToast('Meta guardada');
      }
      setTitulo('');
      setMonto('');
      setFechaLimite('');
      setEditingOb(null);
      setShowModal(false);
    } catch (err) {
      console.error(err);
      showToast('Error al guardar la meta');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleCumplida = async (ob: any) => {
    if (!user || !currentProfile) return;
    try {
      await updateObligation(user.uid, currentProfile.id, ob.id, { cumplida: !ob.cumplida });
      showToast(!ob.cumplida ? 'Meta marcada como cumplida' : 'Meta reabierta');
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!user || !currentProfile) return;
    if (!window.confirm('¿Eliminar esta meta permanentemente?')) return;
    try {
      await deleteObligation(user.uid, currentProfile.id, id);
      showToast('Meta eliminada');
    } catch (err) {
      console.error(err);
    }
  };

  const formatCurrency = (val: number) => `$${Math.abs(val || 0).toLocaleString('es-CO', { minimumFractionDigits: 0 })}`;
  const formatDate = (dateObj: Date) =>
    dateObj.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' });

  const inputCompact =
    'w-full h-11 px-3.5 bg-[#EEF2F6] dark:bg-[#1F1F23] border border-transparent focus:border-[#1A73E8] rounded-xl text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none transition-colors';

  return (
    <div className="w-full max-w-5xl mx-auto space-y-4 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            {currentProfile?.name || 'SofiLu'}
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            Responsabilidades y metas
          </h1>
          <p className="text-sm font-medium text-slate-500 dark:text-zinc-400 mt-0.5">
            Mide cuánto te falta vender para cubrir cada compromiso a tiempo.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="h-11 px-4 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white font-semibold text-sm flex items-center gap-1.5 shadow-xs active:scale-95 transition shrink-0"
        >
          <Plus size={17} strokeWidth={2.5} />
          <span>Añadir meta</span>
        </button>
      </div>

      {/* Contenido */}
      {loading ? (
        <div className="flex justify-center items-center h-52">
          <div className="w-8 h-8 border-[3px] border-slate-200 dark:border-zinc-800 border-t-[#1A73E8] rounded-full animate-spin" />
        </div>
      ) : processedObligations.length === 0 ? (
        <section className="bg-white dark:bg-[#141416] border border-slate-200/70 dark:border-white/[0.06] rounded-[26px] shadow-[0_2px_12px_rgba(0,0,0,0.03)] dark:shadow-none p-8 sm:p-10 text-center flex flex-col items-center">
          <div className="w-14 h-14 bg-[#1A73E8]/10 text-[#1A73E8] dark:text-[#60A5FA] rounded-2xl flex items-center justify-center mb-4">
            <Target size={28} strokeWidth={2} />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-1.5">
            No tienes metas o responsabilidades activas
          </h2>
          <p className="text-sm font-medium text-slate-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed mb-6">
            Registra un arriendo, una cuota o una meta de ventas y la app medirá automáticamente tu avance antes de la fecha límite.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="h-11 px-5 rounded-full bg-[#1A73E8]/10 hover:bg-[#1A73E8]/15 text-[#1A73E8] dark:text-[#60A5FA] font-semibold text-sm flex items-center gap-1.5 active:scale-95 transition"
          >
            <Plus size={17} strokeWidth={2.5} />
            <span>Crear primera meta</span>
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {processedObligations.map((ob) => {
            const isUrgent = ob.daysRemaining <= 5 && !ob.cumplida;
            const isCompleted = Boolean(ob.cumplida);

            return (
              <motion.article
                key={ob.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`bg-white dark:bg-[#141416] border rounded-[26px] p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)] dark:shadow-none flex flex-col transition-opacity ${
                  isCompleted
                    ? 'border-emerald-500/25 opacity-80 hover:opacity-100'
                    : isUrgent
                    ? 'border-amber-500/35'
                    : 'border-slate-200/70 dark:border-white/[0.06]'
                }`}
              >
                {/* Top row: Icono + estado + acciones editar/eliminar */}
                <div className="flex items-start justify-between gap-2 mb-3.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                        isCompleted
                          ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                          : isUrgent
                          ? 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
                          : 'bg-[#1A73E8]/10 text-[#1A73E8] dark:text-[#60A5FA]'
                      }`}
                    >
                      {isCompleted ? <CheckCircle2 size={19} strokeWidth={2.3} /> : <Flag size={18} strokeWidth={2.3} />}
                    </span>
                    <div className="min-w-0">
                      <h3
                        className={`text-[15px] font-bold leading-snug truncate ${
                          isCompleted ? 'text-slate-500 dark:text-zinc-400 line-through' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {ob.titulo}
                      </h3>
                      <p className="text-xs font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                        Objetivo: {formatCurrency(ob.montoObjetivo)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(ob)}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-[#1A73E8] hover:bg-[#1A73E8]/10 active:scale-90 transition"
                      title="Editar meta"
                      aria-label="Editar meta"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(ob.id)}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 active:scale-90 transition"
                      title="Eliminar meta"
                      aria-label="Eliminar meta"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                {/* Progreso */}
                <div className="mb-3.5">
                  <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                    <span className="text-slate-500 dark:text-zinc-400">
                      {isCompleted ? 'Meta cumplida' : 'Avance en ventas'}
                    </span>
                    <span
                      className={`tabular-nums font-bold ${
                        isCompleted || ob.isGoodTrend
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-[#1A73E8] dark:text-[#60A5FA]'
                      }`}
                    >
                      {ob.progress.toFixed(0)}%
                    </span>
                  </div>
                  <div className="w-full bg-[#EEF2F6] dark:bg-[#1F1F23] rounded-full h-2 overflow-hidden">
                    <motion.div
                      className={`h-full rounded-full ${
                        isCompleted || ob.isGoodTrend ? 'bg-emerald-500' : 'bg-[#1A73E8]'
                      }`}
                      initial={{ width: 0 }}
                      animate={{ width: `${ob.progress}%` }}
                      transition={{ duration: 0.7, ease: 'easeOut' }}
                    />
                  </div>
                </div>

                {/* Bloque tonal de cifras */}
                <div className="rounded-2xl bg-[#EEF2F6]/75 dark:bg-[#1F1F23] px-3.5 py-2.5 flex items-center justify-between gap-2 mb-3.5">
                  <div>
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      Falta vender
                    </span>
                    <span
                      className={`text-sm font-bold tabular-nums ${
                        ob.remainingAmount <= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {ob.remainingAmount <= 0 ? '¡Alcanzada!' : formatCurrency(ob.remainingAmount)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      Límite
                    </span>
                    <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300 inline-flex items-center gap-1">
                      <CalendarIcon size={12} />
                      {formatDate(ob.fLimit)}
                    </span>
                  </div>
                </div>

                {/* Pie: tiempo restante + boton marcar avance/cumplida */}
                <div className="mt-auto flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${
                      isCompleted
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                        : isUrgent
                        ? 'bg-amber-500/12 text-amber-700 dark:text-amber-400'
                        : 'bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-600 dark:text-zinc-400'
                    }`}
                  >
                    <Clock size={12} />
                    {isCompleted
                      ? 'Completada'
                      : ob.daysRemaining === 0
                      ? 'Vence hoy'
                      : `${ob.daysRemaining} día${ob.daysRemaining === 1 ? '' : 's'}`}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleToggleCumplida(ob)}
                    className={`h-9 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition ${
                      isCompleted
                        ? 'bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                        : 'bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {isCompleted ? (
                      <>
                        <RotateCcw size={13} />
                        <span>Reabrir</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={14} strokeWidth={2.4} />
                        <span>Marcar cumplida</span>
                      </>
                    )}
                  </button>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Modal Crear / Editar Meta */}
      <AnimatePresence>
        {showModal && (
          <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isSubmitting && setShowModal(false)}
              className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={SHEET_SPRING}
              role="dialog"
              aria-modal="true"
              aria-label={editingOb ? 'Editar meta' : 'Nueva meta'}
              className="bg-white dark:bg-[#141416] w-full max-w-md rounded-t-[28px] sm:rounded-[28px] shadow-2xl relative overflow-hidden z-10 border border-slate-200/70 dark:border-white/[0.08] p-5"
            >
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 bg-[#1A73E8]/10 text-[#1A73E8] dark:text-[#60A5FA] rounded-xl flex items-center justify-center">
                    <Target size={18} strokeWidth={2.3} />
                  </span>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {editingOb ? 'Editar meta' : 'Nueva responsabilidad'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => !isSubmitting && setShowModal(false)}
                  className="w-9 h-9 flex items-center justify-center bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-500 dark:text-zinc-300 rounded-full active:scale-90 transition"
                  aria-label="Cerrar"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSave} className="space-y-3.5">
                <div>
                  <label htmlFor="ob-titulo" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                    Título o meta
                  </label>
                  <input
                    id="ob-titulo"
                    type="text"
                    required
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    placeholder="Ej. Arriendo local, cuota banco..."
                    className={inputCompact}
                  />
                </div>
                <div>
                  <label htmlFor="ob-monto" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                    Monto objetivo ($)
                  </label>
                  <input
                    id="ob-monto"
                    type="number"
                    required
                    min="1"
                    step="1"
                    value={monto}
                    onChange={(e) => setMonto(e.target.value)}
                    placeholder="1500000"
                    className={`${inputCompact} font-bold tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="ob-fecha" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                    Fecha límite
                  </label>
                  <input
                    id="ob-fecha"
                    type="date"
                    required
                    value={fechaLimite}
                    onChange={(e) => setFechaLimite(e.target.value)}
                    className={inputCompact}
                  />
                </div>

                <div className="pt-2 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    disabled={isSubmitting}
                    className="h-11 rounded-full bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-700 dark:text-zinc-300 font-semibold text-sm active:scale-95 transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting || !titulo.trim() || !monto || !fechaLimite}
                    className="h-11 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white font-semibold text-sm active:scale-95 transition disabled:opacity-50"
                  >
                    {isSubmitting ? 'Guardando...' : editingOb ? 'Guardar cambios' : 'Guardar meta'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            role="status"
            className="fixed bottom-20 left-1/2 -translate-x-1/2 bg-slate-900 dark:bg-zinc-800 text-white font-semibold text-xs px-4 py-2.5 rounded-full shadow-lg z-[150] whitespace-nowrap"
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
