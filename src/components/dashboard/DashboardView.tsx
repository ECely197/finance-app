import { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { useAppStore } from '../../store/useAppStore';
import { useDashboardData } from '../../hooks/useDashboardData';
import { useObligationsData } from '../../hooks/useObligationsData';
import { useRecurringExpenses } from '../../hooks/useRecurringExpenses';
import { useSeparadosData } from '../../hooks/useSeparadosData';
import { createTransaction, updateTransaction, deleteTransaction, updateSeparado, payRecurringExpense, toggleTransactionStatus } from '../../lib/firestore';
import { useNavigate } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Target, Package, Plus, Minus, TrendingUp, DollarSign, X, Tag, ChevronDown, ChevronUp, CheckCircle2, Edit2, Check, Pencil, Trash2, Sparkles } from 'lucide-react';
import { MiniCalendar } from '../ui/MiniCalendar';
import { EditApartadoModal } from '../transactions/EditApartadoModal';
import { EditInvestmentModal } from '../investments/EditInvestmentModal';
import { DailyAIBriefing } from '../ai/DailyAIBriefing';
import { CustomerConversionCard } from '../visits/CustomerConversionCard';
import { subscribeStoreVisits, type StoreVisit } from '../../services/visitService';
import { getTodayColombia, createColombiaDateTime, getColombiaRangeBounds, formatToColombiaDate } from '../../utils/dateUtils';

const COLORS = ['#2563EB', '#059669', '#F59E0B', '#EC4899', '#8B5CF6', '#DC2626', '#06B6D4'];

const startOfMonth = (_date?: Date) => getColombiaRangeBounds('this_month').start || new Date();

const getRangeDates = (range: string, customStart?: string, customEnd?: string) => {
  return getColombiaRangeBounds(range, customStart, customEnd);
};

const RANGE_OPTIONS = [
  { value: 'today', label: 'Hoy' },
  { value: 'last_7_days', label: 'Últimos 7 días' },
  { value: 'this_month', label: 'Este mes' },
  { value: 'last_month', label: 'Mes pasado' },
  { value: 'custom', label: 'Elegir fechas' },
];

