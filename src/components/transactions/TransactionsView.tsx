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
  stiffness: 380,
  damping: 32,
};

const RANGE_OPTIONS = [
  { value: 'today', label: 'Hoy' },
  { value: 'last_7_days', label: 'Últimos 7 días' },
  { value: 'this_month', label: 'Este mes' },
  { value: 'last_month', label: 'Mes pasado' },
  { value: 'all', label: 'Todo el historial' },
  { value: 'custom', label: 'Elegir fechas' },
];

const TYPE_FILTERS = [
  { id: 'Todos', label: 'Todos' },
  { id: 'Ingresos', label: 'Ventas / Ingresos' },
  { id: 'Gastos Fijos', label: 'Gastos fijos' },
  { id: 'Gastos Variables', label: 'Gastos del día' },
  { id: 'Innecesarios', label: 'Evitables' },
  { id: 'Inversiones', label: 'Inversiones' },
  { id: 'Apartados', label: 'Apartados' },
];

export const TransactionsView = ({ hideHeader = false }: { hideHeader?: boolean }) => {
  const { user, currentProfile } = useAppStore();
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

  // Apartados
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
      setToastMsg(newStatus === 'desembolsado' ? '¡Listo! Marcado como pagado' : 'Marcado como pendiente por recibir');
      setTimeout(() => setToastMsg(''), 3000);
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

    // 1. Tipo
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

    // 2. Categoría
    if (selectedCategory !== 'all') {
      filtered = filtered.filter((t) => {
        if (t.categoryId === selectedCategory) return true;
        if (Array.isArray(t.categoryIds) && t.categoryIds.includes(selectedCategory)) return true;
        if (Array.isArray(t.categories) && t.categories.includes(categories[selectedCategory])) return true;
        return false;
      });
    }

    // 3. Rango de Fechas (zona horaria America/Bogota)
    const { start, end } = getColombiaRangeBounds(timeRange, customStart, customEnd);
    if (start || end) {
      filtered = filtered.filter((t) => {
        const txDate = t.date?.toDate ? t.date.toDate() : new Date(t.date.seconds * 1000);
        if (start && txDate < start) return false;
        if (end && txDate > end) return false;
        return true;
      });
    }

    // 4. Búsqueda de texto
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
      setToastMsg('¡Listo! Movimiento actualizado');
      setTimeout(() => setToastMsg(''), 3500);
    } catch (err) {
      console.error(err);
      setToastMsg('No se pudo actualizar. Inténtalo de nuevo.');
      setTimeout(() => setToastMsg(''), 3500);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDelete = async (id: string, evt: React.MouseEvent) => {
    evt.stopPropagation();
    if (!user || !currentProfile) return;
    if (!window.confirm('¿Seguro que deseas eliminar este movimiento? Esto actualizará tu saldo.')) return;

    setDeletingId(id);
    try {
      await deleteTransaction(user.uid, currentProfile.id, id);
      setToastMsg('Movimiento eliminado');
      setTimeout(() => setToastMsg(''), 3000);
    } catch (e) {
      console.error(e);
    } finally {
      setDeletingId(null);
    }
  };

  const formatCurrency = (val: number) =>
    `${val < 0 ? '-' : ''}$${Math.abs(val).toLocaleString('es-CO', { minimumFractionDigits: 0 })}`;

  const inputBase =
    'w-full min-h-[52px] px-4 py-3 bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-white/15 rounded-2xl text-base font-semibold text-[#111827] dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 focus:border-[#2563EB]';

  return (
    <div className={`w-full max-w-5xl mx-auto space-y-6 ${hideHeader ? '' : 'pb-12'}`}>
      {/* Encabezado */}
      {!hideHeader && (
        <div className="pt-1">
          <p className="text-base font-semibold text-[#4B5563] dark:text-zinc-400">{currentProfile?.name || 'SofiLu'}</p>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#111827] dark:text-white tracking-tight">Movimientos</h1>
        </div>
      )}

      {/* Selector de Periodo (siempre claro y visible) */}
      <div>
        <p className="text-base font-semibold text-[#4B5563] dark:text-zinc-400 mb-2">Mostrar movimientos de:</p>
        <div className="flex flex-wrap gap-2">
          {RANGE_OPTIONS.map((opt) => {
            const isActive = timeRange === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTimeRange(opt.value)}
                aria-pressed={isActive}
                className={`min-h-[48px] px-4 rounded-full border-2 text-base font-semibold active:scale-95 transition ${
                  isActive
                    ? 'border-[#2563EB] bg-[#2563EB] text-white'
                    : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#161618] text-[#111827] dark:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {timeRange === 'custom' && (
          <div className="app-card mt-3 p-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setActiveDateField(activeDateField === 'start' ? null : 'start')}
                className={`min-h-[60px] flex flex-col items-start justify-center px-4 rounded-2xl border-2 text-left ${
                  activeDateField === 'start' ? 'border-[#2563EB] bg-[#2563EB]/10' : 'border-slate-200 dark:border-white/10'
                }`}
              >
                <span className="text-sm font-semibold text-[#4B5563] dark:text-zinc-400">Desde</span>
                <span className="text-base font-bold text-[#111827] dark:text-white">{customStart || 'Elegir'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDateField(activeDateField === 'end' ? null : 'end')}
                className={`min-h-[60px] flex flex-col items-start justify-center px-4 rounded-2xl border-2 text-left ${
                  activeDateField === 'end' ? 'border-[#2563EB] bg-[#2563EB]/10' : 'border-slate-200 dark:border-white/10'
                }`}
              >
                <span className="text-sm font-semibold text-[#4B5563] dark:text-zinc-400">Hasta</span>
                <span className="text-base font-bold text-[#111827] dark:text-white">{customEnd || 'Elegir'}</span>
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
      </div>

      {/* Buscador y Filtros */}
      <section className="app-card p-4 sm:p-5 space-y-4">
        {/* Filtros de tipo */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide md:flex-wrap">
          {TYPE_FILTERS.map((f) => {
            const isActive = activeFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFilter(f.id)}
                aria-pressed={isActive}
                className={`min-h-[48px] px-4 rounded-full border-2 font-semibold text-base whitespace-nowrap shrink-0 active:scale-95 transition ${
                  isActive
                    ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-blue-400'
                    : 'border-slate-200 dark:border-white/10 bg-[#F6F7F9] dark:bg-[#1C1C1E] text-[#4B5563] dark:text-zinc-300'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Buscador y selector de categoria */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="relative">
            <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#4B5563] dark:text-zinc-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nota o categoría..."
              aria-label="Buscar movimientos"
              className="w-full min-h-[52px] pl-12 pr-4 bg-[#F6F7F9] dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-2xl text-base font-medium text-[#111827] dark:text-white placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 focus:border-[#2563EB]"
            />
          </div>

          <div className="relative" ref={catDropdownRef}>
            <button
              type="button"
              onClick={() => setShowCatDropdown(!showCatDropdown)}
              className="w-full min-h-[52px] flex items-center justify-between bg-[#F6F7F9] dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 text-[#111827] dark:text-white px-4 rounded-2xl font-semibold text-base active:scale-[0.98] transition"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Tag size={18} className="text-[#4B5563] dark:text-zinc-400 shrink-0" />
                <span className="truncate">
                  {selectedCategory === 'all' ? 'Todas las categorías' : categories[selectedCategory]}
                </span>
              </span>
              <ChevronDown size={20} className={`text-[#4B5563] shrink-0 transition-transform ${showCatDropdown ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
              {showCatDropdown && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  className="absolute left-0 right-0 mt-2 bg-white dark:bg-[#1C1C1E] rounded-[24px] shadow-xl border border-slate-200 dark:border-white/10 z-[100] p-2 max-h-72 overflow-y-auto custom-scrollbar"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setShowCatDropdown(false);
                    }}
                    className={`w-full min-h-[48px] flex items-center justify-between px-4 rounded-xl text-left text-base font-semibold ${
                      selectedCategory === 'all'
                        ? 'bg-[#2563EB]/10 text-[#2563EB] dark:text-blue-400'
                        : 'text-[#111827] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <span>Todas las categorías</span>
                    {selectedCategory === 'all' && <Check size={18} strokeWidth={3} />}
                  </button>
                  <div className="h-px bg-slate-100 dark:bg-white/10 my-1" />
                  {Object.entries(categories).map(([id, name]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(id);
                        setShowCatDropdown(false);
                      }}
                      className={`w-full min-h-[48px] flex items-center justify-between px-4 rounded-xl text-left text-base font-semibold ${
                        selectedCategory === id
                          ? 'bg-[#2563EB]/10 text-[#2563EB] dark:text-blue-400'
                          : 'text-[#111827] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <span className="truncate">{name}</span>
                      {selectedCategory === id && <Check size={18} strokeWidth={3} />}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* Resumen del Periodo */}
      {!loading && filteredList.length > 0 && (
        <section className="app-card p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <h2 className="text-xl font-extrabold text-[#111827] dark:text-white">
              Resumen: {currentOption.label}
            </h2>
            <span className="text-base font-semibold text-[#4B5563] dark:text-zinc-400">
              {filteredList.length} {filteredList.length === 1 ? 'movimiento' : 'movimientos'}
            </span>
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-[#F6F7F9] dark:bg-zinc-900 p-4">
              <dt className="text-base text-[#4B5563] dark:text-zinc-400">Entró</dt>
              <dd className="text-xl font-extrabold text-[#059669] dark:text-emerald-400 mt-0.5">
                +{formatCurrency(filteredIncome)}
              </dd>
            </div>
            <div className="rounded-2xl bg-[#F6F7F9] dark:bg-zinc-900 p-4">
              <dt className="text-base text-[#4B5563] dark:text-zinc-400">Salió</dt>
              <dd className="text-xl font-extrabold text-[#DC2626] dark:text-red-400 mt-0.5">
                -{formatCurrency(filteredExpense)}
              </dd>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-2xl bg-[#111827] dark:bg-zinc-800 p-4">
              <dt className="text-base text-slate-300">Balance</dt>
              <dd className={`text-xl font-extrabold mt-0.5 ${filteredBalance < 0 ? 'text-red-400' : 'text-white'}`}>
                {formatCurrency(filteredBalance)}
              </dd>
            </div>
          </dl>

          {filteredPending > 0 && (
            <p className="mt-4 text-base font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-2xl px-4 py-3">
              Además tienes <b>{formatCurrency(filteredPending)}</b> por recibir (Addi, Sistecrédito o tarjeta).
            </p>
          )}
        </section>
      )}

      {/* Lista de Movimientos */}
      {loading ? (
        <div className="flex justify-center items-center h-56" role="status" aria-live="polite">
          <div className="flex flex-col items-center gap-4">
            <div className="w-12 h-12 border-4 border-slate-200 border-t-[#2563EB] rounded-full animate-spin" />
            <p className="text-base font-semibold text-[#4B5563]">Cargando movimientos...</p>
          </div>
        </div>
      ) : filteredList.length === 0 ? (
        <div className="app-card p-10 text-center">
          <h3 className="text-xl font-bold text-[#111827] dark:text-white mb-2">No hay movimientos en "{currentOption.label}"</h3>
          <p className="text-base text-[#4B5563] dark:text-zinc-400 max-w-md mx-auto">
            Puedes tocar "Todo el historial" arriba para ver movimientos de fechas anteriores.
          </p>
        </div>
      ) : (
        <section className="app-card overflow-hidden">
          <ul className="divide-y divide-slate-100 dark:divide-white/[0.08]">
            {filteredList.map((tx) => {
              const isIncome = tx.type === 'ingreso';
              const isInvestment = tx.type === 'inversion';
              const isDeleting = deletingId === tx.id;
              const isPending = tx.status === 'pendiente' || tx.disbursementStatus === 'pendiente';
              const isCreditGateway = ['addi', 'sistecredito', 'tarjeta'].includes(tx.paymentMethod);

              const txColor = isPending
                ? 'text-amber-700 dark:text-amber-400'
                : isIncome
                ? 'text-[#059669] dark:text-emerald-400'
                : isInvestment
                ? 'text-[#2563EB] dark:text-blue-400'
                : 'text-[#DC2626] dark:text-red-400';

              const iconBg = isIncome
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-[#059669] dark:text-emerald-400'
                : isInvestment
                ? 'bg-blue-50 dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-400'
                : 'bg-red-50 dark:bg-red-950/40 text-[#DC2626] dark:text-red-400';

              const sign = isIncome ? '+' : '-';

              // Categorias multiples compatibles con arrays y strings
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
                  : tx.paymentMethod === 'contado'
                  ? 'Efectivo / Transferencia'
                  : '';

              const isApartado =
                tx.paymentMethod === 'apartado' ||
                Boolean(tx.separadoId) ||
                tx.categoryId === 'abono-separado';

              return (
                <li
                  key={tx.id}
                  className={`p-4 sm:p-5 transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.02] ${
                    isDeleting ? 'opacity-50 pointer-events-none' : ''
                  }`}
                >
                  {/* Fila principal: Icono + Titulo/Fecha + Monto a la derecha */}
                  <div className="flex items-start gap-3.5 sm:gap-4">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 mt-0.5 ${iconBg}`}>
                      {isIncome ? (
                        <ArrowUpRight size={24} strokeWidth={2.5} />
                      ) : isInvestment ? (
                        <TrendingUp size={24} strokeWidth={2.5} />
                      ) : (
                        <ArrowDownRight size={24} strokeWidth={2.5} />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-lg font-bold text-[#111827] dark:text-white leading-snug break-words">
                            {title}
                          </h3>
                          {subtitleCategories && (
                            <p className="text-base text-[#4B5563] dark:text-zinc-400 leading-snug mt-0.5">
                              {subtitleCategories}
                            </p>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <p className={`text-xl font-extrabold tracking-tight whitespace-nowrap ${txColor}`}>
                            {sign}
                            {formatCurrency(tx.amount)}
                          </p>
                          {isPending && (
                            <span className="text-sm font-bold text-amber-700 dark:text-amber-400">Por recibir</span>
                          )}
                        </div>
                      </div>

                      {/* Fecha humana + metodo de pago */}
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-[#4B5563] dark:text-zinc-400">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Clock size={15} className="shrink-0" />
                          {formatHumanDateTime(tx.date)}
                        </span>
                        {methodLabel && (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#111827] dark:text-zinc-300">
                            {tx.paymentMethod === 'apartado' ? <Package size={15} /> : <CreditCard size={15} />}
                            {methodLabel}
                          </span>
                        )}
                      </div>

                      {/* Detalle de comision si aplica */}
                      {tx.grossAmount && tx.commissionAmount > 0 && (
                        <p className="mt-1.5 text-sm font-medium text-[#4B5563] dark:text-zinc-400">
                          Venta total: {formatCurrency(tx.grossAmount)} · Comisión ({tx.commissionRate || 0}%): -
                          {formatCurrency(tx.commissionAmount)}
                        </p>
                      )}

                      {/* Acciones grandes y faciles de tocar */}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {isPending && (
                          <button
                            type="button"
                            onClick={(e) => handleToggleDisbursement(tx, e)}
                            className="min-h-[48px] px-4 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-bold text-base flex items-center gap-1.5 active:scale-95 transition"
                          >
                            <Check size={18} strokeWidth={3} />
                            Ya me pagaron ✓
                          </button>
                        )}
                        {!isPending && isCreditGateway && (
                          <button
                            type="button"
                            onClick={(e) => handleToggleDisbursement(tx, e)}
                            className="min-h-[48px] px-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-[#059669] dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/50 font-semibold text-sm flex items-center gap-1.5 active:scale-95 transition"
                            title="Toca si quieres volver a marcarlo como pendiente"
                          >
                            <Check size={16} strokeWidth={3} />
                            Pagado
                          </button>
                        )}
                        {isApartado && (
                          <button
                            type="button"
                            onClick={(e) => handleOpenApartadoEdit(tx, e)}
                            className="min-h-[48px] px-3.5 rounded-xl border border-slate-300 dark:border-white/15 text-[#111827] dark:text-zinc-200 font-semibold text-base flex items-center gap-1.5 active:scale-95 transition"
                          >
                            <Package size={18} />
                            Ver apartado
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => handleOpenEdit(tx, e)}
                          className="min-h-[48px] px-3.5 rounded-xl border border-slate-200 dark:border-white/10 text-[#4B5563] dark:text-zinc-300 hover:text-[#2563EB] font-semibold text-base flex items-center gap-1.5 active:scale-95 transition"
                          aria-label="Editar movimiento"
                        >
                          <Pencil size={17} />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDelete(tx.id, e)}
                          className="min-h-[48px] px-3.5 rounded-xl border border-slate-200 dark:border-white/10 text-[#4B5563] dark:text-zinc-300 hover:text-[#DC2626] font-semibold text-base flex items-center gap-1.5 active:scale-95 transition"
                          aria-label="Eliminar movimiento"
                        >
                          <Trash2 size={17} />
                          Borrar
                        </button>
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
              className="absolute inset-0 bg-black/50"
            />

            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 40 }}
              transition={SHEET_SPRING}
              role="dialog"
              aria-modal="true"
              aria-label="Editar movimiento"
              className="bg-white dark:bg-[#161618] w-full max-w-lg rounded-t-[32px] sm:rounded-[32px] shadow-2xl relative overflow-y-auto max-h-[90vh] z-10 p-6 sm:p-7 border border-slate-200/70 dark:border-white/10"
            >
              <div className="flex justify-between items-center mb-5">
                <h3 className="text-2xl font-extrabold text-[#111827] dark:text-white">Editar movimiento</h3>
                <button
                  type="button"
                  onClick={() => setEditingTx(null)}
                  className="w-12 h-12 flex items-center justify-center bg-slate-100 dark:bg-zinc-800 rounded-full text-[#4B5563] dark:text-zinc-300"
                  aria-label="Cerrar"
                >
                  <X size={22} />
                </button>
              </div>

              <form onSubmit={handleUpdate} className="space-y-4">
                <div>
                  <label htmlFor="edit-monto" className="block text-base font-bold text-[#111827] dark:text-white mb-1.5">
                    Monto ($)
                  </label>
                  <input
                    id="edit-monto"
                    type="number"
                    step="any"
                    required
                    value={editMonto}
                    onChange={(e) => setEditMonto(e.target.value)}
                    className={`${inputBase} text-xl font-bold`}
                  />
                </div>
                <div>
                  <label htmlFor="edit-desc" className="block text-base font-bold text-[#111827] dark:text-white mb-1.5">
                    Nota o descripción
                  </label>
                  <input
                    id="edit-desc"
                    type="text"
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    placeholder="Detalle del movimiento..."
                    className={inputBase}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="edit-cat" className="block text-base font-bold text-[#111827] dark:text-white mb-1.5">
                      Categoría
                    </label>
                    <select
                      id="edit-cat"
                      value={editCat}
                      onChange={(e) => setEditCat(e.target.value)}
                      className={inputBase}
                    >
                      {Object.entries(categories).map(([id, name]) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="edit-tipo" className="block text-base font-bold text-[#111827] dark:text-white mb-1.5">
                      Tipo
                    </label>
                    <select
                      id="edit-tipo"
                      value={editTipo}
                      onChange={(e) => setEditTipo(e.target.value)}
                      className={inputBase}
                    >
                      <option value="ingreso">Venta / Ingreso</option>
                      <option value="gasto_fijo">Gasto fijo</option>
                      <option value="gasto_variable">Gasto del día</option>
                      <option value="gasto_innecesario">Gasto evitable</option>
                      <option value="inversion">Inversión</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="edit-fecha" className="block text-base font-bold text-[#111827] dark:text-white mb-1.5">
                    Fecha
                  </label>
                  <input
                    id="edit-fecha"
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className={inputBase}
                  />
                </div>

                <div className="pt-3 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setEditingTx(null)}
                    disabled={isUpdating}
                    className="min-h-[56px] border-2 border-slate-300 dark:border-white/15 text-[#111827] dark:text-zinc-200 font-bold rounded-2xl text-base active:scale-95 transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isUpdating}
                    className="min-h-[56px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold rounded-2xl text-base active:scale-95 transition disabled:opacity-50"
                  >
                    {isUpdating ? 'Guardando...' : 'Guardar cambios'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mensaje flotante */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            role="status"
            className="fixed bottom-24 left-1/2 -translate-x-1/2 bg-[#111827] text-white font-bold text-base px-6 py-3.5 rounded-full shadow-xl z-[150] whitespace-nowrap"
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
