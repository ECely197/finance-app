import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, TrendingUp } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { updateTransaction } from '../../lib/firestore';
import { formatToColombiaDate, createColombiaDateTime } from '../../utils/dateUtils';

const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 36,
};

interface EditInvestmentModalProps {
  investment: any | null;
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export const EditInvestmentModal = ({ investment, isOpen, onClose, onSaved }: EditInvestmentModalProps) => {
  const { user, currentProfile } = useAppStore();

  const [nombre, setNombre] = useState('');
  const [capital, setCapital] = useState('');
  const [fechaInicio, setFechaInicio] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (investment && isOpen) {
      setNombre(investment.description || '');
      setCapital(String(investment.amount ?? ''));
      setFechaInicio(formatToColombiaDate(investment.date));
    }
  }, [investment, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !currentProfile || !investment || !capital || !fechaInicio) return;

    setSaving(true);
    try {
      await updateTransaction(user.uid, currentProfile.id, investment.id, {
        description: nombre.trim() || 'Capital base',
        amount: parseFloat(capital),
        date: createColombiaDateTime(fechaInicio),
      });
      if (onSaved) onSaved();
      onClose();
    } catch (err) {
      console.error('Error al actualizar inversión:', err);
    } finally {
      setSaving(false);
    }
  };

  const inputCompact =
    'w-full h-11 px-3.5 bg-[#EEF2F6] dark:bg-[#1F1F23] border border-transparent focus:border-[#1A73E8] rounded-xl text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none transition-colors';

  return (
    <AnimatePresence>
      {isOpen && investment && (
        <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !saving && onClose()}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={SHEET_SPRING}
            role="dialog"
            aria-modal="true"
            aria-label="Editar inversión"
            className="bg-white dark:bg-[#141416] w-full max-w-md rounded-t-[28px] sm:rounded-[28px] shadow-2xl relative overflow-hidden z-10 border border-slate-200/70 dark:border-white/[0.08] p-5"
          >
            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 bg-[#1A73E8]/10 text-[#1A73E8] dark:text-[#60A5FA] rounded-xl flex items-center justify-center">
                  <TrendingUp size={18} strokeWidth={2.3} />
                </span>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Editar inversión</h3>
              </div>
              <button
                type="button"
                onClick={() => !saving && onClose()}
                className="w-9 h-9 flex items-center justify-center bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-500 dark:text-zinc-300 rounded-full active:scale-90 transition"
                aria-label="Cerrar"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="inv-nombre" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                  Nombre de la inversión
                </label>
                <input
                  id="inv-nombre"
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Termos y estuches, Capital base..."
                  className={inputCompact}
                />
              </div>

              <div>
                <label htmlFor="inv-capital" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                  Capital invertido ($)
                </label>
                <input
                  id="inv-capital"
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={capital}
                  onChange={(e) => setCapital(e.target.value)}
                  className={`${inputCompact} font-bold tabular-nums`}
                />
              </div>

              <div>
                <label htmlFor="inv-fecha" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                  Fecha de inicio
                </label>
                <input
                  id="inv-fecha"
                  type="date"
                  required
                  value={fechaInicio}
                  onChange={(e) => setFechaInicio(e.target.value)}
                  className={inputCompact}
                />
              </div>

              <div className="pt-2 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="h-11 rounded-full bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-700 dark:text-zinc-300 font-semibold text-sm active:scale-95 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || !capital || !fechaInicio}
                  className="h-11 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white font-semibold text-sm active:scale-95 transition disabled:opacity-50"
                >
                  {saving ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