export const DashboardView = () => {
  const { user, businessId, currentProfile, openTransactionModal, openAIChat } = useAppStore();

  const [timeRange, setTimeRange] = useState('last_7_days');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [activeDateField, setActiveDateField] = useState<'start' | 'end' | null>(null);

  // Drill-down Modal State
  const [selectedDayObj, setSelectedDayObj] = useState<Date | null>(null);

  const { startStr, endStr } = useMemo(() => getRangeDates(timeRange, customStart, customEnd), [timeRange, customStart, customEnd]);
  const { transactions, categories, investments, linkedIncomes, allPendingTransactions = [], loading } = useDashboardData(startStr, endStr);

  const navigate = useNavigate();
  const { processedObligations, loading: obsLoading } = useObligationsData();
  const { recurringExpenses } = useRecurringExpenses();
  const { separados, loading: sepLoading } = useSeparadosData();

  const topUrgentObs = processedObligations.filter(ob => !ob.cumplida).slice(0, 3);

  // Separados Abono UI State
  const pendingSeparados = separados.filter(s => s.estado === 'pendiente');
  const [abonoModalId, setAbonoModalId] = useState<string | null>(null);
  const [abonoMonto, setAbonoMonto] = useState('');
  const [isAbonando, setIsAbonando] = useState(false);
  const [selectedEditingSeparado, setSelectedEditingSeparado] = useState<any | null>(null);
  const [selectedEditingInvestment, setSelectedEditingInvestment] = useState<any | null>(null);

  const [isDesktop, setIsDesktop] = useState(window.innerWidth >= 1024);
  const [isAccordionOpen, setIsAccordionOpen] = useState(false);
  const [liquidatingId, setLiquidatingId] = useState<string | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [storeVisits, setStoreVisits] = useState<StoreVisit[]>([]);

  const effectiveBusinessId = businessId || user?.uid || '';

  useEffect(() => {
    if (!effectiveBusinessId || !startStr || !endStr) return;
    return subscribeStoreVisits(effectiveBusinessId, startStr, endStr, setStoreVisits);
  }, [effectiveBusinessId, startStr, endStr]);

  const periodSalesCount = useMemo(
    () => transactions.filter((tx) => tx.type === 'ingreso').length,
    [transactions]
  );

  const activeRangeLabel = useMemo(
    () => RANGE_OPTIONS.find((o) => o.value === timeRange)?.label || 'Periodo',
    [timeRange]
  );


  const totalTransitAmount = useMemo(() => {
    return (allPendingTransactions || []).reduce((sum: number, tx: any) => sum + (tx.netAmount ?? tx.amount ?? 0), 0);
  }, [allPendingTransactions]);

  const handleMarcarComoRecibido = async (tx: any, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user || !currentProfile || liquidatingId) return;
    setLiquidatingId(tx.id);
    try {
      await toggleTransactionStatus(user.uid, currentProfile.id, tx.id, 'liquidado');
    } catch (err) {
      console.error('Error al marcar transacción como liquidada:', err);
    } finally {
      setLiquidatingId(null);
    }
  };

  useEffect(() => {
    const handleResize = () => setIsDesktop(window.innerWidth >= 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);


  const handleBarClick = (data: any) => {
     if (data && data.activePayload && data.activePayload.length > 0) {
        const payload = data.activePayload[0].payload;
        if (payload.fullDate) {
           setSelectedDayObj(payload.fullDate);
        }
     }
  };

  // KPIs
  const metrics = useMemo(() => {
    let income = 0;
    let fixedExp = 0;
    let varExp = 0;
    let unnecExp = 0;
    let investmentsTotal = 0;

    transactions.forEach(tx => {
      const isPending = tx.status === 'pendiente' || tx.disbursementStatus === 'pendiente';
      if (tx.type === 'ingreso') {
        if (!isPending) income += tx.amount;
      }
      else if (tx.type === 'gasto_fijo') fixedExp += tx.amount;
      else if (tx.type === 'gasto_variable') varExp += tx.amount;
      else if (tx.type === 'gasto_innecesario') unnecExp += tx.amount;
      else if (tx.type === 'inversion') investmentsTotal += tx.amount;
    });
    
    const fixedPaidMonth = transactions
      .filter(tx => tx.type === 'gasto_fijo')
      .reduce((sum, tx) => sum + tx.amount, 0);

    const fixedBudget = recurringExpenses.reduce((sum, re) => sum + re.monto, 0);
    const fixedProgress = fixedBudget > 0 ? (fixedPaidMonth / fixedBudget) * 100 : 0;

    const fixedUnpaidMonth = recurringExpenses.reduce((sum, expense) => {
       const isPaidThisMonth = transactions.some(tx => 
          tx.type === 'gasto_fijo' && 
          tx.categoryId === expense.categoryId && 
          tx.description?.includes(expense.titulo) &&
          new Date(tx.date?.toDate ? tx.date.toDate() : tx.date.seconds * 1000) >= startOfMonth(new Date())
       );
       return isPaidThisMonth ? sum : sum + expense.monto;
    }, 0);

    const balance = income - (fixedExp + varExp + unnecExp + investmentsTotal);
    const projectedBalance = balance - fixedUnpaidMonth;
    const solvencyRatio = income > 0 ? (projectedBalance / income) : 0;

    return { 
       income, 
       fixedExp, 
       varExp, 
       unnecExp, 
       investmentsTotal, 
       fixedPaidMonth,
       fixedBudget,
       fixedProgress,
       fixedUnpaidMonth,
       projectedBalance,
       solvencyRatio,
       balance 
    };
  }, [transactions, recurringExpenses]);

  // Pending Recurring Expenses (Removed)
  // const totalPendingRec = useMemo(() => pendingRecurring.reduce((sum, exp) => sum + exp.monto, 0), [pendingRecurring]);
  // const projectedBalance = metrics.balance - totalPendingRec;

  // const handlePayFixedExpense = async (expense: any) => { ... };

  const handleAbonoSubmit = async (separado: any) => {
     if (!user || !currentProfile || !abonoMonto || Number(abonoMonto) <= 0) return;
     setIsAbonando(true);
     try {
        const amount = Number(abonoMonto);
        const newTotal = separado.totalAbonado + amount;
        const txId = crypto.randomUUID();
        const nowColombia = createColombiaDateTime(getTodayColombia());

        // Registrar ingreso del abono
        await createTransaction(user.uid, currentProfile.id, txId, {
           amount,
           type: 'ingreso',
           categoryId: 'abono-separado',
           date: nowColombia,
           description: `Abono a separado: ${separado.cliente}`,
        });

        const isCompleted = newTotal >= separado.valorTotal;
        await updateSeparado(user.uid, currentProfile.id, separado.id, {
           totalAbonado: newTotal,
           estado: isCompleted ? 'completado' : 'pendiente'
        });

        if (isCompleted) {
           // Celebration would happen here
        }

        setAbonoModalId(null);
        setAbonoMonto('');
     } catch(e) {
        console.error(e);
     } finally {
        setIsAbonando(false);
     }
  };

  // Daily Evolution Composed Chart
  const dailyEvolutionData = useMemo(() => {
    const rangeStart = new Date(startStr);
    const rangeEnd = new Date(endStr);

    const dayMap: Record<string, { income: number, expense: number, dateObj: Date }> = {};
    
    // Safety net against massive date ranges breaking the loop (cap at 365 days)
    const diffTime = Math.abs(rangeEnd.getTime() - rangeStart.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const safeDays = Math.max(1, Math.min(diffDays, 365));
    
    // Fill all days to ensure unbroken timeline using Colombia timezone
    let curr = new Date(rangeStart.getTime() + 1000 * 60 * 60 * 5); // Shift to noon COT
    for (let i = 0; i < safeDays; i++) {
       const key = curr.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' });
       // Use a stable snapshot of the date
       dayMap[key] = { income: 0, expense: 0, dateObj: new Date(curr) };
       curr.setDate(curr.getDate() + 1);
    }

    transactions.forEach(tx => {
       const txDate = tx.date?.toDate ? tx.date.toDate() : new Date(tx.date.seconds * 1000);
       if (txDate >= rangeStart && txDate <= rangeEnd) {
          const key = txDate.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' });
          if (dayMap[key]) {
             const isPending = tx.status === 'pendiente' || tx.disbursementStatus === 'pendiente';
             if (tx.type === 'ingreso') {
                if (!isPending) {
                   dayMap[key].income += tx.amount;
                }
             } else if (tx.type === 'gasto_fijo' || tx.type === 'gasto_variable' || tx.type === 'gasto_innecesario') {
                dayMap[key].expense += tx.amount;
             }
          }
       }
    });

    return Object.entries(dayMap).map(([day, data]) => ({
       day,
       fullDate: data.dateObj,
       Ingresos: data.income,
       Balance: data.income - data.expense
    })).sort((a,b) => a.fullDate.getTime() - b.fullDate.getTime());

  }, [transactions, startStr, endStr]);

  // Bar Chart: Income by Day of the Week (Lunes a Domingo)
  const weekdaysChart = useMemo(() => {
    const acc = [0,0,0,0,0,0,0]; // Dom is 0
    const dayIdxMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    transactions.forEach(tx => {
      const isPending = tx.status === 'pendiente' || tx.disbursementStatus === 'pendiente';
      if (tx.type === 'ingreso' && !isPending) {
        const d = tx.date?.toDate ? tx.date.toDate() : new Date(tx.date.seconds * 1000);
        const dayStr = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'America/Bogota' });
        const dayIdx = dayIdxMap[dayStr] ?? d.getDay();
        acc[dayIdx] += tx.amount;
      }
    });
    const ordered = [
       { day: 'Lunes', Income: acc[1] },
       { day: 'Martes', Income: acc[2] },
       { day: 'Miércoles', Income: acc[3] },
       { day: 'Jueves', Income: acc[4] },
       { day: 'Viernes', Income: acc[5] },
       { day: 'Sábado', Income: acc[6] },
       { day: 'Domingo', Income: acc[0] },
    ];
    return ordered;
  }, [transactions]);

  // Pie Chart: Top Incomes by Category
  const pieData = useMemo(() => {
    const incomeMap: Record<string, number> = {};
    const catMap = categories.reduce((map, c) => ({ ...map, [c.id]: c.name }), {} as Record<string, string>);
    
    transactions.forEach(tx => {
      const isPending = tx.status === 'pendiente' || tx.disbursementStatus === 'pendiente';
      if (tx.type === 'ingreso' && !isPending) {
        const catName = catMap[tx.categoryId] || 'Otros (General)';
        incomeMap[catName] = (incomeMap[catName] || 0) + tx.amount;
      }
    });

    const sorted = Object.entries(incomeMap)
      .map(([name, value]) => ({ name, value }))
      .sort((a,b) => b.value - a.value);

    // Only keep top 5, merge others into "Otros"
    if (sorted.length > 5) {
       const top5 = sorted.slice(0, 5);
       const othersVal = sorted.slice(5).reduce((sum, item) => sum + item.value, 0);
       return [...top5, { name: 'Otros', value: othersVal }];
    }
    return sorted;
  }, [transactions, categories]);

  // ROI Logic (inversiones activas con validación de fecha y auto-asignación IA)
  const roiData = useMemo(() => {
     if (currentProfile?.type !== 'Business') return [];

     const activeInvs = investments.filter(inv => !inv.manualCompleted && !inv.completed);

     return activeInvs.map(inv => {
        const invDateStr = formatToColombiaDate(inv.date);
        const matchedIncomes = linkedIncomes.filter(inc => {
           if (inc.inversionIdRelacionada !== inv.id) return false;
           return formatToColombiaDate(inc.date) >= invDateStr;
        });
        const recovered = matchedIncomes.reduce((sum, inc) => sum + (Number(inc.amount) || 0), 0);
        const pct = (recovered / (Number(inv.amount) || 1)) * 100;
        const hasAiAutoAssigned = Boolean(inv.hasAiAutoAssigned) || matchedIncomes.some(inc => Boolean(inc.aiAutoAssigned));

        return {
           ...inv,
           recovered,
           percentageNum: pct,
           percentage: pct.toFixed(0),
           isCapitalRecovered: pct >= 100,
           hasAiAutoAssigned,
        };
     }).sort((a, b) => b.percentageNum - a.percentageNum);
  }, [investments, linkedIncomes, currentProfile]);

  const handleCompleteInvestment = async (inv: any) => {
     if (!user || !currentProfile) return;
     try {
        await updateTransaction(user.uid, currentProfile.id, inv.id, {
           manualCompleted: true,
           completed: true,
        });
     } catch (err) {
        console.error('Error al completar inversión:', err);
     }
  };

  const handleDeleteInvestment = async (inv: any) => {
     if (!user || !currentProfile) return;
     if (!window.confirm(`¿Eliminar la inversión "${inv.description || 'Capital base'}" permanentemente?`)) return;
     try {
        await deleteTransaction(user.uid, currentProfile.id, inv.id);
     } catch (err) {
        console.error('Error al eliminar inversión:', err);
     }
  };

  // Selected Day Transactions for Modal
  const selectedDayTransactions = useMemo(() => {
     if (!selectedDayObj) return [];
     const targetDayStr = formatToColombiaDate(selectedDayObj);
     
     return transactions.filter(tx => {
         return formatToColombiaDate(tx.date) === targetDayStr;
     }).sort((a,b) => {
         const dA = a.date?.toDate ? a.date.toDate() : new Date(a.date.seconds * 1000);
         const dB = b.date?.toDate ? b.date.toDate() : new Date(b.date.seconds * 1000);
         return dB.getTime() - dA.getTime();
     });
  }, [selectedDayObj, transactions]);

  const catMap = useMemo(() => categories.reduce((m, c) => ({ ...m, [c.id]: c.name }), {} as Record<string, string>), [categories]);


  const formatCurrency = (val: number) => `${val < 0 ? '-' : ''}$${Math.abs(val).toLocaleString('es-CO', { minimumFractionDigits: 0 })}`;

  const isExpensePaidThisMonth = (expense: any) =>
    transactions.some(tx =>
      tx.type === 'gasto_fijo' &&
      tx.categoryId === expense.categoryId &&
      tx.description?.includes(expense.titulo) &&
      new Date(tx.date?.toDate ? tx.date.toDate() : tx.date.seconds * 1000) >= startOfMonth(new Date())
    );

  const handlePayExpense = async (expense: any) => {
    if (isExpensePaidThisMonth(expense) || payingId) return;
    if (!user || !currentProfile) return;

    setPayingId(expense.id);
    try {
      await payRecurringExpense(user.uid, currentProfile.id, expense);
    } catch (err) {
      console.error(err);
    } finally {
      setPayingId(null);
    }
  };

  const paidFixedCount = recurringExpenses.filter(isExpensePaidThisMonth).length;
  const totalApartadosFalta = pendingSeparados.reduce((sum, sep) => sum + Math.max(0, sep.valorTotal - sep.totalAbonado), 0);
  const totalPorRecibir = totalTransitAmount + totalApartadosFalta;
  const showReceivables = allPendingTransactions.length > 0 || (!sepLoading && pendingSeparados.length > 0);
  const totalGastos = metrics.fixedExp + metrics.varExp + metrics.unnecExp;

  const chartTooltipStyle = {
    borderRadius: '0.875rem',
    border: 'none',
    backgroundColor: '#141416',
    color: '#fff',
    fontSize: '12px',
    boxShadow: '0 8px 24px rgba(0,0,0,0.22)',
  };

  return (
    <>
    <div className="w-full pb-6 space-y-4">

      {/* Header + Selector de periodo compacto */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            {currentProfile?.name || 'SofiLu'}
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            Resumen
          </h1>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
          {RANGE_OPTIONS.map(opt => {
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

      {/* Selector de fechas personalizadas */}
      {timeRange === 'custom' && (
        <div className="app-card p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setActiveDateField(activeDateField === 'start' ? null : 'start')}
              className={`h-12 flex flex-col items-start justify-center px-3.5 rounded-2xl border text-left transition ${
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
              className={`h-12 flex flex-col items-start justify-center px-3.5 rounded-2xl border text-left transition ${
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

      {loading || obsLoading ? (
        <div className="flex justify-center items-center h-52 w-full" role="status" aria-live="polite">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-[3px] border-slate-200 dark:border-zinc-800 border-t-[#1A73E8] rounded-full animate-spin" />
            <p className="text-sm font-medium text-slate-500 dark:text-zinc-400">Actualizando balance...</p>
          </div>
        </div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
        >
          {/* ───────────── COLUMNA PRINCIPAL (BENTO IZQUIERDA) ───────────── */}
          <div className="lg:col-span-7 space-y-4 min-w-0">

            {/* Tráfico y Conversión de Clientes (Compran vs No compran) */}
            <CustomerConversionCard
              visits={storeVisits}
              salesCount={periodSalesCount}
              periodLabel={activeRangeLabel}
              canDelete={true}
              showInlineRegister={true}
            />

            {/* 1. Tarjeta Wallet: Saldo Disponible + Acciones Rapidas (3 pildoras) */}
            <section className="app-card p-5" aria-labelledby="saldo-titulo">
              <div>
                <p id="saldo-titulo" className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Saldo disponible
                </p>
                <p className={`mt-1 text-2xl sm:text-3xl font-bold tracking-tight tabular-nums whitespace-nowrap ${
                  metrics.balance < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                }`}>
                  {formatCurrency(metrics.balance)}
                </p>
              </div>

              {/* Ingresos y Gastos en fila propia de 2 columnas */}
              <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                <div className="px-3.5 py-2.5 rounded-2xl bg-[#EEF2F6]/70 dark:bg-[#1F1F23]">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    Ingresos
                  </span>
                  <span className="block mt-0.5 text-sm sm:text-[15px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                    +{formatCurrency(metrics.income)}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 rounded-2xl bg-[#EEF2F6]/70 dark:bg-[#1F1F23]">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    Gastos
                  </span>
                  <span className="block mt-0.5 text-sm sm:text-[15px] font-bold text-rose-600 dark:text-rose-400 tabular-nums whitespace-nowrap">
                    -{formatCurrency(totalGastos)}
                  </span>
                </div>
              </div>

              {/* Linea compacta: Saldo Libre Proyectado */}
              <div className="mt-2.5 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#EEF2F6] dark:bg-[#1F1F23]">
                <span className="text-xs font-medium text-slate-600 dark:text-zinc-300">
                  Libre proyectado (después de fijos)
                </span>
                <span className={`text-sm font-bold tabular-nums whitespace-nowrap shrink-0 ${
                  metrics.projectedBalance < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                }`}>
                  {formatCurrency(metrics.projectedBalance)}
                </span>
              </div>

              {/* Barra de Acciones Rapidas: 3 pildoras estilizadas */}
              <div className="mt-4 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => openTransactionModal({ type: 'ingreso' })}
                  className="h-11 px-2.5 rounded-full bg-emerald-500/10 hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-semibold text-sm flex items-center justify-center gap-1.5 active:scale-[0.97] transition"
                >
                  <Plus size={16} strokeWidth={2.5} className="shrink-0" />
                  <span className="truncate">Venta</span>
                </button>
                <button
                  type="button"
                  onClick={() => openTransactionModal({ type: 'gasto_variable' })}
                  className="h-11 px-2.5 rounded-full bg-rose-500/10 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 font-semibold text-sm flex items-center justify-center gap-1.5 active:scale-[0.97] transition"
                >
                  <Minus size={16} strokeWidth={2.5} className="shrink-0" />
                  <span className="truncate">Gasto</span>
                </button>
                <button
                  type="button"
                  onClick={() => openTransactionModal({ type: 'inversion' })}
                  className="h-11 px-2.5 rounded-full bg-[#1A73E8]/10 hover:bg-[#1A73E8]/15 text-[#1A73E8] dark:text-[#60A5FA] font-semibold text-sm flex items-center justify-center gap-1.5 active:scale-[0.97] transition"
                >
                  <TrendingUp size={16} strokeWidth={2.4} className="shrink-0" />
                  <span className="truncate">Inversión</span>
                </button>
              </div>
            </section>

            {/* 1b. Resumen Diario IA (Galaxy AI / One UI 9.5) */}
            <DailyAIBriefing onOpenChat={openAIChat} />

            {/* 2. Dinero en Transito y Apartados */}
            {showReceivables && (
              <section className="app-card p-5 space-y-4" aria-labelledby="por-recibir-titulo">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h2 id="por-recibir-titulo" className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      Dinero en tránsito y apartados
                    </h2>
                    <p className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {formatCurrency(totalPorRecibir)}
                    </p>
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 tabular-nums">
                    {allPendingTransactions.length + pendingSeparados.length} pendiente{allPendingTransactions.length + pendingSeparados.length === 1 ? '' : 's'}
                  </span>
                </div>

                {/* Pagos pendientes de pasarelas */}
                {allPendingTransactions.length > 0 && (
                  <ul className="space-y-2">
                    {allPendingTransactions.map((tx: any) => {
                      let estDateStr: string | null = null;
                      if (tx.estimatedDisbursementDate) {
                        const d = tx.estimatedDisbursementDate.toDate
                          ? tx.estimatedDisbursementDate.toDate()
                          : new Date(tx.estimatedDisbursementDate.seconds ? tx.estimatedDisbursementDate.seconds * 1000 : tx.estimatedDisbursementDate);
                        if (!isNaN(d.getTime())) {
                          estDateStr = d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' });
                        }
                      }

                      const method = (tx.paymentMethod || '').toLowerCase();
                      const methodLabel =
                        method === 'addi' ? 'Addi' :
                        method === 'sistecredito' ? 'Sistecrédito' :
                        method === 'tarjeta' ? 'Tarjeta' : 'Pasarela';

                      const isLiquidating = liquidatingId === tx.id;
                      const netValue = tx.netAmount ?? tx.amount ?? 0;

                      return (
                        <li key={tx.id} className="rounded-2xl bg-[#EEF2F6]/80 dark:bg-[#1F1F23] px-3.5 py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold text-[#1A73E8] dark:text-[#60A5FA]">{methodLabel}</span>
                              {estDateStr && (
                                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                                  · Est. {estDateStr}
                                </span>
                              )}
                            </div>
                            <p className="text-sm font-medium text-slate-800 dark:text-zinc-200 truncate">
                              {tx.description || `Venta ${formatToColombiaDate(tx.date)}`}
                            </p>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              +{formatCurrency(netValue)}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => handleMarcarComoRecibido(tx, e)}
                              disabled={isLiquidating}
                              className="h-9 px-3 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1 active:scale-95 transition"
                            >
                              {isLiquidating ? (
                                <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                              ) : (
                                <>
                                  <Check size={14} strokeWidth={2.8} />
                                  <span>Recibido</span>
                                </>
                              )}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {/* Apartados pendientes */}
                {!sepLoading && pendingSeparados.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      <Package size={14} className="text-emerald-600 dark:text-emerald-400" />
                      <span>Apartados</span>
                    </div>
                    <ul className="space-y-2">
                      {pendingSeparados.map(sep => {
                        const falta = sep.valorTotal - sep.totalAbonado;
                        const progress = Math.min(100, Math.max(0, (sep.totalAbonado / sep.valorTotal) * 100));

                        return (
                          <li key={sep.id} className="rounded-2xl bg-[#EEF2F6]/80 dark:bg-[#1F1F23] p-3.5 space-y-2.5">
                            <div className="flex items-center gap-3">
                              {sep.fotoUrl ? (
                                <img src={sep.fotoUrl} alt={sep.cliente} className="w-10 h-10 rounded-xl object-cover shrink-0" />
                              ) : (
                                <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#141416] flex items-center justify-center text-slate-400 shrink-0">
                                  <Package size={18} />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{sep.cliente}</p>
                                <p className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                                  Abonado {formatCurrency(sep.totalAbonado)} · Falta <b className="text-slate-700 dark:text-zinc-200">{formatCurrency(falta)}</b>
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setSelectedEditingSeparado(sep)}
                                className="w-9 h-9 flex items-center justify-center rounded-full text-slate-500 hover:text-[#1A73E8] hover:bg-white dark:hover:bg-[#141416] shrink-0 active:scale-90 transition"
                                aria-label={`Editar apartado de ${sep.cliente}`}
                              >
                                <Edit2 size={15} />
                              </button>
                            </div>

                            <div className="w-full bg-slate-200/80 dark:bg-zinc-800 rounded-full h-1.5 overflow-hidden">
                              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${progress}%` }} />
                            </div>

                            {abonoModalId === sep.id ? (
                              <div className="flex items-center gap-2 pt-0.5">
                                <div className="relative flex-1">
                                  <DollarSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-600" />
                                  <input
                                    type="number"
                                    inputMode="numeric"
                                    autoFocus
                                    value={abonoMonto}
                                    onChange={e => setAbonoMonto(e.target.value)}
                                    placeholder="Monto abono"
                                    className="w-full h-10 pl-8 pr-3 text-sm font-semibold tabular-nums bg-white dark:bg-[#141416] text-slate-900 dark:text-white rounded-xl outline-none focus:ring-2 focus:ring-emerald-500/30"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleAbonoSubmit(sep)}
                                  disabled={isAbonando || !abonoMonto}
                                  className="h-10 px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold disabled:opacity-50"
                                >
                                  {isAbonando ? '...' : 'Abonar'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { setAbonoModalId(null); setAbonoMonto(''); }}
                                  className="w-10 h-10 flex items-center justify-center rounded-xl bg-white dark:bg-[#141416] text-slate-500"
                                  aria-label="Cancelar"
                                >
                                  <X size={16} />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setAbonoModalId(sep.id)}
                                className="w-full h-9 rounded-xl bg-white dark:bg-[#141416] text-emerald-600 dark:text-emerald-400 font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 active:scale-[0.98] transition"
                              >
                                <Plus size={14} strokeWidth={2.5} />
                                Añadir abono
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {/* 3. Evolucion Diaria (Area Chart) */}
            <section className="app-card p-5" aria-labelledby="grafico-evolucion">
              <div className="flex items-baseline justify-between gap-2 mb-3">
                <div>
                  <h2 id="grafico-evolucion" className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    Flujo diario
                  </h2>
                  <p className="text-sm font-medium text-slate-600 dark:text-zinc-400">Toca un día para ver detalle</p>
                </div>
              </div>
              <div className="h-[200px] w-full cursor-pointer -ml-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailyEvolutionData} margin={{ top: 6, right: 6, left: 0, bottom: 0 }} onClick={handleBarClick}>
                    <defs>
                      <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#1A73E8" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#1A73E8" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.2)" />
                    <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11, fontWeight: 500 }} dy={6} minTickGap={24} />
                    <YAxis axisLine={false} tickLine={false} width={40} tick={{ fill: '#64748b', fontSize: 11, fontWeight: 500 }} tickFormatter={(val) => Math.abs(val) >= 1000 ? `${(val / 1000).toFixed(0)}k` : val} />
                    <RechartsTooltip
                      cursor={{ stroke: 'rgba(26, 115, 232, 0.25)', strokeWidth: 2, strokeDasharray: '4 4' }}
                      contentStyle={chartTooltipStyle}
                      formatter={(value: any) => [formatCurrency(Number(value)), 'Neto']}
                      labelStyle={{ fontWeight: 600, color: '#93c5fd', marginBottom: '2px' }}
                    />
                    <Area type="monotone" dataKey="Balance" stroke="#1A73E8" strokeWidth={2.5} fillOpacity={1} fill="url(#colorBalance)" isAnimationActive animationDuration={700} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* 4. Mejores dias de venta */}
            <section className="app-card p-5" aria-labelledby="grafico-dias">
              <h2 id="grafico-dias" className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-3">
                Ventas por día de la semana
              </h2>
              <div className="h-[190px] w-full -ml-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weekdaysChart} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.2)" />
                    <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11, fontWeight: 500 }} dy={6} tickFormatter={(v: string) => v.slice(0, 3)} />
                    <YAxis axisLine={false} tickLine={false} width={40} tick={{ fill: '#64748b', fontSize: 11, fontWeight: 500 }} tickFormatter={(val) => val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val} />
                    <RechartsTooltip
                      cursor={{ fill: 'rgba(5, 150, 105, 0.06)' }}
                      contentStyle={chartTooltipStyle}
                      formatter={(value: any) => formatCurrency(Number(value))}
                      labelStyle={{ fontWeight: 600, color: '#6ee7b7', marginBottom: '2px' }}
                    />
                    <Bar dataKey="Income" name="Ventas" radius={[6, 6, 0, 0]} maxBarSize={28} isAnimationActive animationDuration={700}>
                      {weekdaysChart.map((entry, index) => {
                        const maxIncome = Math.max(...weekdaysChart.map(d => d.Income));
                        const isBest = entry.Income === maxIncome && entry.Income > 0;
                        return <Cell key={`cell-${index}`} fill="#059669" fillOpacity={isBest ? 1 : 0.45} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* ───────────── COLUMNA LATERAL (BENTO DERECHA) ───────────── */}
          <div className="lg:col-span-5 space-y-4 min-w-0">

            {/* 5. Gastos Fijos del Mes (Acordeon compacto) */}
            <section className="app-card overflow-hidden" aria-labelledby="pagos-fijos-titulo">
              <button
                type="button"
                onClick={() => setIsAccordionOpen(!isAccordionOpen)}
                aria-expanded={isAccordionOpen}
                className="w-full text-left p-5 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 id="pagos-fijos-titulo" className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      Gastos fijos del mes
                    </h2>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatCurrency(metrics.fixedPaidMonth)}
                      </span>
                      <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                        / {formatCurrency(metrics.fixedBudget)} ({paidFixedCount}/{recurringExpenses.length})
                      </span>
                    </div>
                  </div>
                  <span className="w-9 h-9 rounded-full bg-[#EEF2F6] dark:bg-[#1F1F23] flex items-center justify-center text-slate-500 dark:text-zinc-400 shrink-0">
                    {isAccordionOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </span>
                </div>

                <div className="mt-3 w-full bg-[#EEF2F6] dark:bg-[#1F1F23] rounded-full h-2 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full bg-[#1A73E8]"
                    initial={{ width: 0 }}
                    animate={{ width: `${recurringExpenses.length > 0 ? (paidFixedCount / recurringExpenses.length) * 100 : 0}%` }}
                    transition={{ duration: 0.5, ease: 'easeOut' }}
                  />
                </div>
              </button>

              <AnimatePresence initial={false}>
                {isAccordionOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22 }}
                    className="overflow-hidden"
                  >
                    <div className="px-5 pb-4 pt-1 border-t border-slate-100 dark:border-white/[0.06]">
                      {recurringExpenses.length === 0 ? (
                        <p className="py-3 text-sm text-slate-500 dark:text-zinc-400">No hay gastos fijos configurados.</p>
                      ) : (
                        <ul className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                          {recurringExpenses.map(expense => {
                            const isPaid = isExpensePaidThisMonth(expense);
                            const isPaying = payingId === expense.id;
                            return (
                              <li key={expense.id} className="py-2.5 flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => handlePayExpense(expense)}
                                  disabled={isPaid || Boolean(payingId)}
                                  aria-pressed={isPaid}
                                  aria-label={isPaid ? `${expense.titulo} pagado` : `Pagar ${expense.titulo}`}
                                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 active:scale-90 transition ${
                                    isPaid
                                      ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                                      : 'bg-[#EEF2F6] dark:bg-[#1F1F23] border-transparent text-transparent hover:border-[#1A73E8]'
                                  }`}
                                >
                                  {isPaying ? (
                                    <span className="w-4 h-4 border-2 border-[#1A73E8] border-t-transparent rounded-full animate-spin" />
                                  ) : (
                                    <CheckCircle2 size={18} strokeWidth={2.4} className={isPaid ? '' : 'opacity-0'} />
                                  )}
                                </button>

                                <div className="min-w-0 flex-1">
                                  <p className={`text-sm font-semibold truncate ${isPaid ? 'text-slate-400 dark:text-zinc-500 line-through' : 'text-slate-900 dark:text-white'}`}>
                                    {expense.titulo}
                                  </p>
                                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                                    {isPaid
                                      ? 'Pagado'
                                      : !expense.isRecurring && expense.totalInstallments
                                      ? `Cuota ${Math.min(expense.totalInstallments, (expense.paidInstallments || 0) + 1)}/${expense.totalInstallments}`
                                      : expense.isRecurring ? 'Mensual' : 'Deuda'}
                                  </p>
                                </div>
                                <span className={`text-sm font-bold tabular-nums whitespace-nowrap ${isPaid ? 'text-slate-400 dark:text-zinc-500' : 'text-slate-900 dark:text-white'}`}>
                                  {formatCurrency(expense.monto)}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      <button
                        type="button"
                        onClick={() => navigate('/recurring')}
                        className="mt-2 w-full h-10 rounded-full bg-[#EEF2F6] dark:bg-[#1F1F23] text-xs font-semibold text-[#1A73E8] dark:text-[#60A5FA] hover:opacity-90 active:scale-[0.98] transition"
                      >
                        Gestionar gastos fijos
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>

            {/* 6. Top Categorias (Pie) */}
            <section className="app-card p-5" aria-labelledby="grafico-categorias">
              <h2 id="grafico-categorias" className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-2">
                Ingresos por categoría
              </h2>
              <div className="h-[240px] w-full relative">
                {pieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="44%"
                        innerRadius={50}
                        outerRadius={72}
                        paddingAngle={4}
                        dataKey="value"
                        stroke="none"
                        isAnimationActive
                        animationDuration={700}
                      >
                        {pieData.map((_entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <RechartsTooltip
                        formatter={(value: any) => {
                          const total = pieData.reduce((sum, item) => sum + item.value, 0);
                          const percentage = ((Number(value) / total) * 100).toFixed(1);
                          return [`${formatCurrency(Number(value))} (${percentage}%)`];
                        }}
                        contentStyle={chartTooltipStyle}
                        itemStyle={{ fontWeight: 600, color: '#fff' }}
                      />
                      <Legend
                        verticalAlign="bottom"
                        layout="horizontal"
                        align="center"
                        iconType="circle"
                        iconSize={8}
                        wrapperStyle={{ fontSize: isDesktop ? '12px' : '11px', fontWeight: 500, color: '#64748b' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-center px-4 text-sm font-medium text-slate-500 dark:text-zinc-400 bg-[#EEF2F6]/60 dark:bg-[#1F1F23] rounded-2xl">
                    Sin ingresos en este período
                  </div>
                )}
              </div>
            </section>

            {/* 7. Metas y deudas cercanas */}
            <section className="app-card p-5" aria-labelledby="metas-titulo">
              <div className="flex items-center justify-between mb-3">
                <h2 id="metas-titulo" className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  Metas y deudas
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/obligations')}
                  className="text-xs font-semibold text-[#1A73E8] dark:text-[#60A5FA] hover:underline"
                >
                  Ver todas
                </button>
              </div>

              {topUrgentObs.length === 0 ? (
                <div className="rounded-2xl bg-[#EEF2F6]/70 dark:bg-[#1F1F23] p-4 text-center">
                  <p className="text-sm font-medium text-slate-500 dark:text-zinc-400 mb-2.5">Sin metas pendientes.</p>
                  <button
                    type="button"
                    onClick={() => navigate('/obligations')}
                    className="h-9 px-4 rounded-full bg-[#1A73E8] text-white font-semibold text-xs active:scale-95 transition"
                  >
                    + Crear meta
                  </button>
                </div>
              ) : (
                <ul className="space-y-2">
                  {topUrgentObs.map(ob => {
                    const isUrgent = ob.daysRemaining <= 5;
                    return (
                      <li key={ob.id}>
                        <button
                          type="button"
                          onClick={() => navigate('/obligations')}
                          className="w-full text-left p-3 rounded-2xl bg-[#EEF2F6]/70 dark:bg-[#1F1F23] hover:bg-[#EEF2F6] dark:hover:bg-zinc-800/80 active:scale-[0.98] transition"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                isUrgent ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400' : 'bg-[#1A73E8]/12 text-[#1A73E8] dark:text-[#60A5FA]'
                              }`}>
                                <Target size={16} />
                              </span>
                              <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">{ob.titulo}</span>
                            </span>
                            <span className={`text-xs font-semibold whitespace-nowrap ${
                              isUrgent ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-zinc-400'
                            }`}>
                              {ob.daysRemaining === 0 ? 'Hoy' : `${ob.daysRemaining}d`}
                            </span>
                          </div>
                          <div className="mt-2 flex items-center gap-2.5">
                            <div className="flex-1 bg-slate-200/80 dark:bg-zinc-800 rounded-full h-1.5 overflow-hidden">
                              <div className={`h-full rounded-full ${ob.isGoodTrend ? 'bg-emerald-500' : 'bg-[#1A73E8]'}`} style={{ width: `${ob.progress}%` }} />
                            </div>
                            <span className="text-xs font-bold text-slate-700 dark:text-zinc-300 tabular-nums">{ob.progress.toFixed(0)}%</span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* 8. ROI de Negocio */}
            {currentProfile?.type === 'Business' && roiData.length > 0 && (
              <section className="app-card p-5" aria-labelledby="roi-titulo">
                <div className="flex items-center justify-between mb-3">
                  <h2 id="roi-titulo" className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    Retorno de inversión (ROI)
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigate('/investments')}
                    className="text-xs font-semibold text-[#1A73E8] dark:text-[#60A5FA] hover:underline"
                  >
                    Ver todas
                  </button>
                </div>
                <ul className="space-y-2.5">
                  {roiData.map(inv => (
                    <li key={inv.id} className="rounded-2xl bg-[#EEF2F6]/70 dark:bg-[#1F1F23] p-3.5">
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <div className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {inv.description || 'Capital base'}
                          </span>
                          {(inv.isCapitalRecovered || inv.hasAiAutoAssigned) && (
                            <div className="flex flex-wrap items-center gap-1 mt-1">
                              {inv.isCapitalRecovered && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
                                  Capital recuperado
                                </span>
                              )}
                              {inv.hasAiAutoAssigned && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#1A73E8]/10 text-[#1A73E8] dark:text-[#60A5FA] inline-flex items-center gap-0.5">
                                  <Sparkles size={9} />
                                  IA: Auto-asignado
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <span className={`text-xs font-bold tabular-nums mr-1.5 ${
                            inv.isCapitalRecovered ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#1A73E8] dark:text-[#60A5FA]'
                          }`}>
                            {inv.percentage}%
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedEditingInvestment(inv)}
                            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-[#1A73E8] hover:bg-white dark:hover:bg-[#141416] active:scale-90 transition"
                            title="Editar inversión"
                            aria-label="Editar inversión"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCompleteInvestment(inv)}
                            className="w-7 h-7 rounded-full flex items-center justify-center text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/12 active:scale-90 transition"
                            title="Completar manualmente"
                            aria-label="Completar manualmente"
                          >
                            <CheckCircle2 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteInvestment(inv)}
                            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 active:scale-90 transition"
                            title="Eliminar inversión"
                            aria-label="Eliminar inversión"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                      <div className="w-full bg-slate-200/80 dark:bg-zinc-800 rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${inv.isCapitalRecovered ? 'bg-emerald-500' : 'bg-[#1A73E8]'}`}
                          style={{ width: `${Math.min(inv.percentageNum, 100)}%` }}
                        />
                      </div>
                      <div className="mt-2 flex justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                        <span>Inv. <b className="text-slate-800 dark:text-zinc-200">{formatCurrency(inv.amount)}</b></span>
                        <span>Ret. <b className="text-emerald-600 dark:text-emerald-400">{formatCurrency(inv.recovered)}</b></span>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </motion.div>
      )}
    </div>

    {/* Drill-down: Movimientos del dia */}
    <AnimatePresence>
      {selectedDayObj && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setSelectedDayObj(null)}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px] cursor-pointer"
          />
          <motion.div
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
            role="dialog"
            aria-modal="true"
            aria-label="Movimientos del día"
            className="bg-white dark:bg-[#141416] w-full max-w-md rounded-t-[28px] sm:rounded-[28px] shadow-2xl relative overflow-hidden z-10 max-h-[82vh] flex flex-col border border-slate-200/70 dark:border-white/[0.08]"
          >
            <div className="p-5 flex-1 overflow-y-auto custom-scrollbar">
              <div className="flex justify-between items-start gap-3 mb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Movimientos del día</h3>
                  <p className="text-xs font-medium text-slate-500 dark:text-zinc-400 capitalize mt-0.5">
                    {selectedDayObj?.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Bogota' })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDayObj(null)}
                  className="w-9 h-9 flex items-center justify-center bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-500 dark:text-zinc-300 rounded-full shrink-0 active:scale-90 transition"
                  aria-label="Cerrar"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-2">
                {selectedDayTransactions.length === 0 ? (
                  <div className="bg-[#EEF2F6]/60 dark:bg-[#1F1F23] rounded-2xl p-6 text-center">
                    <p className="text-sm font-medium text-slate-500 dark:text-zinc-400">No hay movimientos este día.</p>
                  </div>
                ) : (
                  selectedDayTransactions.map(tx => {
                    const isIncome = tx.type === 'ingreso';
                    const isInvestment = tx.type === 'inversion';
                    const color = isIncome ? 'text-emerald-600 dark:text-emerald-400' : isInvestment ? 'text-[#1A73E8] dark:text-[#60A5FA]' : 'text-rose-600 dark:text-rose-400';
                    const bg = isIncome ? 'bg-emerald-500/10' : isInvestment ? 'bg-[#1A73E8]/10' : 'bg-rose-500/10';

                    return (
                      <div key={tx.id} className="flex justify-between items-center gap-3 p-3 rounded-2xl bg-[#EEF2F6]/60 dark:bg-[#1F1F23]">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${bg} ${color}`}>
                            {isIncome ? <ArrowUpRight size={18} /> : isInvestment ? <TrendingUp size={18} /> : <ArrowDownRight size={18} />}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{tx.description || catMap[tx.categoryId] || 'General'}</p>
                            <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1 truncate">
                              <Tag size={11} />{catMap[tx.categoryId] || 'Sin categoría'}
                            </p>
                          </div>
                        </div>
                        <span className={`text-sm font-bold tabular-nums whitespace-nowrap ${color}`}>
                          {isIncome ? '+' : '-'}{formatCurrency(tx.amount)}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>

    {/* Editar apartado */}
    <EditApartadoModal
      separado={selectedEditingSeparado}
      isOpen={Boolean(selectedEditingSeparado)}
      onClose={() => setSelectedEditingSeparado(null)}
    />

    {/* Editar inversión */}
    <EditInvestmentModal
      investment={selectedEditingInvestment}
      isOpen={Boolean(selectedEditingInvestment)}
      onClose={() => setSelectedEditingInvestment(null)}
    />
    </>
  );
};
