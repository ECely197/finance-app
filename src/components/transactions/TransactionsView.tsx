import { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppStore } from '../../store/useAppStore';
import { collection, query, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { getCategories, deleteTransaction, updateTransaction, toggleTransactionDisbursement } from '../../lib/firestore';
import {
  Search,
  Trash2,
  Pencil,
  Tag,
  ArrowUpRight,
  ArrowDownRight,
  TrendingUp,
  X,
  Check,
  ChevronDown,
  Clock,
  CreditCard,
  Package,
} from 'lucide-react';
import { MiniCalendar } from '../ui/MiniCalendar';
import { useSeparadosData, type Separado } from '../../hooks/useSeparadosData';
import { EditApartadoModal } from './EditApartadoModal';
import {
  formatToColombiaDate,
  createColombiaDateTime,
  getColombiaRangeBounds,
  formatHumanDateTime,
} from '../../utils/dateUtils';

const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 36,
};

const RANGE_OPTIONS = [
  { value: 'today', label: 'Hoy' },
  { value: 'last_7_days', label: 'Últimos 7 días' },
  { value: 'this_month', label: 'Este mes' },
  { value: 'last_month', label: 'Mes pasado' },
  { value: 'all', label: 'Todo' },
  { value: 'custom', label: 'Fechas' },
];

const TYPE_FILTERS = [
  { id: 'Todos', label: 'Todos' },
  { id: 'Ingresos', label: 'Ventas' },
  { id: 'Gastos Fijos', label: 'Fijos' },
  { id: 'Gastos Variables', label: 'Del día' },
  { id: 'Innecesarios', label: 'Evitables' },
  { id: 'Inversiones', label: 'Inversiones' },
  { id: 'Apartados', label: 'Apartados' },
];

