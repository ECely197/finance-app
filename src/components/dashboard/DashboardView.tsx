import { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { useAppStore } from '../../store/useAppStore';
import { useDashboardData } from '../../hooks/useDashboardData';
import { useObligationsData } from '../../hooks/useObligationsData';
import { useRecurringExpenses } from '../../hooks/useRecurringExpenses';
import { useSeparadosData } from '../../hooks/useSeparadosData';
import { createTransaction, updateSeparado, payRecurringExpense, toggleTransactionStatus } from '../../lib/firestore';
import { useNavigate } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Target, Package, Plus, Minus, TrendingUp, DollarSign, X, Tag, ChevronDown, ChevronUp, CheckCircle2, Edit2, Check } from 'lucide-react';
import { MiniCalendar } from '../ui/MiniCalendar';
import { EditApartadoModal } from '../transactions/EditApartadoModal';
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
  const { user, currentProfile, openTransactionModal } = useAppStore();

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

  const [isDesktop, setIsDesktop] = useState(window.innerWidth >= 1024);
  const [isAccordionOpen, setIsAccordionOpen] = useState(true);
  const [liquidatingId, setLiquidatingId] = useState<string | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);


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

  // ROI Logic
  const roiData = useMemo(() => {
     if (currentProfile?.type !== 'Business') return [];
     
     const rangeStart = new Date(startStr);
     const rangeEnd = new Date(endStr);
     
     const rangeInvs = investments.filter(inv => {
        const d = inv.date?.toDate ? inv.date.toDate() : new Date(inv.date.seconds * 1000);
        return d >= rangeStart && d <= rangeEnd;
     });

     return rangeInvs.map(inv => {
        const recovered = linkedIncomes
           .filter(inc => inc.inversionIdRelacionada === inv.id)
           .reduce((sum, inc) => sum + inc.amount, 0);
        
        return {
           ...inv,
           recovered,
           percentage: Math.min((recovered / inv.amount) * 100, 100).toFixed(1)
        };
     }).sort((a,b) => Number(b.percentage) - Number(a.percentage));
  }, [investments, linkedIncomes, currentProfile, startStr, endStr]);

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

  // Un pago fijo se considera pagado si hay un gasto fijo con su titulo en el mes actual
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

  const chartTooltipStyle = { borderRadius: '1rem', border: 'none', backgroundColor: '#111827', color: '#fff', boxShadow: '0 8px 24px rgba(0,0,0,0.25)' };
  const sectionTitle = 'text-xl font-extrabold text-[#111827] dark:text-white tracking-tight';
  const sectionHint = 'text-base text-[#4B5563] dark:text-zinc-400 mt-0.5';

  return (
    <>
    <div className="w-full pb-8">

      {/* Encabezado */}
      <div className="pt-1 pb-5">
        <p className="text-base font-semibold text-[#4B5563] dark:text-zinc-400">{currentProfile?.name || 'SofiLu'}</p>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#111827] dark:text-white tracking-tight">Tu dinero de un vistazo</h1>
      </div>

      {loading || obsLoading ? (
        <div className="flex justify-center items-center h-64 w-full" role="status" aria-live="polite">
          <div className="flex flex-col items-center gap-4">
            <div className="w-12 h-12 border-4 border-slate-200 border-t-[#2563EB] rounded-full animate-spin" />
            <p className="text-base font-semibold text-[#4B5563]">Cargando tu información...</p>
          </div>
        </div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="w-full space-y-6 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start"
        >
          {/* ───────────── COLUMNA PRINCIPAL ───────────── */}
          <div className="space-y-6 min-w-0">

            {/* Selector de periodo (siempre visible, sin menus escondidos) */}
            <div>
              <p className="text-base font-semibold text-[#4B5563] dark:text-zinc-400 mb-2">Ver el dinero de:</p>
              <div className="flex flex-wrap gap-2">
                {RANGE_OPTIONS.map(opt => {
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

            {/* 1. Saldo disponible + botones rapidos */}
            <section className="app-card p-5 sm:p-7" aria-labelledby="saldo-titulo">
              <p id="saldo-titulo" className="text-lg font-semibold text-[#4B5563] dark:text-zinc-400">Dinero disponible hoy</p>
              <p className={`mt-1 text-5xl max-[360px]:text-4xl font-extrabold tracking-tight break-words ${metrics.balance < 0 ? 'text-[#DC2626]' : 'text-[#111827] dark:text-white'}`}>
                {formatCurrency(metrics.balance)}
              </p>

              <div className="mt-4 flex flex-col min-[400px]:flex-row min-[400px]:items-center justify-between gap-1 min-[400px]:gap-3 rounded-2xl bg-[#F6F7F9] dark:bg-zinc-900 px-4 py-3">
                <span className="text-base text-[#4B5563] dark:text-zinc-300">Disponible después de gastos fijos</span>
                <span className={`text-xl font-bold ${metrics.projectedBalance < 0 ? 'text-[#DC2626]' : 'text-[#111827] dark:text-white'}`}>
                  {formatCurrency(metrics.projectedBalance)}
                </span>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-base">
                <div>
                  <dt className="text-[#4B5563] dark:text-zinc-400">Entró</dt>
                  <dd className="text-lg font-bold text-[#059669] dark:text-emerald-400">+{formatCurrency(metrics.income)}</dd>
                </div>
                <div>
                  <dt className="text-[#4B5563] dark:text-zinc-400">Gastos</dt>
                  <dd className="text-lg font-bold text-[#DC2626] dark:text-red-400">-{formatCurrency(totalGastos)}</dd>
                </div>
                {metrics.investmentsTotal > 0 && (
                  <div className="col-span-2">
                    <dt className="text-[#4B5563] dark:text-zinc-400">Invertido</dt>
                    <dd className="text-lg font-bold text-[#2563EB] dark:text-blue-400">-{formatCurrency(metrics.investmentsTotal)}</dd>
                  </div>
                )}
              </dl>

              <div className="mt-6 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => openTransactionModal({ type: 'ingreso' })}
                  className="min-h-[64px] px-2 rounded-[20px] bg-[#059669] hover:bg-[#047857] text-white font-bold text-lg leading-tight text-center flex items-center justify-center gap-2 active:scale-[0.97] transition"
                >
                  <Plus size={24} strokeWidth={3} className="shrink-0" />
                  <span>Registrar Venta</span>
                </button>
                <button
                  type="button"
                  onClick={() => openTransactionModal({ type: 'gasto_variable' })}
                  className="min-h-[64px] px-2 rounded-[20px] bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-lg leading-tight text-center flex items-center justify-center gap-2 active:scale-[0.97] transition"
                >
                  <Minus size={24} strokeWidth={3} className="shrink-0" />
                  <span>Registrar Gasto</span>
                </button>
                <button
                  type="button"
                  onClick={() => openTransactionModal({ type: 'inversion' })}
                  className="col-span-2 min-h-[56px] px-4 rounded-[20px] border-2 border-[#2563EB] text-[#2563EB] dark:text-blue-400 font-bold text-lg flex items-center justify-center gap-2 active:scale-[0.97] transition"
                >
                  <TrendingUp size={22} strokeWidth={2.6} className="shrink-0" />
                  <span>Registrar Inversión</span>
                </button>
              </div>
            </section>

            {/* 2. Dinero por recibir */}
            {showReceivables && (
              <section className="app-card p-5 sm:p-6" aria-labelledby="por-recibir-titulo">
                <h2 id="por-recibir-titulo" className={sectionTitle}>Dinero por recibir</h2>
                <p className="mt-2 text-4xl max-[360px]:text-3xl font-extrabold tracking-tight text-[#111827] dark:text-white break-words">
                  {formatCurrency(totalPorRecibir)}
                </p>
                <p className={sectionHint}>
                  {totalTransitAmount > 0 && <>En pagos de Addi, Sistecrédito o tarjeta: {formatCurrency(totalTransitAmount)}. </>}
                  {totalApartadosFalta > 0 && <>Falta por cobrar de apartados: {formatCurrency(totalApartadosFalta)}.</>}
                </p>

                {/* Pagos pendientes de pasarelas */}
                {allPendingTransactions.length > 0 && (
                  <ul className="mt-5 space-y-3">
                    {allPendingTransactions.map((tx: any) => {
                      let estDateStr: string | null = null;
                      if (tx.estimatedDisbursementDate) {
                        const d = tx.estimatedDisbursementDate.toDate
                          ? tx.estimatedDisbursementDate.toDate()
                          : new Date(tx.estimatedDisbursementDate.seconds ? tx.estimatedDisbursementDate.seconds * 1000 : tx.estimatedDisbursementDate);
                        if (!isNaN(d.getTime())) {
                          estDateStr = d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Bogota' });
                        }
                      }

                      const method = (tx.paymentMethod || '').toLowerCase();
                      const methodLabel =
                        method === 'addi' ? 'Addi' :
                        method === 'sistecredito' ? 'Sistecrédito' :
                        method === 'tarjeta' ? 'Tarjeta' : 'Pasarela de pago';

                      const isLiquidating = liquidatingId === tx.id;
                      const netValue = tx.netAmount ?? tx.amount ?? 0;

                      return (
                        <li key={tx.id} className="rounded-[22px] border border-slate-200 dark:border-white/10 bg-[#F6F7F9] dark:bg-zinc-900 p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-lg font-bold text-[#111827] dark:text-white">{methodLabel}</p>
                              <p className="text-base text-[#4B5563] dark:text-zinc-400 truncate">
                                {tx.description || `Venta del ${formatToColombiaDate(tx.date)}`}
                              </p>
                              {estDateStr && (
                                <p className="text-base text-[#4B5563] dark:text-zinc-400">Llega aprox. el {estDateStr}</p>
                              )}
                            </div>
                            <p className="text-xl font-extrabold text-[#059669] dark:text-emerald-400 whitespace-nowrap">+{formatCurrency(netValue)}</p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => handleMarcarComoRecibido(tx, e)}
                            disabled={isLiquidating}
                            className="mt-3 w-full min-h-[56px] rounded-[18px] bg-[#059669] hover:bg-[#047857] disabled:bg-slate-300 text-white font-bold text-lg flex items-center justify-center gap-2 active:scale-[0.98] transition"
                          >
                            {isLiquidating ? (
                              <span className="w-6 h-6 border-[3px] border-white/40 border-t-white rounded-full animate-spin" />
                            ) : (
                              <>
                                <Check size={24} strokeWidth={3} />
                                Ya me pagaron ✓
                              </>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {/* Apartados pendientes */}
                {!sepLoading && pendingSeparados.length > 0 && (
                  <div className="mt-6">
                    <h3 className="text-lg font-bold text-[#111827] dark:text-white flex items-center gap-2">
                      <Package size={22} className="text-[#059669]" />
                      Apartados de clientes
                    </h3>
                    <ul className="mt-3 space-y-3">
                      {pendingSeparados.map(sep => {
                        const falta = sep.valorTotal - sep.totalAbonado;
                        const progress = Math.min(100, Math.max(0, (sep.totalAbonado / sep.valorTotal) * 100));

                        return (
                          <li key={sep.id} className="rounded-[22px] border border-slate-200 dark:border-white/10 bg-[#F6F7F9] dark:bg-zinc-900 p-4">
                            <div className="flex items-start gap-3">
                              {sep.fotoUrl ? (
                                <img src={sep.fotoUrl} alt={sep.cliente} className="w-16 h-16 rounded-2xl object-cover shrink-0 border border-slate-200" />
                              ) : (
                                <div className="w-16 h-16 rounded-2xl bg-white dark:bg-zinc-800 border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-400 shrink-0">
                                  <Package size={26} />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-lg font-bold text-[#111827] dark:text-white truncate">{sep.cliente}</p>
                                <p className="text-base text-[#4B5563] dark:text-zinc-400">Total: {formatCurrency(sep.valorTotal)}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setSelectedEditingSeparado(sep)}
                                className="w-12 h-12 flex items-center justify-center rounded-full text-[#4B5563] dark:text-zinc-400 hover:bg-white dark:hover:bg-zinc-800 shrink-0 active:scale-90 transition"
                                aria-label={`Editar apartado de ${sep.cliente}`}
                              >
                                <Edit2 size={20} />
                              </button>
                            </div>

                            <div className="mt-3">
                              <div className="flex justify-between gap-2 text-base font-semibold mb-1.5">
                                <span className="text-[#059669] dark:text-emerald-400">Pagó {formatCurrency(sep.totalAbonado)}</span>
                                <span className="text-[#4B5563] dark:text-zinc-400">Falta {formatCurrency(falta)}</span>
                              </div>
                              <div className="w-full bg-slate-200 dark:bg-zinc-700 rounded-full h-3 overflow-hidden">
                                <div className="h-full rounded-full bg-[#059669]" style={{ width: `${progress}%` }} />
                              </div>
                            </div>

                            <div className="mt-3">
                              {abonoModalId === sep.id ? (
                                <div className="space-y-3">
                                  <div className="relative">
                                    <span className="absolute inset-y-0 left-4 flex items-center text-lg font-bold text-[#059669]">
                                      <DollarSign size={20} />
                                    </span>
                                    <input
                                      type="number"
                                      inputMode="numeric"
                                      autoFocus
                                      value={abonoMonto}
                                      onChange={e => setAbonoMonto(e.target.value)}
                                      placeholder="¿Cuánto abonó?"
                                      aria-label="Monto del abono"
                                      className="w-full min-h-[56px] pl-11 pr-4 text-lg font-bold bg-white dark:bg-[#161618] text-[#111827] dark:text-white border border-slate-300 dark:border-white/15 rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#059669]/40"
                                    />
                                  </div>
                                  <div className="grid grid-cols-2 gap-3">
                                    <button
                                      type="button"
                                      onClick={() => { setAbonoModalId(null); setAbonoMonto(''); }}
                                      className="min-h-[52px] rounded-2xl border-2 border-slate-300 dark:border-white/15 text-base font-semibold text-[#111827] dark:text-zinc-200 active:scale-95 transition"
                                    >
                                      Cancelar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleAbonoSubmit(sep)}
                                      disabled={isAbonando || !abonoMonto}
                                      className="min-h-[52px] rounded-2xl bg-[#059669] text-white text-base font-bold disabled:opacity-50 active:scale-95 transition"
                                    >
                                      {isAbonando ? 'Guardando...' : 'Guardar abono'}
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setAbonoModalId(sep.id)}
                                  className="w-full min-h-[52px] rounded-2xl border-2 border-[#059669] text-[#059669] dark:text-emerald-400 font-bold text-base flex items-center justify-center gap-2 active:scale-[0.98] transition"
                                >
                                  <Plus size={20} strokeWidth={3} />
                                  Añadir abono
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {/* 3. Pagos fijos del mes (acordeon) */}
            <section className="app-card overflow-hidden" aria-labelledby="pagos-fijos-titulo">
              <button
                type="button"
                onClick={() => setIsAccordionOpen(!isAccordionOpen)}
                aria-expanded={isAccordionOpen}
                className="w-full text-left p-5 sm:p-6 active:bg-slate-50 dark:active:bg-zinc-900 transition"
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 id="pagos-fijos-titulo" className={sectionTitle}>Pagos fijos del mes</h2>
                  <span className="w-11 h-11 rounded-full bg-slate-100 dark:bg-zinc-800 flex items-center justify-center text-[#4B5563] dark:text-zinc-300 shrink-0">
                    {isAccordionOpen ? <ChevronUp size={24} strokeWidth={2.6} /> : <ChevronDown size={24} strokeWidth={2.6} />}
                  </span>
                </div>
                <p className="mt-1 text-lg font-semibold text-[#111827] dark:text-white">
                  {recurringExpenses.length === 0
                    ? 'No tienes pagos fijos configurados'
                    : `${paidFixedCount} de ${recurringExpenses.length} pagados`}
                </p>
                {metrics.fixedUnpaidMonth > 0 && (
                  <p className="text-base text-[#DC2626] dark:text-red-400 font-semibold">Faltan por pagar: {formatCurrency(metrics.fixedUnpaidMonth)}</p>
                )}
                <div className="mt-3 w-full bg-slate-200 dark:bg-zinc-700 rounded-full h-3 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full bg-[#2563EB]"
                    initial={{ width: 0 }}
                    animate={{ width: `${recurringExpenses.length > 0 ? (paidFixedCount / recurringExpenses.length) * 100 : 0}%` }}
                    transition={{ duration: 0.6, ease: 'easeOut' }}
                  />
                </div>
              </button>

              <AnimatePresence initial={false}>
                {isAccordionOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="overflow-hidden"
                  >
                    <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-1 border-t border-slate-100 dark:border-white/[0.08]">
                      {recurringExpenses.length === 0 ? (
                        <p className="py-4 text-base text-[#4B5563] dark:text-zinc-400">Cuando agregues pagos fijos (arriendo, servicios, cuotas) aparecerán aquí para marcarlos como pagados.</p>
                      ) : (
                        <ul className="divide-y divide-slate-100 dark:divide-white/[0.08]">
                          {recurringExpenses.map(expense => {
                            const isPaid = isExpensePaidThisMonth(expense);
                            const isPaying = payingId === expense.id;
                            return (
                              <li key={expense.id} className="py-3.5 flex items-center gap-4">
                                <button
                                  type="button"
                                  onClick={() => handlePayExpense(expense)}
                                  disabled={isPaid || Boolean(payingId)}
                                  aria-pressed={isPaid}
                                  aria-label={isPaid ? `${expense.titulo} ya está pagado` : `Marcar ${expense.titulo} como pagado`}
                                  className={`w-14 h-14 rounded-2xl border-2 flex items-center justify-center shrink-0 active:scale-90 transition ${
                                    isPaid
                                      ? 'bg-[#059669] border-[#059669] text-white'
                                      : 'bg-white dark:bg-[#161618] border-slate-300 dark:border-white/25 text-transparent hover:border-[#059669]'
                                  }`}
                                >
                                  {isPaying ? (
                                    <span className="w-6 h-6 border-[3px] border-[#2563EB] border-t-transparent rounded-full animate-spin" />
                                  ) : (
                                    <CheckCircle2 size={30} strokeWidth={2.6} className={isPaid ? 'text-white' : 'text-transparent'} />
                                  )}
                                </button>

                                <div className="min-w-0 flex-1">
                                  <p className={`text-lg font-bold leading-tight ${isPaid ? 'text-[#4B5563] dark:text-zinc-500 line-through' : 'text-[#111827] dark:text-white'}`}>
                                    {expense.titulo}
                                  </p>
                                  <p className="text-base text-[#4B5563] dark:text-zinc-400">
                                    {isPaid ? 'Pagado este mes' : !expense.isRecurring && expense.totalInstallments
                                      ? `Cuota ${Math.min(expense.totalInstallments, (expense.paidInstallments || 0) + 1)} de ${expense.totalInstallments}`
                                      : expense.isRecurring ? 'Se repite cada mes' : 'Deuda'}
                                  </p>
                                </div>
                                <p className={`text-lg font-bold whitespace-nowrap ${isPaid ? 'text-[#4B5563] dark:text-zinc-500' : 'text-[#DC2626] dark:text-red-400'}`}>
                                  {formatCurrency(expense.monto)}
                                </p>
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      <button
                        type="button"
                        onClick={() => navigate('/recurring')}
                        className="mt-2 w-full min-h-[52px] rounded-2xl border border-slate-300 dark:border-white/15 text-base font-semibold text-[#2563EB] dark:text-blue-400 active:scale-[0.98] transition"
                      >
                        Administrar pagos fijos
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          </div>

          {/* ───────────── COLUMNA DE GRAFICOS Y METAS ───────────── */}
          <div className="space-y-6 min-w-0">

            {/* 4a. Como cambia tu dinero */}
            <section className="app-card p-5 sm:p-6" aria-labelledby="grafico-evolucion">
              <h2 id="grafico-evolucion" className={sectionTitle}>Cómo ha ido tu dinero</h2>
              <p className={sectionHint}>Toca un día para ver sus movimientos.</p>
              <div className="h-[230px] w-full mt-4 cursor-pointer -ml-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailyEvolutionData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} onClick={handleBarClick}>
                    <defs>
                      <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563EB" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.25)" />
                    <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#4B5563', fontSize: 12, fontWeight: 600 }} dy={8} minTickGap={24} />
                    <YAxis axisLine={false} tickLine={false} width={44} tick={{ fill: '#4B5563', fontSize: 12, fontWeight: 600 }} tickFormatter={(val) => Math.abs(val) >= 1000 ? `${(val / 1000).toFixed(0)}k` : val} />
                    <RechartsTooltip
                      cursor={{ stroke: 'rgba(37, 99, 235, 0.3)', strokeWidth: 2, strokeDasharray: '4 4' }}
                      contentStyle={chartTooltipStyle}
                      formatter={(value: any) => [formatCurrency(Number(value)), 'Balance del día']}
                      labelStyle={{ fontWeight: 'bold', color: '#93c5fd', marginBottom: '4px' }}
                    />
                    <Area type="monotone" dataKey="Balance" stroke="#2563EB" strokeWidth={3} fillOpacity={1} fill="url(#colorBalance)" isAnimationActive animationDuration={900} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* 4b. Que dias vendes mas */}
            <section className="app-card p-5 sm:p-6" aria-labelledby="grafico-dias">
              <h2 id="grafico-dias" className={sectionTitle}>¿Qué días vendes más?</h2>
              <p className={sectionHint}>Ventas según el día de la semana.</p>
              <div className="h-[230px] w-full mt-4 -ml-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weekdaysChart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.25)" />
                    <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#4B5563', fontSize: 12, fontWeight: 600 }} dy={8} tickFormatter={(v: string) => v.slice(0, 3)} />
                    <YAxis axisLine={false} tickLine={false} width={44} tick={{ fill: '#4B5563', fontSize: 12, fontWeight: 600 }} tickFormatter={(val) => val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val} />
                    <RechartsTooltip
                      cursor={{ fill: 'rgba(5, 150, 105, 0.08)' }}
                      contentStyle={chartTooltipStyle}
                      formatter={(value: any) => formatCurrency(Number(value))}
                      labelStyle={{ fontWeight: 'bold', color: '#6ee7b7', marginBottom: '4px' }}
                    />
                    <Bar dataKey="Income" name="Ventas" radius={[8, 8, 0, 0]} maxBarSize={36} isAnimationActive animationDuration={800}>
                      {weekdaysChart.map((entry, index) => {
                        const maxIncome = Math.max(...weekdaysChart.map(d => d.Income));
                        const isBest = entry.Income === maxIncome && entry.Income > 0;
                        return <Cell key={`cell-${index}`} fill="#059669" fillOpacity={isBest ? 1 : 0.55} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* 4c. De donde viene tu dinero */}
            <section className="app-card p-5 sm:p-6" aria-labelledby="grafico-categorias">
              <h2 id="grafico-categorias" className={sectionTitle}>¿De dónde viene tu dinero?</h2>
              <p className={sectionHint}>Las categorías donde más vendes.</p>
              <div className="h-[300px] w-full mt-4 relative">
                {pieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="42%"
                        innerRadius={55}
                        outerRadius={80}
                        paddingAngle={4}
                        dataKey="value"
                        stroke="none"
                        isAnimationActive
                        animationDuration={800}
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
                        itemStyle={{ fontWeight: 'bold', color: '#fff' }}
                      />
                      <Legend
                        verticalAlign="bottom"
                        layout="horizontal"
                        align="center"
                        iconType="circle"
                        wrapperStyle={{ fontSize: isDesktop ? '14px' : '13px', fontWeight: 600, color: '#4B5563' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-center px-4 text-base font-semibold text-[#4B5563] dark:text-zinc-400 bg-[#F6F7F9] dark:bg-zinc-900 rounded-2xl border border-dashed border-slate-300 dark:border-white/15">
                    Todavía no hay ventas en este período
                  </div>
                )}
              </div>
            </section>

            {/* 5. Metas y deudas cercanas */}
            <section className="app-card p-5 sm:p-6" aria-labelledby="metas-titulo">
              <h2 id="metas-titulo" className={sectionTitle}>Metas y deudas cercanas</h2>
              <p className={sectionHint}>Lo que viene pronto.</p>

              {topUrgentObs.length === 0 ? (
                <div className="mt-4 border border-dashed border-slate-300 dark:border-white/15 rounded-[22px] p-6 text-center">
                  <p className="text-base font-semibold text-[#4B5563] dark:text-zinc-400 mb-4">No tienes metas ni deudas pendientes.</p>
                  <button
                    type="button"
                    onClick={() => navigate('/obligations')}
                    className="min-h-[52px] px-6 rounded-2xl bg-[#2563EB] text-white font-bold text-base active:scale-95 transition"
                  >
                    + Crear una meta
                  </button>
                </div>
              ) : (
                <ul className="mt-4 space-y-3">
                  {topUrgentObs.map(ob => {
                    const isUrgent = ob.daysRemaining <= 5;
                    return (
                      <li key={ob.id}>
                        <button
                          type="button"
                          onClick={() => navigate('/obligations')}
                          className={`w-full text-left p-4 rounded-[22px] border-2 bg-white dark:bg-[#161618] active:scale-[0.98] transition ${
                            isUrgent ? 'border-amber-300 dark:border-amber-700/60' : 'border-slate-200 dark:border-white/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="flex items-center gap-3 min-w-0">
                              <span className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${isUrgent ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-[#2563EB]'}`}>
                                <Target size={22} />
                              </span>
                              <span className="text-lg font-bold text-[#111827] dark:text-white truncate">{ob.titulo}</span>
                            </span>
                            <span className="text-base font-bold text-[#4B5563] dark:text-zinc-300 whitespace-nowrap">
                              {ob.daysRemaining === 0 ? 'Vence hoy' : `Faltan ${ob.daysRemaining} días`}
                            </span>
                          </div>
                          <div className="mt-3 flex items-center gap-3">
                            <div className="flex-1 bg-slate-200 dark:bg-zinc-700 rounded-full h-3 overflow-hidden">
                              <div className={`h-full rounded-full ${ob.isGoodTrend ? 'bg-[#059669]' : 'bg-[#2563EB]'}`} style={{ width: `${ob.progress}%` }} />
                            </div>
                            <span className="text-base font-bold text-[#111827] dark:text-white w-12 text-right">{ob.progress.toFixed(0)}%</span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* 6. Recuperacion de inversion (solo espacios de negocio) */}
            {currentProfile?.type === 'Business' && (
              <section className="app-card p-5 sm:p-6" aria-labelledby="roi-titulo">
                <h2 id="roi-titulo" className={sectionTitle}>¿Ya recuperaste lo invertido?</h2>
                <p className={sectionHint}>Cuánto de cada inversión ya volvió en ventas.</p>

                {roiData.length === 0 ? (
                  <p className="mt-4 text-base font-semibold text-[#4B5563] dark:text-zinc-400 bg-[#F6F7F9] dark:bg-zinc-900 rounded-2xl p-5 text-center">
                    No hay inversiones registradas en este período.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {roiData.map(inv => (
                      <li key={inv.id} className="rounded-[22px] border border-slate-200 dark:border-white/10 bg-[#F6F7F9] dark:bg-zinc-900 p-4">
                        <div className="flex justify-between items-center gap-3 mb-3">
                          <span className="text-lg font-bold text-[#111827] dark:text-white truncate">{inv.description || 'Capital base'}</span>
                          <span className="text-lg font-extrabold text-[#2563EB] dark:text-blue-400">{inv.percentage}%</span>
                        </div>
                        <div className="w-full bg-slate-200 dark:bg-zinc-700 rounded-full h-3 overflow-hidden">
                          <div className="h-full rounded-full bg-[#2563EB]" style={{ width: `${Math.min(parseInt(inv.percentage), 100)}%` }} />
                        </div>
                        <div className="mt-3 flex justify-between gap-3 text-base">
                          <span className="text-[#4B5563] dark:text-zinc-400">Invertiste <b className="text-[#111827] dark:text-white">{formatCurrency(inv.amount)}</b></span>
                          <span className="text-[#4B5563] dark:text-zinc-400">Volvió <b className="text-[#059669] dark:text-emerald-400">{formatCurrency(inv.recovered)}</b></span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* Accesos directos a otras secciones */}
            <button
              type="button"
              onClick={() => navigate('/investments')}
              className="w-full min-h-[56px] px-5 rounded-[20px] bg-white dark:bg-[#161618] border border-slate-200 dark:border-white/10 text-lg font-semibold text-[#2563EB] dark:text-blue-400 flex items-center justify-between active:scale-[0.98] transition"
            >
              <span className="flex items-center gap-3"><TrendingUp size={22} />Ver mis inversiones</span>
              <ArrowUpRight size={22} />
            </button>
          </div>
        </motion.div>
      )}
    </div>

    {/* Movimientos de un dia (se abre al tocar el grafico) */}
    <AnimatePresence>
      {selectedDayObj && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setSelectedDayObj(null)}
            className="absolute inset-0 bg-black/50 cursor-pointer"
          />
          <motion.div
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            role="dialog"
            aria-modal="true"
            aria-label="Movimientos del día"
            className="bg-white dark:bg-[#161618] w-full max-w-lg rounded-t-[32px] sm:rounded-[32px] shadow-2xl relative overflow-hidden z-10 max-h-[88vh] flex flex-col border border-slate-200/70 dark:border-white/10"
          >
            <div className="p-5 sm:p-7 flex-1 overflow-y-auto custom-scrollbar">
              <div className="flex justify-between items-start gap-3 mb-5">
                <div>
                  <h3 className="text-2xl font-extrabold text-[#111827] dark:text-white">Movimientos del día</h3>
                  <p className="text-base font-semibold text-[#4B5563] dark:text-zinc-400 mt-1 capitalize">
                    {selectedDayObj?.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Bogota' })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDayObj(null)}
                  className="w-12 h-12 flex items-center justify-center bg-slate-100 dark:bg-zinc-800 text-[#4B5563] dark:text-zinc-300 rounded-full shrink-0 active:scale-90 transition"
                  aria-label="Cerrar"
                >
                  <X size={22} />
                </button>
              </div>

              <div className="space-y-3">
                {selectedDayTransactions.length === 0 ? (
                  <div className="bg-[#F6F7F9] dark:bg-zinc-900 border border-dashed border-slate-300 dark:border-white/15 rounded-3xl p-8 text-center">
                    <p className="text-base font-semibold text-[#4B5563] dark:text-zinc-400">No hay movimientos este día.</p>
                  </div>
                ) : (
                  selectedDayTransactions.map(tx => {
                    const isIncome = tx.type === 'ingreso';
                    const isInvestment = tx.type === 'inversion';
                    const color = isIncome ? 'text-[#059669] dark:text-emerald-400' : isInvestment ? 'text-[#2563EB] dark:text-blue-400' : 'text-[#DC2626] dark:text-red-400';
                    const bg = isIncome ? 'bg-emerald-50 dark:bg-emerald-950/40' : isInvestment ? 'bg-blue-50 dark:bg-blue-950/40' : 'bg-red-50 dark:bg-red-950/40';

                    return (
                      <div key={tx.id} className="flex justify-between items-center gap-3 p-4 rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${bg} ${color}`}>
                            {isIncome ? <ArrowUpRight size={22} /> : isInvestment ? <TrendingUp size={22} /> : <ArrowDownRight size={22} />}
                          </span>
                          <div className="min-w-0">
                            <p className="text-base font-bold text-[#111827] dark:text-white truncate">{tx.description || catMap[tx.categoryId] || 'General'}</p>
                            <p className="text-sm text-[#4B5563] dark:text-zinc-400 flex items-center gap-1 truncate">
                              <Tag size={13} />{catMap[tx.categoryId] || 'Sin categoría'}
                            </p>
                          </div>
                        </div>
                        <span className={`text-lg font-extrabold whitespace-nowrap ${color}`}>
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
    </>
  );
};
