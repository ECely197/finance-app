import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useInvestmentsData } from '../../hooks/useInvestmentsData';
import { useAppStore } from '../../store/useAppStore';
import { updateTransaction, deleteTransaction } from '../../lib/firestore';
import { EditInvestmentModal } from './EditInvestmentModal';
import {
  Briefcase,
  TrendingUp,
  CheckCircle2,
  ChevronDown,
  Calendar as CalendarIcon,
  Tag,
  Plus,
  ArrowUpRight,
  Pencil,
  Trash2,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import { formatToColombiaDate } from '../../utils/dateUtils';

export const InvestmentsView = () => {
  const { user, currentProfile, openTransactionModal } = useAppStore();
  const { investments, linkedIncomes, categories, loading } = useInvestmentsData();

  const [activeTab, setActiveTab] = useState<'activas' | 'completadas'>('activas');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingInvestment, setEditingInvestment] = useState<any | null>(null);
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2800);
  };

  const formatCurrency = (val: number) => `$${Math.abs(val || 0).toLocaleString('es-CO', { minimumFractionDigits: 0 })}`;
  const formatDate = (dateObj: any) => {
    if (!dateObj) return '';
    const d = dateObj.toDate ? dateObj.toDate() : new Date(dateObj.seconds ? dateObj.seconds * 1000 : dateObj);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'America/Bogota' });
  };

  const processedInvs = useMemo(() => {
    return investments
      .map((inv) => {
        const invDateStr = formatToColombiaDate(inv.date);
        // Solo contar ventas con fecha >= fecha de la inversion
        const myIncomes = linkedIncomes.filter((inc) => {
          if (inc.inversionIdRelacionada !== inv.id) return false;
          const incDateStr = formatToColombiaDate(inc.date);
          return incDateStr >= invDateStr;
        });
        const recovered = myIncomes.reduce((sum, inc) => sum + (Number(inc.amount) || 0), 0);
        const investedAmount = Number(inv.amount) || 1;
        const percentage = (recovered / investedAmount) * 100;
        const hasAiAutoAssigned = Boolean(inv.hasAiAutoAssigned) || myIncomes.some((inc) => Boolean(inc.aiAutoAssigned));
        const isManualCompleted = Boolean(inv.manualCompleted || inv.completed);
        const isCapitalRecovered = percentage >= 100;

        return {
          ...inv,
          recovered,
          percentage,
          isCapitalRecovered,
          isManualCompleted,
          hasAiAutoAssigned,
          incomesList: myIncomes,
        };
      })
      .sort((a, b) => {
        const dA = a.date?.toDate ? a.date.toDate() : new Date(a.date?.seconds ? a.date.seconds * 1000 : a.date || 0);
        const dB = b.date?.toDate ? b.date.toDate() : new Date(b.date?.seconds ? b.date.seconds * 1000 : b.date || 0);
        return dB.getTime() - dA.getTime();
      });
  }, [investments, linkedIncomes]);

  const activas = processedInvs.filter((i) => !i.isManualCompleted);
  const completadas = processedInvs.filter((i) => i.isManualCompleted);
  const displayList = activeTab === 'activas' ? activas : completadas;

  const handleToggleComplete = async (inv: any, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user || !currentProfile) return;
    const nextState = !inv.isManualCompleted;
    try {
      await updateTransaction(user.uid, currentProfile.id, inv.id, {
        manualCompleted: nextState,
        completed: nextState,
      });
      showToast(nextState ? 'Inversión archivada en Completadas' : 'Inversión reabierta en Activas');
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (inv: any, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user || !currentProfile) return;
    if (!window.confirm(`¿Eliminar la inversión "${inv.description || 'Capital base'}" permanentemente?`)) return;
    try {
      await deleteTransaction(user.uid, currentProfile.id, inv.id);
      showToast('Inversión eliminada');
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-4 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            {currentProfile?.name || 'SofiLu'}
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            Retorno de inversión (ROI)
          </h1>
          <p className="text-sm font-medium text-slate-500 dark:text-zinc-400 mt-0.5">
            Gestiona tus inversiones y monitorea la recuperación automática con IA.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openTransactionModal({ type: 'inversion' })}
          className="h-11 px-4 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white font-semibold text-sm flex items-center gap-1.5 shadow-xs active:scale-95 transition shrink-0"
        >
          <Plus size={17} strokeWidth={2.5} />
          <span>Registrar capital</span>
        </button>
      </div>

      {/* Tabs Activas / Completadas */}
      <div className="grid grid-cols-2 p-1 bg-[#EEF2F6] dark:bg-[#1F1F23] rounded-full max-w-sm">
        <button
          type="button"
          onClick={() => {
            setActiveTab('activas');
            setExpandedId(null);
          }}
          className={`h-9 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
            activeTab === 'activas'
              ? 'bg-white dark:bg-[#2C2C30] text-[#1A73E8] dark:text-[#60A5FA] shadow-xs'
              : 'text-slate-500 dark:text-zinc-400'
          }`}
        >
          <TrendingUp size={15} />
          <span>Activas ({activas.length})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('completadas');
            setExpandedId(null);
          }}
          className={`h-9 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
            activeTab === 'completadas'
              ? 'bg-white dark:bg-[#2C2C30] text-emerald-600 dark:text-emerald-400 shadow-xs'
              : 'text-slate-500 dark:text-zinc-400'
          }`}
        >
          <CheckCircle2 size={15} />
          <span>Completadas ({completadas.length})</span>
        </button>
      </div>

      {/* Lista */}
      {loading ? (
        <div className="flex justify-center items-center h-52">
          <div className="w-8 h-8 border-[3px] border-slate-200 dark:border-zinc-800 border-t-[#1A73E8] rounded-full animate-spin" />
        </div>
      ) : displayList.length === 0 ? (
        <section className="app-card p-8 sm:p-10 text-center flex flex-col items-center">
          <div className="w-14 h-14 bg-[#1A73E8]/10 text-[#1A73E8] dark:text-[#60A5FA] rounded-2xl flex items-center justify-center mb-4">
            <Briefcase size={26} />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-1.5">
            No hay inversiones {activeTab === 'activas' ? 'activas' : 'completadas'}
          </h2>
          <p className="text-sm font-medium text-slate-500 dark:text-zinc-400 max-w-sm mx-auto leading-relaxed">
            {activeTab === 'activas'
              ? 'Registra una inversión y la IA vinculará automáticamente las ventas que correspondan.'
              : 'Las inversiones que marques como completadas aparecerán aquí archivadas.'}
          </p>
        </section>
      ) : (
        <div className="space-y-3.5">
          <AnimatePresence mode="popLayout">
            {displayList.map((inv) => (
              <motion.article
                key={inv.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97 }}
                className="app-card p-5"
              >
                <div
                  className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 cursor-pointer"
                  onClick={() => setExpandedId(expandedId === inv.id ? null : inv.id)}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 mt-0.5 ${
                        inv.isCapitalRecovered || inv.isManualCompleted
                          ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                          : 'bg-[#1A73E8]/10 text-[#1A73E8] dark:text-[#60A5FA]'
                      }`}
                    >
                      {inv.isCapitalRecovered || inv.isManualCompleted ? (
                        <CheckCircle2 size={20} strokeWidth={2.3} />
                      ) : (
                        <TrendingUp size={20} strokeWidth={2.3} />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1">
                          <Tag size={11} />
                          {categories[inv.categoryId] || 'Capital libre'}
                        </span>
                        {inv.isCapitalRecovered && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
                            Capital recuperado
                          </span>
                        )}
                        {inv.hasAiAutoAssigned && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#1A73E8]/10 text-[#1A73E8] dark:text-[#60A5FA] inline-flex items-center gap-1">
                            <Sparkles size={10} />
                            IA: Auto-asignado
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                        {inv.description || 'Inversión inicial'}
                      </h3>
                      <p className="text-xs font-medium text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1 mt-0.5">
                        <CalendarIcon size={12} />
                        Inicio: {formatDate(inv.date)}
                      </p>
                    </div>
                  </div>

                  {/* Porcentaje + acciones CRUD */}
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-left sm:text-right">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {inv.isCapitalRecovered ? 'Retorno total' : 'Recuperación'}
                      </span>
                      <span
                        className={`text-xl font-bold tabular-nums ${
                          inv.isCapitalRecovered
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[#1A73E8] dark:text-[#60A5FA]'
                        }`}
                      >
                        {Math.min(inv.percentage, 9999).toFixed(0)}%
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingInvestment(inv);
                        }}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-[#1A73E8] hover:bg-[#1A73E8]/10 active:scale-90 transition"
                        title="Editar inversión"
                        aria-label="Editar inversión"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleToggleComplete(inv, e)}
                        className={`w-8 h-8 rounded-full flex items-center justify-center active:scale-90 transition ${
                          inv.isManualCompleted
                            ? 'text-slate-400 hover:text-[#1A73E8] hover:bg-[#1A73E8]/10'
                            : 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/12'
                        }`}
                        title={inv.isManualCompleted ? 'Mover a activas' : 'Completar manualmente'}
                        aria-label={inv.isManualCompleted ? 'Mover a activas' : 'Completar manualmente'}
                      >
                        {inv.isManualCompleted ? <RotateCcw size={15} /> : <CheckCircle2 size={16} />}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDelete(inv, e)}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 active:scale-90 transition"
                        title="Eliminar inversión"
                        aria-label="Eliminar inversión"
                      >
                        <Trash2 size={15} />
                      </button>
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-slate-400 transition-transform ${
                          expandedId === inv.id ? 'rotate-180 bg-[#EEF2F6] dark:bg-[#1F1F23]' : ''
                        }`}
                      >
                        <ChevronDown size={16} />
                      </span>
                    </div>
                  </div>
                </div>

                {/* Barra de progreso + cifras */}
                <div className="mt-4">
                  <div className="flex justify-between text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1.5 tabular-nums">
                    <span>
                      Invertido: <b className="text-slate-900 dark:text-white">{formatCurrency(inv.amount)}</b>
                    </span>
                    <span>
                      Retornado:{' '}
                      <b className={inv.isCapitalRecovered ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#1A73E8] dark:text-[#60A5FA]'}>
                        {formatCurrency(inv.recovered)}
                      </b>
                    </span>
                  </div>
                  <div className="w-full bg-[#EEF2F6] dark:bg-[#1F1F23] rounded-full h-2 overflow-hidden">
                    <motion.div
                      className={`h-full rounded-full ${inv.isCapitalRecovered ? 'bg-emerald-500' : 'bg-[#1A73E8]'}`}
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(inv.percentage, 100)}%` }}
                      transition={{ duration: 0.7, ease: 'easeOut' }}
                    />
                  </div>
                </div>

                {/* Ventas vinculadas expandibles */}
                <AnimatePresence>
                  {expandedId === inv.id && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden mt-4 pt-4 border-t border-slate-100 dark:border-white/[0.06]"
                    >
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-2.5 flex items-center gap-1.5">
                        <ArrowUpRight size={14} />
                        Ventas vinculadas ({inv.incomesList.length})
                      </h4>

                      {inv.incomesList.length === 0 ? (
                        <p className="text-xs font-medium text-slate-500 dark:text-zinc-400 bg-[#EEF2F6]/60 dark:bg-[#1F1F23] rounded-2xl p-3.5 text-center">
                          Aún no hay ventas vinculadas a esta inversión.
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1 custom-scrollbar">
                          {inv.incomesList.map((inc: any) => (
                            <div
                              key={inc.id}
                              className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#EEF2F6]/60 dark:bg-[#1F1F23]"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                    {inc.description || inc.category || 'Venta vinculada'}
                                  </span>
                                  {inc.aiAutoAssigned && (
                                    <span className="text-[10px] font-semibold text-[#1A73E8] dark:text-[#60A5FA] shrink-0">
                                      ✨ IA
                                    </span>
                                  )}
                                </div>
                                <span className="text-xs text-slate-500 dark:text-zinc-400">{formatDate(inc.date)}</span>
                              </div>
                              <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                                +{formatCurrency(inc.amount)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.article>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Modal Editar Inversión */}
      <EditInvestmentModal
        investment={editingInvestment}
        isOpen={Boolean(editingInvestment)}
        onClose={() => setEditingInvestment(null)}
        onSaved={() => showToast('Inversión actualizada')}
      />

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