export const TransactionsView = ({ hideHeader = false }: { hideHeader?: boolean }) => {
  const { user, currentProfile, userRole } = useAppStore();
  const isSeller = userRole === 'seller';
  const [transactions, setTransactions] = useState<any[]>([]);
  const [categories, setCategories] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const [activeFilter, setActiveFilter] = useState('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Selector de periodo (precarga rapida de ultimos 7 dias)
  const [timeRange, setTimeRange] = useState('last_7_days');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [activeDateField, setActiveDateField] = useState<'start' | 'end' | null>(null);

  // Filtro de categoria
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [showCatDropdown, setShowCatDropdown] = useState(false);
  const catDropdownRef = useRef<HTMLDivElement>(null);

  const [toastMsg, setToastMsg] = useState('');
  const [editingTx, setEditingTx] = useState<any | null>(null);
  const [editMonto, setEditMonto] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCat, setEditCat] = useState('');
  const [editTipo, setEditTipo] = useState('ingreso');
  const [editDate, setEditDate] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  const { separados } = useSeparadosData();
  const [editingApartado, setEditingApartado] = useState<Separado | null>(null);

  const currentOption = RANGE_OPTIONS.find((o) => o.value === timeRange) ?? RANGE_OPTIONS[1];

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (catDropdownRef.current && !catDropdownRef.current.contains(e.target as Node)) {
        setShowCatDropdown(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleToggleDisbursement = async (tx: any, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user || !currentProfile) return;
    const isCurrentlyPending = tx.status === 'pendiente' || tx.disbursementStatus === 'pendiente';
    const newStatus = isCurrentlyPending ? 'desembolsado' : 'pendiente';
    try {
      await toggleTransactionDisbursement(user.uid, currentProfile.id, tx.id, newStatus);
      setToastMsg(newStatus === 'desembolsado' ? 'Marcado como liquidado' : 'Marcado como pendiente');
      setTimeout(() => setToastMsg(''), 2800);
    } catch (err) {
      console.error(err);
    }
  };

  const handleOpenApartadoEdit = (tx: any, e: React.MouseEvent) => {
    e.stopPropagation();
    let found = separados.find((s) => s.id === tx.separadoId);
    if (!found) {
      found = separados.find((s) => tx.description?.toLowerCase().includes(s.cliente?.toLowerCase()));
    }
    if (!found) {
      found = {
        id: tx.separadoId || tx.id,
        cliente: tx.description?.replace('Abono apartado: ', '').replace('Abono a separado: ', '') || 'Apartado',
        valorTotal: tx.grossAmount || tx.amount,
        totalAbonado: tx.amount,
        estado: 'pendiente',
        createdAt: tx.date?.toDate ? tx.date.toDate() : new Date(),
      } as Separado;
    }
    setEditingApartado(found);
  };

  useEffect(() => {
    if (!user || !currentProfile) return;
    setLoading(true);

    getCategories(user.uid, currentProfile.id).then((cats) => {
      const map: Record<string, string> = {};
      cats.forEach((c: any) => (map[c.id] = c.name));
      setCategories(map);
    });

    const txRef = collection(db, `users/${user.uid}/profiles/${currentProfile.id}/transactions`);
    const q = query(txRef);

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a: any, b: any) => {
          const dA = a.date?.toDate ? a.date.toDate() : new Date(a.date.seconds * 1000);
          const dB = b.date?.toDate ? b.date.toDate() : new Date(b.date.seconds * 1000);
          return dB.getTime() - dA.getTime();
        });
        setTransactions(list);
        setLoading(false);
      },
      (err) => {
        console.error(err);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [user, currentProfile]);

  const filteredList = useMemo(() => {
    let filtered = transactions;

    if (activeFilter !== 'Todos') {
      filtered = filtered.filter((t) => {
        if (activeFilter === 'Ingresos') return t.type === 'ingreso';
        if (activeFilter === 'Gastos') return t.type.startsWith('gasto_');
        if (activeFilter === 'Gastos Fijos') return t.type === 'gasto_fijo';
        if (activeFilter === 'Gastos Variables') return t.type === 'gasto_variable';
        if (activeFilter === 'Innecesarios') return t.type === 'gasto_innecesario';
        if (activeFilter === 'Inversiones') return t.type === 'inversion';
        if (activeFilter === 'Apartados') {
          return (
            t.paymentMethod === 'apartado' ||
            Boolean(t.separadoId) ||
            t.categoryId === 'abono-separado' ||
            (t.description && t.description.toLowerCase().includes('apartado')) ||
            (t.description && t.description.toLowerCase().includes('separado'))
          );
        }
        return true;
      });
    }

    if (selectedCategory !== 'all') {
      filtered = filtered.filter((t) => {
        if (t.categoryId === selectedCategory) return true;
        if (Array.isArray(t.categoryIds) && t.categoryIds.includes(selectedCategory)) return true;
        if (Array.isArray(t.categories) && t.categories.includes(categories[selectedCategory])) return true;
        return false;
      });
    }

    const { start, end } = getColombiaRangeBounds(timeRange, customStart, customEnd);
    if (start || end) {
      filtered = filtered.filter((t) => {
        const txDate = t.date?.toDate ? t.date.toDate() : new Date(t.date.seconds * 1000);
        if (start && txDate < start) return false;
        if (end && txDate > end) return false;
        return true;
      });
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (t) =>
          (t.description && t.description.toLowerCase().includes(q)) ||
          (categories[t.categoryId] && categories[t.categoryId].toLowerCase().includes(q)) ||
          (Array.isArray(t.categories) && t.categories.some((c: string) => c.toLowerCase().includes(q))) ||
          (t.category && t.category.toLowerCase().includes(q))
      );
    }
    return filtered;
  }, [transactions, activeFilter, selectedCategory, timeRange, customStart, customEnd, searchQuery, categories]);

  const { filteredIncome, filteredExpense, filteredBalance, filteredPending } = useMemo(() => {
    let inc = 0;
    let exp = 0;
    let pending = 0;

    filteredList.forEach((t) => {
      const isPending = t.status === 'pendiente' || t.disbursementStatus === 'pendiente';
      if (t.type === 'ingreso') {
        if (isPending) {
          pending += t.netAmount ?? t.amount ?? 0;
        } else {
          inc += t.amount;
        }
      } else {
        exp += t.amount;
      }
    });

    return {
      filteredIncome: inc,
      filteredExpense: exp,
      filteredBalance: inc - exp,
      filteredPending: pending,
    };
  }, [filteredList]);

  const handleOpenEdit = (tx: any, evt: React.MouseEvent) => {
    evt.stopPropagation();
    if (isSeller) return;
    setEditingTx(tx);
    setEditMonto(tx.amount.toString());
    setEditDesc(tx.description || '');
    setEditCat(tx.categoryId || '');
    setEditTipo(tx.type || 'ingreso');
    setEditDate(formatToColombiaDate(tx.date));
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !currentProfile || !editingTx || !editMonto || !editCat || !editTipo || !editDate) return;
    setIsUpdating(true);
    try {
      const selectedDate = createColombiaDateTime(editDate);

      await updateTransaction(user.uid, currentProfile.id, editingTx.id, {
        amount: parseFloat(editMonto),
        description: editDesc.trim(),
        categoryId: editCat,
        category: categories[editCat] || 'General',
        categories: [categories[editCat] || 'General'],
        type: editTipo,
        date: selectedDate,
      });
      setEditingTx(null);
      setToastMsg('Movimiento actualizado');
      setTimeout(() => setToastMsg(''), 3000);
    } catch (err) {
      console.error(err);
      setToastMsg('Error al actualizar');
      setTimeout(() => setToastMsg(''), 3000);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDelete = async (id: string, evt: React.MouseEvent) => {
    evt.stopPropagation();
    if (isSeller || !user || !currentProfile) return;
    if (!window.confirm('¿Eliminar este movimiento permanentemente?')) return;

    setDeletingId(id);
    try {
      await deleteTransaction(user.uid, currentProfile.id, id);
      setToastMsg('Movimiento eliminado');
      setTimeout(() => setToastMsg(''), 2500);
    } catch (e) {
      console.error(e);
    } finally {
      setDeletingId(null);
    }
  };

  const formatCurrency = (val: number) =>
    `${val < 0 ? '-' : ''}$${Math.abs(val).toLocaleString('es-CO', { minimumFractionDigits: 0 })}`;

  const inputCompact =
    'w-full h-11 px-3.5 bg-[#EEF2F6] dark:bg-[#1F1F23] border border-transparent focus:border-[#1A73E8] rounded-xl text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none transition-colors';

  return (
    <div className={`w-full max-w-5xl mx-auto space-y-4 ${hideHeader ? '' : 'pb-8'}`}>
      {/* Header + Periodo */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        {!hideHeader && (
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              {currentProfile?.name || 'SofiLu'}
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              Historial
            </h1>
          </div>
        )}

        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
          {RANGE_OPTIONS.map((opt) => {
            const isActive = timeRange === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTimeRange(opt.value)}
                aria-pressed={isActive}
                className={`h-9 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 active:scale-95 transition ${
                  isActive
                    ? 'bg-[#1A73E8] text-white shadow-xs'
                    : 'bg-white dark:bg-[#141416] text-slate-600 dark:text-zinc-300 border border-slate-200/70 dark:border-white/[0.06] hover:bg-slate-50 dark:hover:bg-[#1F1F23]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Fechas personalizadas */}
      {timeRange === 'custom' && (
        <div className="app-card p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setActiveDateField(activeDateField === 'start' ? null : 'start')}
              className={`h-12 flex flex-col items-start justify-center px-3.5 rounded-2xl border text-left ${
                activeDateField === 'start'
                  ? 'border-[#1A73E8] bg-[#1A73E8]/8'
                  : 'border-slate-200/70 dark:border-white/[0.08] bg-[#EEF2F6]/60 dark:bg-[#1F1F23]'
              }`}
            >
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Desde</span>
              <span className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">{customStart || 'Elegir'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDateField(activeDateField === 'end' ? null : 'end')}
              className={`h-12 flex flex-col items-start justify-center px-3.5 rounded-2xl border text-left ${
                activeDateField === 'end'
                  ? 'border-[#1A73E8] bg-[#1A73E8]/8'
                  : 'border-slate-200/70 dark:border-white/[0.08] bg-[#EEF2F6]/60 dark:bg-[#1F1F23]'
              }`}
            >
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Hasta</span>
              <span className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">{customEnd || 'Elegir'}</span>
            </button>
          </div>
          {activeDateField && (
            <MiniCalendar
              selectedDate={activeDateField === 'start' ? customStart : customEnd}
              onSelect={(date) => {
                if (activeDateField === 'start') setCustomStart(date);
                else setCustomEnd(date);
                setActiveDateField(null);
              }}
              onClose={() => {
                if (activeDateField === 'start') setCustomStart('');
                else setCustomEnd('');
                setActiveDateField(null);
              }}
            />
          )}
        </div>
      )}

      {/* Filtros + Buscador */}
      <section className="app-card p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pb-0.5 md:flex-wrap">
          {TYPE_FILTERS.map((f) => {
            const isActive = activeFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFilter(f.id)}
                aria-pressed={isActive}
                className={`h-8 px-3 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 active:scale-95 transition ${
                  isActive
                    ? 'bg-[#1A73E8]/12 text-[#1A73E8] dark:text-[#60A5FA]'
                    : 'bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar nota o categoría..."
              aria-label="Buscar movimientos"
              className="w-full h-10 pl-10 pr-3.5 bg-[#EEF2F6] dark:bg-[#1F1F23] rounded-full text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1A73E8]/30"
            />
          </div>

          <div className="relative" ref={catDropdownRef}>
            <button
              type="button"
              onClick={() => setShowCatDropdown(!showCatDropdown)}
              className="w-full h-10 flex items-center justify-between bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-700 dark:text-zinc-200 px-3.5 rounded-full font-medium text-sm active:scale-[0.98] transition"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Tag size={14} className="text-slate-400 shrink-0" />
                <span className="truncate">
                  {selectedCategory === 'all' ? 'Todas las categorías' : categories[selectedCategory]}
                </span>
              </span>
              <ChevronDown size={15} className={`text-slate-400 shrink-0 transition-transform ${showCatDropdown ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
              {showCatDropdown && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-[#141416] rounded-2xl shadow-xl border border-slate-200/70 dark:border-white/[0.08] z-[100] p-1.5 max-h-64 overflow-y-auto custom-scrollbar"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setShowCatDropdown(false);
                    }}
                    className={`w-full h-9 flex items-center justify-between px-3 rounded-xl text-left text-sm font-medium ${
                      selectedCategory === 'all'
                        ? 'bg-[#1A73E8]/10 text-[#1A73E8] dark:text-[#60A5FA] font-semibold'
                        : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-[#1F1F23]'
                    }`}
                  >
                    <span>Todas las categorías</span>
                    {selectedCategory === 'all' && <Check size={15} strokeWidth={2.5} />}
                  </button>
                  <div className="h-px bg-slate-100 dark:bg-white/[0.06] my-1" />
                  {Object.entries(categories).map(([id, name]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(id);
                        setShowCatDropdown(false);
                      }}
                      className={`w-full h-9 flex items-center justify-between px-3 rounded-xl text-left text-sm font-medium ${
                        selectedCategory === id
                          ? 'bg-[#1A73E8]/10 text-[#1A73E8] dark:text-[#60A5FA] font-semibold'
                          : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-[#1F1F23]'
                      }`}
                    >
                      <span className="truncate">{name}</span>
                      {selectedCategory === id && <Check size={15} strokeWidth={2.5} />}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* Resumen compacto del periodo */}
      {!loading && filteredList.length > 0 && (
        <section className="app-card px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              {currentOption.label}
            </span>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              {filteredList.length} {filteredList.length === 1 ? 'registro' : 'registros'}
              {filteredPending > 0 && (
                <span className="text-amber-600 dark:text-amber-400 font-semibold tabular-nums">
                  {' '}· Tránsito {formatCurrency(filteredPending)}
                </span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-4 tabular-nums">
            <div className="text-right">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Ingresos</span>
              <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">+{formatCurrency(filteredIncome)}</span>
            </div>
            <div className="text-right">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Gastos</span>
              <span className="text-sm font-bold text-rose-600 dark:text-rose-400">-{formatCurrency(filteredExpense)}</span>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-[#EEF2F6] dark:bg-[#1F1F23] text-right">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Neto</span>
              <span className={`text-sm font-bold ${filteredBalance < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                {formatCurrency(filteredBalance)}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Lista de Movimientos */}
      {loading ? (
        <div className="flex justify-center items-center h-48" role="status" aria-live="polite">
          <div className="w-8 h-8 border-[3px] border-slate-200 dark:border-zinc-800 border-t-[#1A73E8] rounded-full animate-spin" />
        </div>
      ) : filteredList.length === 0 ? (
        <div className="app-card p-8 text-center">
          <p className="text-[15px] font-semibold text-slate-800 dark:text-white mb-1">Sin movimientos en "{currentOption.label}"</p>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Cambia el período a "Todo" para ver registros anteriores.
          </p>
        </div>
      ) : (
        <section className="app-card overflow-hidden">
          <ul className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {filteredList.map((tx) => {
              const isIncome = tx.type === 'ingreso';
              const isInvestment = tx.type === 'inversion';
              const isDeleting = deletingId === tx.id;
              const isPending = tx.status === 'pendiente' || tx.disbursementStatus === 'pendiente';
              const isCreditGateway = ['addi', 'sistecredito', 'tarjeta'].includes(tx.paymentMethod);

              const txColor = isPending
                ? 'text-amber-600 dark:text-amber-400'
                : isIncome
                ? 'text-emerald-600 dark:text-emerald-400'
                : isInvestment
                ? 'text-[#1A73E8] dark:text-[#60A5FA]'
                : 'text-rose-600 dark:text-rose-400';

              const iconBg = isIncome
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : isInvestment
                ? 'bg-[#1A73E8]/10 text-[#1A73E8] dark:text-[#60A5FA]'
                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400';

              const sign = isIncome ? '+' : '-';

              const txCategories: string[] =
                Array.isArray(tx.categories) && tx.categories.length > 0
                  ? tx.categories
                  : tx.category
                  ? tx.category.split(',').map((c: string) => c.trim())
                  : [categories[tx.categoryId] || 'General'];

              const title = tx.description || txCategories.join(', ');
              const subtitleCategories = tx.description ? txCategories.join(' · ') : '';

              const methodLabel =
                tx.paymentMethod === 'addi'
                  ? 'Addi'
                  : tx.paymentMethod === 'sistecredito'
                  ? 'Sistecrédito'
                  : tx.paymentMethod === 'tarjeta'
                  ? 'Tarjeta'
                  : tx.paymentMethod === 'apartado'
                  ? 'Apartado'
                  : '';

              const isApartado =
                tx.paymentMethod === 'apartado' ||
                Boolean(tx.separadoId) ||
                tx.categoryId === 'abono-separado';

              return (
                <li
                  key={tx.id}
                  className={`px-4 py-3.5 transition-colors hover:bg-slate-50/70 dark:hover:bg-white/[0.02] ${
                    isDeleting ? 'opacity-50 pointer-events-none' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 mt-0.5 ${iconBg}`}>
                      {isIncome ? (
                        <ArrowUpRight size={19} strokeWidth={2.3} />
                      ) : isInvestment ? (
                        <TrendingUp size={19} strokeWidth={2.3} />
                      ) : (
                        <ArrowDownRight size={19} strokeWidth={2.3} />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug truncate">
                            {title}
                          </h3>
                          {subtitleCategories && (
                            <p className="text-xs font-medium text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                              {subtitleCategories}
                            </p>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <p className={`text-[15px] font-bold tracking-tight tabular-nums whitespace-nowrap ${txColor}`}>
                            {sign}
                            {formatCurrency(tx.amount)}
                          </p>
                          {isPending && (
                            <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                              En tránsito
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Meta + acciones compactas */}
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-zinc-400">
                          <span className="inline-flex items-center gap-1">
                            <Clock size={12} />
                            {formatHumanDateTime(tx.date)}
                          </span>
                          {methodLabel && (
                            <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-zinc-300">
                              {tx.paymentMethod === 'apartado' ? <Package size={12} /> : <CreditCard size={12} />}
                              {methodLabel}
                            </span>
                          )}
                          {tx.createdByName && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400">
                              {tx.createdByName}
                            </span>
                          )}
                          {tx.grossAmount && tx.commissionAmount > 0 && (
                            <span className="tabular-nums text-[11px]">
                              Bruto {formatCurrency(tx.grossAmount)} (-{tx.commissionRate || 0}%)
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          {isPending && (
                            <button
                              type="button"
                              onClick={(e) => handleToggleDisbursement(tx, e)}
                              className="h-7 px-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] flex items-center gap-1 active:scale-95 transition"
                            >
                              <Check size={12} strokeWidth={2.8} />
                              Recibido
                            </button>
                          )}
                          {!isPending && isCreditGateway && (
                            <button
                              type="button"
                              onClick={(e) => handleToggleDisbursement(tx, e)}
                              className="h-7 px-2.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold text-[11px] flex items-center gap-1 active:scale-95 transition"
                              title="Toca para volver a marcar como pendiente"
                            >
                              <Check size={12} strokeWidth={2.6} />
                              Liquidado
                            </button>
                          )}
                          {isApartado && (
                            <button
                              type="button"
                              onClick={(e) => handleOpenApartadoEdit(tx, e)}
                              className="w-8 h-8 flex items-center justify-center rounded-full text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 active:scale-90 transition"
                              title="Editar apartado"
                              aria-label="Editar apartado"
                            >
                              <Package size={15} />
                            </button>
                          )}
                          {!isSeller && (
                            <>
                              <button
                                type="button"
                                onClick={(e) => handleOpenEdit(tx, e)}
                                className="w-8 h-8 flex items-center justify-center rounded-full text-slate-400 hover:text-[#1A73E8] hover:bg-[#1A73E8]/10 active:scale-90 transition"
                                title="Editar"
                                aria-label="Editar movimiento"
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleDelete(tx.id, e)}
                                className="w-8 h-8 flex items-center justify-center rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 active:scale-90 transition"
                                title="Eliminar"
                                aria-label="Eliminar movimiento"
                              >
                                <Trash2 size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Modal Editar Apartado */}
      <EditApartadoModal
        isOpen={Boolean(editingApartado)}
        separado={editingApartado}
        onClose={() => setEditingApartado(null)}
      />

      {/* Modal Editar Movimiento */}
      <AnimatePresence>
        {editingTx && (
          <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isUpdating && setEditingTx(null)}
              className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
            />

            <motion.div
              initial={{ opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 32 }}
              transition={SHEET_SPRING}
              role="dialog"
              aria-modal="true"
              aria-label="Editar movimiento"
              className="bg-white dark:bg-[#141416] w-full max-w-md rounded-t-[28px] sm:rounded-[28px] shadow-2xl relative overflow-y-auto max-h-[88vh] z-10 p-5 border border-slate-200/70 dark:border-white/[0.08]"
            >
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Editar movimiento</h3>
                <button
                  type="button"
                  onClick={() => setEditingTx(null)}
                  className="w-9 h-9 flex items-center justify-center bg-[#EEF2F6] dark:bg-[#1F1F23] rounded-full text-slate-500 dark:text-zinc-300"
                  aria-label="Cerrar"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleUpdate} className="space-y-3.5">
                <div>
                  <label htmlFor="edit-monto" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                    Monto ($)
                  </label>
                  <input
                    id="edit-monto"
                    type="number"
                    step="any"
                    required
                    value={editMonto}
                    onChange={(e) => setEditMonto(e.target.value)}
                    className={`${inputCompact} text-base font-bold tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="edit-desc" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                    Nota
                  </label>
                  <input
                    id="edit-desc"
                    type="text"
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    placeholder="Detalle del movimiento..."
                    className={inputCompact}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="edit-cat" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                      Categoría
                    </label>
                    <select id="edit-cat" value={editCat} onChange={(e) => setEditCat(e.target.value)} className={inputCompact}>
                      {Object.entries(categories).map(([id, name]) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="edit-tipo" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                      Tipo
                    </label>
                    <select id="edit-tipo" value={editTipo} onChange={(e) => setEditTipo(e.target.value)} className={inputCompact}>
                      <option value="ingreso">Venta / Ingreso</option>
                      <option value="gasto_fijo">Gasto fijo</option>
                      <option value="gasto_variable">Gasto del día</option>
                      <option value="gasto_innecesario">Evitable</option>
                      <option value="inversion">Inversión</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="edit-fecha" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                    Fecha
                  </label>
                  <input id="edit-fecha" type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} className={inputCompact} />
                </div>

                <div className="pt-2 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEditingTx(null)}
                    disabled={isUpdating}
                    className="h-11 rounded-full bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-700 dark:text-zinc-300 font-semibold text-sm active:scale-95 transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isUpdating}
                    className="h-11 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white font-semibold text-sm active:scale-95 transition disabled:opacity-50"
                  >
                    {isUpdating ? 'Guardando...' : 'Guardar'}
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
