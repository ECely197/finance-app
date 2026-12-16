import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import { useAppStore, type TransactionPreset } from '../../store/useAppStore';
import { createTransaction, getCategories, getInvestments, createSeparado } from '../../lib/firestore';
import { uploadSeparadoImage } from '../../lib/storage';
import { collection, query, orderBy, limit, getDocs } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import {
  ArrowLeft,
  Banknote,
  CalendarClock,
  ShoppingCart,
  PiggyBank,
  Package,
  Check,
  ChevronDown,
  Image as ImageIcon,
  Info,
  AlertCircle,
  Briefcase,
  User as UserIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePaymentMethods } from '../../hooks/usePaymentMethods';
import { getTodayColombia, createColombiaDateTime, parseSafeDate } from '../../utils/dateUtils';

type BaseType = 'ingreso' | 'gasto_fijo' | 'gasto_variable' | 'inversion';
type Choice = TransactionPreset['type'];
type Tone = 'income' | 'expense' | 'invest';

// Colores consistentes: verde = ventas, rojo = gastos, azul = inversiones
const TONES: Record<Tone, { icon: string; text: string; chip: string }> = {
  income: {
    icon: 'bg-emerald-100 text-[#059669] dark:bg-emerald-950/60 dark:text-emerald-400',
    text: 'text-[#059669] dark:text-emerald-400',
    chip: 'bg-emerald-50 text-[#059669] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-900/50',
  },
  expense: {
    icon: 'bg-red-100 text-[#DC2626] dark:bg-red-950/60 dark:text-red-400',
    text: 'text-[#DC2626] dark:text-red-400',
    chip: 'bg-red-50 text-[#DC2626] border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900/50',
  },
  invest: {
    icon: 'bg-blue-100 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400',
    text: 'text-[#2563EB] dark:text-blue-400',
    chip: 'bg-blue-50 text-[#2563EB] border-blue-200 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-900/50',
  },
};

const CHOICES: { id: Choice; title: string; hint: string; icon: typeof Banknote; tone: Tone }[] = [
  { id: 'ingreso', title: 'Venta / Ingreso', hint: 'Dinero que entró', icon: Banknote, tone: 'income' },
  { id: 'gasto_fijo', title: 'Gasto fijo', hint: 'Arriendo, servicios, cuotas', icon: CalendarClock, tone: 'expense' },
  { id: 'gasto_variable', title: 'Gasto del día', hint: 'Compras y pagos de hoy', icon: ShoppingCart, tone: 'expense' },
  { id: 'inversion', title: 'Inversión', hint: 'Dinero para hacer crecer tu negocio', icon: PiggyBank, tone: 'invest' },
  { id: 'apartado', title: 'Apartado', hint: 'Un cliente deja un abono', icon: Package, tone: 'income' },
];

const slide: Variants = {
  enter: (dir: number) => ({ x: dir * 48, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir * -48, opacity: 0 }),
};

const formatDigits = (digits: string) =>
  digits ? new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(Number(digits)) : '';

const onlyDigits = (value: string) => value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 12);

export const TransactionForm = ({
  onComplete,
  preset,
}: {
  onComplete?: () => void;
  preset?: TransactionPreset | null;
}) => {
  const navigate = useNavigate();
  const { user, profiles, currentProfile } = useAppStore();
  const { methods, calculatePaymentBreakdown } = usePaymentMethods();

  // Asistente: pasos 1 (tipo), 2 (monto) y 3 (detalles)
  const [step, setStep] = useState<number>(preset ? 2 : 1);
  const [direction, setDirection] = useState<number>(1);

  // Estados del formulario (misma logica de negocio de siempre)
  const [selectedProfileId, setSelectedProfileId] = useState(currentProfile?.id || '');
  const [type, setType] = useState<BaseType>(
    preset && preset.type !== 'apartado' ? preset.type : 'ingreso'
  );
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => getTodayColombia());
  const [categoryId, setCategoryId] = useState('');
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [inversionIdRelacionada, setInversionIdRelacionada] = useState('');
  const [markUnnecessary, setMarkUnnecessary] = useState(false);

  // Metodo de pago y pasarelas (solo ventas)
  const [paymentMethod, setPaymentMethod] = useState(preset?.type === 'apartado' ? 'apartado' : 'contado');
  const [customCommissionRate, setCustomCommissionRate] = useState<string>('');
  const [disbursementStatus, setDisbursementStatus] = useState<'desembolsado' | 'pendiente'>('desembolsado');

  // Apartados
  const [valorTotal, setValorTotal] = useState('');
  const [fotoProd, setFotoProd] = useState<File | null>(null);

  // Datos cargados
  const [categories, setCategories] = useState<any[]>([]);
  const [investments, setInvestments] = useState<any[]>([]);

  // Interfaz
  const [loading, setLoading] = useState(false);
  const [successAnim, setSuccessAnim] = useState(false);
  const [formError, setFormError] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const toggleCategory = (catId: string) => {
    setSelectedCategoryIds((prev) => {
      const next = prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId];
      setCategoryId(next[0] || '');
      return next;
    });
    setFormError('');
  };

  useEffect(() => {
    if (currentProfile?.id && !selectedProfileId) {
      setSelectedProfileId(currentProfile.id);
    }
  }, [currentProfile, selectedProfileId]);

  useEffect(() => {
    if (!user || !selectedProfileId) return;

    const loadMetadata = async () => {
      try {
        const cats = await getCategories(user.uid, selectedProfileId);
        const invs = await getInvestments(user.uid, selectedProfileId);

        // Las categorias mas usadas aparecen primero
        try {
          const txRef = collection(db, `users/${user.uid}/profiles/${selectedProfileId}/transactions`);
          const qTx = query(txRef, orderBy('date', 'desc'), limit(50));
          const txSnap = await getDocs(qTx);
          const freq: Record<string, number> = {};
          txSnap.docs.forEach((d) => {
            const t = d.data();
            if (t.categoryId) freq[t.categoryId] = (freq[t.categoryId] || 0) + 1;
          });
          cats.sort((a, b) => (freq[b.id] || 0) - (freq[a.id] || 0));
        } catch (e) {
          console.error('Error sorting categories', e);
        }

        setCategories(cats);
        if (!cats.find((c) => c.id === categoryId)) setCategoryId('');
        setInvestments(invs);
      } catch (err) {
        console.error('Error loading metadata:', err);
      }
    };

    loadMetadata();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, selectedProfileId]);

  // Al cambiar de metodo de pago: comision y estado de desembolso por defecto
  const activeMethodConfig = useMemo(() => {
    return methods.find((m) => m.id === paymentMethod) || methods[0];
  }, [methods, paymentMethod]);

  useEffect(() => {
    if (activeMethodConfig) {
      setCustomCommissionRate(activeMethodConfig.commissionPercent.toString());
      if (activeMethodConfig.isCreditGateway && activeMethodConfig.disbursementDays > 0) {
        setDisbursementStatus('pendiente');
      } else {
        setDisbursementStatus('desembolsado');
      }
    }
  }, [activeMethodConfig]);

  const filteredCategories = categories.filter((c) => {
    if (!c.type || c.type === 'general') return true;
    if (type === 'ingreso' || type === 'inversion') return c.type === 'ingreso';
    return c.type === 'gasto';
  });

  const activeProfile = profiles.find((p) => p.id === selectedProfileId);
  const showInvestmentLink = type === 'ingreso' && activeProfile?.type === 'Business';
  const isSeparado = type === 'ingreso' && paymentMethod === 'apartado';
  const isCreditGateway = type === 'ingreso' && Boolean(activeMethodConfig?.isCreditGateway);

  // Calculos de la pasarela (Addi / Sistecredito / Tarjeta)
  const grossNum = parseFloat(amount) || 0;
  const activeRateNum =
    customCommissionRate !== '' ? parseFloat(customCommissionRate) || 0 : activeMethodConfig?.commissionPercent || 0;

  const gatewayBreakdown = useMemo(() => {
    const saleDate = parseSafeDate(date);
    return calculatePaymentBreakdown(grossNum, activeRateNum, activeMethodConfig?.disbursementDays || 0, saleDate);
  }, [grossNum, activeRateNum, activeMethodConfig, date, calculatePaymentBreakdown]);

  // Saldo pendiente del apartado
  const valorTotalNum = parseFloat(valorTotal) || 0;
  const saldoPendienteSeparado = Math.max(0, valorTotalNum - grossNum);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  const formatEstimatedDate = (d: Date) => {
    return d.toLocaleDateString('es-CO', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'America/Bogota',
    });
  };

  const choice: Choice = isSeparado ? 'apartado' : type;
  const choiceInfo = CHOICES.find((c) => c.id === choice) || CHOICES[0];
  const tone = TONES[choiceInfo.tone];

  const goTo = (next: number) => {
    setDirection(next > step ? 1 : -1);
    setStep(next);
    setFormError('');
  };

  const chooseType = (id: Choice) => {
    const nextType: BaseType = id === 'apartado' ? 'ingreso' : id;
    if (nextType !== type) {
      // Las categorias de ventas y de gastos son distintas: se empieza limpio
      setSelectedCategoryIds([]);
      setCategoryId('');
      setMarkUnnecessary(false);
    }
    setType(nextType);
    if (id === 'apartado') {
      setPaymentMethod('apartado');
    } else if (paymentMethod === 'apartado' || nextType !== 'ingreso') {
      setPaymentMethod('contado');
    }
    goTo(2);
  };

  const handleSave = async () => {
    if (!user || !selectedProfileId || !amount) return;

    const effectiveCatIds = selectedCategoryIds.length > 0 ? selectedCategoryIds : categoryId ? [categoryId] : [];
    if (effectiveCatIds.length === 0) {
      setFormError('Elige al menos una categoría para continuar.');
      return;
    }
    if (type === 'ingreso' && isSeparado && (!valorTotal || Number(valorTotal) <= 0)) {
      setFormError('Escribe el valor total del apartado.');
      return;
    }

    setLoading(true);
    setFormError('');
    try {
      const txId = crypto.randomUUID();
      let nuevoSeparadoId: string | undefined = undefined;

      // 1. Apartados
      if (type === 'ingreso' && isSeparado) {
        let fotoUrl = '';
        if (fotoProd) {
          fotoUrl = await uploadSeparadoImage(user.uid, selectedProfileId, fotoProd);
        }

        const selectedDate = createColombiaDateTime(date);
        nuevoSeparadoId = await createSeparado(user.uid, selectedProfileId, {
          fotoUrl,
          valorTotal: Number(valorTotal),
          totalAbonado: parseFloat(amount),
          cliente: description.trim() || 'Apartado sin descripción',
          estado: parseFloat(amount) >= Number(valorTotal) ? 'completado' : 'pendiente',
          createdAt: selectedDate,
          initialPaymentMethod: 'apartado',
          abonos: [
            {
              id: txId,
              amount: parseFloat(amount),
              date: selectedDate,
              paymentMethod: 'apartado (abono inicial)',
              note: 'Abono inicial en caja',
              transactionId: txId,
            },
          ],
        });
      }

      const selectedDate = createColombiaDateTime(date);
      const now = new Date();

      const finalAmount = parseFloat(amount);
      const selectedCatNames = effectiveCatIds.map((id) => categories.find((c) => c.id === id)?.name || id);
      const primaryCategoryId = effectiveCatIds[0] || '';
      const categoryString = selectedCatNames.join(', ');
      const finalType = type === 'gasto_variable' && markUnnecessary ? 'gasto_innecesario' : type;

      const txPayload: any = {
        amount: finalAmount,
        type: finalType as any,
        date: selectedDate,
        categoryId: primaryCategoryId,
        category: categoryString,
        categories: selectedCatNames,
        categoryIds: effectiveCatIds,
        description: description.trim(),
        createdAt: now,
        ...(showInvestmentLink && inversionIdRelacionada ? { inversionIdRelacionada } : {}),
      };

      if (type === 'ingreso') {
        txPayload.paymentMethod = paymentMethod;

        if (isSeparado) {
          txPayload.separadoId = nuevoSeparadoId;
          txPayload.grossAmount = Number(valorTotal);
          txPayload.netAmount = parseFloat(amount);
          txPayload.disbursementStatus = 'desembolsado';
          txPayload.status = 'liquidado';
        } else if (isCreditGateway || ['addi', 'sistecredito', 'tarjeta'].includes(paymentMethod)) {
          txPayload.grossAmount = gatewayBreakdown.grossAmount;
          txPayload.netAmount = gatewayBreakdown.netAmount;
          txPayload.commissionRate = gatewayBreakdown.commissionPercent;
          txPayload.commissionAmount = gatewayBreakdown.commissionAmount;
          txPayload.disbursementDays = gatewayBreakdown.disbursementDays;
          txPayload.estimatedDisbursementDate = gatewayBreakdown.estimatedDisbursementDate;
          txPayload.disbursementStatus = disbursementStatus;
          txPayload.status = disbursementStatus === 'desembolsado' ? 'liquidado' : 'pendiente';
          // El monto es el dinero neto que realmente entra a la cuenta
          txPayload.amount = gatewayBreakdown.netAmount;
        } else {
          // Efectivo / Transferencia
          txPayload.grossAmount = parseFloat(amount);
          txPayload.netAmount = parseFloat(amount);
          txPayload.commissionRate = 0;
          txPayload.commissionAmount = 0;
          txPayload.disbursementDays = 0;
          txPayload.disbursementStatus = 'desembolsado';
          txPayload.status = 'liquidado';
        }
      } else {
        txPayload.status = 'liquidado';
        txPayload.disbursementStatus = 'desembolsado';
      }

      await createTransaction(user.uid, selectedProfileId, txId, txPayload);

      // Limpiar el formulario
      setAmount('');
      setCategoryId('');
      setSelectedCategoryIds([]);
      setDescription('');
      setValorTotal('');
      setFotoProd(null);
      setCustomCommissionRate('');

      setSuccessAnim(true);
      setTimeout(() => {
        setSuccessAnim(false);
        if (onComplete) onComplete();
      }, 1500);
    } catch (error) {
      console.error(error);
      setFormError('No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 2) {
      if (grossNum > 0) goTo(3);
      return;
    }
    if (step === 3) handleSave();
  };

  const methodLabel = (id: string, name: string) => {
    if (id === 'contado') return 'Efectivo o transferencia';
    return name;
  };

  const questionByChoice: Record<Choice, { title: string; hint: string }> = {
    ingreso: { title: '¿Cuánto dinero fue?', hint: 'Escribe el valor de la venta' },
    apartado: { title: '¿Cuánto dejó de abono?', hint: 'Solo lo que el cliente pagó hoy' },
    gasto_fijo: { title: '¿Cuánto dinero fue?', hint: 'Escribe cuánto pagaste' },
    gasto_variable: { title: '¿Cuánto dinero fue?', hint: 'Escribe cuánto gastaste' },
    inversion: { title: '¿Cuánto dinero fue?', hint: 'Escribe cuánto invertiste' },
  };

  const categoryQuestion =
    type === 'ingreso' ? '¿De qué fue la venta?' : type === 'inversion' ? '¿En qué invertiste?' : '¿En qué se gastó?';

  const inputBase =
    'w-full min-h-[52px] px-4 py-3 bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-white/15 rounded-2xl text-base font-medium text-[#111827] dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 focus:border-[#2563EB]';

  return (
    <div className="w-full h-full flex flex-col relative overflow-hidden bg-white dark:bg-[#161618]">
      {/* Confirmacion amigable al guardar */}
      <AnimatePresence>
        {successAnim && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[60] bg-white dark:bg-[#161618] flex flex-col items-center justify-center px-6 text-center"
            role="status"
            aria-live="polite"
          >
            <motion.div
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', bounce: 0.45, duration: 0.6 }}
              className="w-28 h-28 bg-[#059669] rounded-full flex items-center justify-center mb-6"
            >
              <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <motion.path
                  d="M5 12.5l4.5 4.5L19 7.5"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.45, delay: 0.25, ease: 'easeOut' }}
                />
              </svg>
            </motion.div>
            <h3 className="text-3xl font-extrabold text-[#111827] dark:text-white">¡Listo!</h3>
            <p className="text-lg text-[#4B5563] dark:text-zinc-300 mt-2">Registro guardado</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Encabezado: Atras + progreso */}
      <div className="shrink-0 px-5 sm:px-8 pt-4 pb-3 pr-20">
        <div className="flex items-center gap-3 min-h-[48px]">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => goTo(step - 1)}
              className="min-h-[48px] -ml-2 px-3 flex items-center gap-1.5 text-base font-semibold text-[#2563EB] dark:text-blue-400 rounded-xl active:scale-95 transition"
            >
              <ArrowLeft size={20} />
              Atrás
            </button>
          ) : (
            <span className="text-base font-semibold text-[#4B5563] dark:text-zinc-400">Nuevo registro</span>
          )}
          <span className="ml-auto text-base font-semibold text-[#4B5563] dark:text-zinc-400 whitespace-nowrap">
            Paso {step} de 3
          </span>
        </div>
        <div
          className="mt-2 h-2 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={3}
          aria-valuenow={step}
          aria-label={`Paso ${step} de 3`}
        >
          <motion.div
            className="h-full rounded-full bg-[#2563EB]"
            initial={false}
            animate={{ width: `${(step / 3) * 100}%` }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
          />
        </div>
      </div>

      <form onSubmit={handleFormSubmit} className="flex flex-col flex-1 min-h-0">
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar">
          <AnimatePresence mode="wait" custom={direction} initial={false}>
            <motion.div
              key={step}
              custom={direction}
              variants={slide}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="px-5 sm:px-8 pt-3 pb-6"
            >
              {/* ───────────── PASO 1: ¿Que quieres registrar? ───────────── */}
              {step === 1 && (
                <div className="space-y-5">
                  <h2 className="text-3xl max-[340px]:text-2xl font-extrabold text-[#111827] dark:text-white leading-tight">
                    ¿Qué quieres registrar?
                  </h2>
                  <div className="space-y-3">
                    {CHOICES.map((c) => {
                      const t = TONES[c.tone];
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => chooseType(c.id)}
                          className="w-full min-h-[84px] flex items-center gap-4 p-4 text-left bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 hover:border-slate-400 dark:hover:border-white/30 rounded-[24px] shadow-sm active:scale-[0.98] transition"
                        >
                          <span className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${t.icon}`}>
                            <c.icon size={28} strokeWidth={2.2} />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xl max-[340px]:text-lg font-bold text-[#111827] dark:text-white leading-tight">
                              {c.title}
                            </span>
                            <span className="block text-base text-[#4B5563] dark:text-zinc-400 leading-snug mt-0.5">
                              {c.hint}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ───────────── PASO 2: ¿Cuanto dinero fue? ───────────── */}
              {step === 2 && (
                <div className="space-y-6">
                  <div>
                    <span className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-base font-bold ${tone.chip}`}>
                      <choiceInfo.icon size={18} />
                      {choiceInfo.title}
                    </span>
                    <h2 className="text-3xl max-[340px]:text-2xl font-extrabold text-[#111827] dark:text-white leading-tight mt-4">
                      {questionByChoice[choice].title}
                    </h2>
                    <p className="text-lg text-[#4B5563] dark:text-zinc-400 mt-1">{questionByChoice[choice].hint}</p>
                  </div>

                  <div className="bg-[#F6F7F9] dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-[28px] px-4 py-8">
                    <label htmlFor="monto-registro" className="sr-only">
                      Monto en pesos
                    </label>
                    <div className="flex items-center justify-center gap-2">
                      <span className={`text-4xl max-[340px]:text-3xl font-bold ${tone.text}`}>$</span>
                      <input
                        id="monto-registro"
                        type="text"
                        inputMode="numeric"
                        autoFocus
                        autoComplete="off"
                        value={formatDigits(amount)}
                        onChange={(e) => setAmount(onlyDigits(e.target.value))}
                        placeholder="0"
                        className="w-full min-w-0 bg-transparent text-4xl max-[340px]:text-3xl font-bold text-center text-[#111827] dark:text-white placeholder:text-slate-300 dark:placeholder:text-zinc-600 outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ───────────── PASO 3: Detalles sencillos ───────────── */}
              {step === 3 && (
                <div className="space-y-7">
                  {/* Resumen */}
                  <button
                    type="button"
                    onClick={() => goTo(2)}
                    className="w-full min-h-[64px] flex items-center justify-between gap-3 px-4 py-3 bg-[#F6F7F9] dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-[22px] text-left active:scale-[0.98] transition"
                    aria-label="Cambiar el monto"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${tone.icon}`}>
                        <choiceInfo.icon size={22} />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-base font-semibold text-[#4B5563] dark:text-zinc-400 truncate">
                          {choiceInfo.title}
                        </span>
                        <span className={`block text-2xl font-bold leading-tight ${tone.text}`}>{formatCurrency(grossNum)}</span>
                      </span>
                    </span>
                    <span className="text-base font-semibold text-[#2563EB] dark:text-blue-400 shrink-0">Cambiar</span>
                  </button>

                  {/* Espacio de trabajo (solo si hay mas de uno) */}
                  {profiles.length > 1 && (
                    <section className="space-y-3">
                      <h3 className="text-xl font-bold text-[#111827] dark:text-white">¿En cuál espacio?</h3>
                      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2.5">
                        {profiles.map((p) => {
                          const selected = selectedProfileId === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setSelectedProfileId(p.id)}
                              aria-pressed={selected}
                              className={`min-h-[52px] flex items-center justify-center gap-2 py-3 px-4 rounded-2xl border-2 text-base font-semibold active:scale-[0.97] transition ${
                                selected
                                  ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-blue-400'
                                  : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C1E] text-[#111827] dark:text-zinc-200'
                              }`}
                            >
                              {selected ? <Check size={18} strokeWidth={3} /> : p.type === 'Business' ? <Briefcase size={18} /> : <UserIcon size={18} />}
                              <span className="truncate">{p.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* Categorias (seleccion multiple) */}
                  <section className="space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-xl font-bold text-[#111827] dark:text-white">{categoryQuestion}</h3>
                      <span className="text-base text-[#4B5563] dark:text-zinc-400 whitespace-nowrap">Puedes elegir varias</span>
                    </div>
                    {filteredCategories.length === 0 ? (
                      <div className="border border-dashed border-slate-300 dark:border-white/15 rounded-[22px] p-6 text-center">
                        <p className="text-base text-[#4B5563] dark:text-zinc-400 mb-4">Aún no tienes categorías creadas.</p>
                        <button
                          type="button"
                          onClick={() => {
                            if (onComplete) onComplete();
                            navigate('/settings');
                          }}
                          className="min-h-[52px] px-6 bg-[#2563EB] text-white font-bold text-base rounded-2xl active:scale-95 transition"
                        >
                          Crear categorías
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2.5">
                        {filteredCategories.map((cat) => {
                          const isSelected =
                            selectedCategoryIds.includes(cat.id) ||
                            (selectedCategoryIds.length === 0 && categoryId === cat.id);
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => toggleCategory(cat.id)}
                              aria-pressed={isSelected}
                              className={`py-3 px-4 min-h-[52px] rounded-full border-2 text-base font-semibold flex items-center gap-2 active:scale-95 transition ${
                                isSelected
                                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                                  : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C1E] text-[#111827] dark:text-zinc-200'
                              }`}
                            >
                              {isSelected && <Check size={18} strokeWidth={3} className="shrink-0" />}
                              <span>{cat.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Metodo de pago (solo ventas) */}
                  {type === 'ingreso' && (
                    <section className="space-y-3">
                      <h3 className="text-xl font-bold text-[#111827] dark:text-white">¿Cómo te pagaron?</h3>
                      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2.5">
                        {methods.map((method) => {
                          const selected = paymentMethod === method.id;
                          return (
                            <button
                              key={method.id}
                              type="button"
                              onClick={() => setPaymentMethod(method.id)}
                              aria-pressed={selected}
                              className={`min-h-[56px] py-3 px-4 rounded-2xl border-2 text-left flex items-center gap-3 active:scale-[0.97] transition ${
                                selected
                                  ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-blue-400'
                                  : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C1E] text-[#111827] dark:text-zinc-200'
                              }`}
                            >
                              <span
                                className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                  selected ? 'border-[#2563EB] bg-[#2563EB] text-white' : 'border-slate-300 dark:border-white/20'
                                }`}
                              >
                                {selected && <Check size={14} strokeWidth={3.5} />}
                              </span>
                              <span className="min-w-0">
                                <span className="block text-base font-semibold leading-tight">
                                  {methodLabel(method.id, method.name)}
                                </span>
                                {method.isCreditGateway && (
                                  <span className="block text-sm text-[#4B5563] dark:text-zinc-400 mt-0.5">
                                    {method.commissionPercent}% · {method.disbursementDays} días
                                  </span>
                                )}
                                {method.id === 'apartado' && (
                                  <span className="block text-sm text-[#4B5563] dark:text-zinc-400 mt-0.5">Cliente deja un abono</span>
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Explicacion en español simple para ventas a credito */}
                      <AnimatePresence>
                        {isCreditGateway && grossNum > 0 && (
                          <motion.div
                            initial={{ opacity: 0, y: -8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            className="flex gap-3 p-4 rounded-[22px] bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50"
                          >
                            <Info size={24} className="text-[#2563EB] dark:text-blue-400 shrink-0 mt-0.5" />
                            <div className="text-base text-[#111827] dark:text-zinc-100 leading-snug">
                              <p className="font-bold">
                                Recibirás {formatCurrency(gatewayBreakdown.netAmount)} netos{' '}
                                {gatewayBreakdown.disbursementDays === 0
                                  ? 'hoy mismo'
                                  : `en ${gatewayBreakdown.disbursementDays} ${gatewayBreakdown.disbursementDays === 1 ? 'día' : 'días'}`}
                                .
                              </p>
                              <p className="text-[#4B5563] dark:text-zinc-300 mt-1">
                                {activeMethodConfig?.name} se queda con {formatCurrency(gatewayBreakdown.commissionAmount)} ({gatewayBreakdown.commissionPercent}%).
                                {gatewayBreakdown.disbursementDays > 0 && (
                                  <> Llegan aproximadamente el {formatEstimatedDate(gatewayBreakdown.estimatedDisbursementDate)}.</>
                                )}
                              </p>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </section>
                  )}

                  {/* Datos del apartado */}
                  {isSeparado && (
                    <section className="space-y-4 p-4 rounded-[24px] border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20">
                      <div>
                        <label htmlFor="apartado-cliente" className="block text-lg font-bold text-[#111827] dark:text-white mb-2">
                          ¿Para quién es el apartado?
                        </label>
                        <input
                          id="apartado-cliente"
                          type="text"
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          placeholder="Ej. María Pérez, vestido talla M"
                          className={inputBase}
                        />
                      </div>
                      <div>
                        <label htmlFor="apartado-total" className="block text-lg font-bold text-[#111827] dark:text-white mb-2">
                          ¿Cuánto vale en total?
                        </label>
                        <div className="relative">
                          <span className="absolute inset-y-0 left-4 flex items-center text-xl font-bold text-[#059669]">$</span>
                          <input
                            id="apartado-total"
                            type="text"
                            inputMode="numeric"
                            value={formatDigits(valorTotal)}
                            onChange={(e) => setValorTotal(onlyDigits(e.target.value))}
                            placeholder="0"
                            className={`${inputBase} pl-10 text-xl font-bold`}
                          />
                        </div>
                        {valorTotalNum > 0 && (
                          <p className="text-base font-semibold text-[#4B5563] dark:text-zinc-300 mt-2">
                            Falta por pagar: <span className="text-[#111827] dark:text-white">{formatCurrency(saldoPendienteSeparado)}</span>
                          </p>
                        )}
                      </div>
                    </section>
                  )}

                  {/* Opciones avanzadas (cerradas por defecto) */}
                  <section>
                    <button
                      type="button"
                      onClick={() => setShowAdvanced((v) => !v)}
                      aria-expanded={showAdvanced}
                      className="w-full min-h-[52px] flex items-center justify-between gap-2 px-4 rounded-2xl border border-dashed border-slate-300 dark:border-white/20 text-base font-semibold text-[#2563EB] dark:text-blue-400 active:scale-[0.98] transition"
                    >
                      <span>Agregar nota o cambiar fecha</span>
                      <ChevronDown size={22} className={`transition-transform ${showAdvanced ? 'rotate-180' : ''}`} />
                    </button>

                    <AnimatePresence initial={false}>
                      {showAdvanced && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="pt-5 space-y-5">
                            {!isSeparado && (
                              <div>
                                <label htmlFor="nota-registro" className="block text-base font-bold text-[#111827] dark:text-white mb-2">
                                  Nota (opcional)
                                </label>
                                <textarea
                                  id="nota-registro"
                                  value={description}
                                  onChange={(e) => setDescription(e.target.value)}
                                  rows={2}
                                  placeholder="Ej. Venta de mercancía a un cliente"
                                  className={`${inputBase} resize-none`}
                                />
                              </div>
                            )}

                            <div>
                              <label htmlFor="fecha-registro" className="block text-base font-bold text-[#111827] dark:text-white mb-2">
                                Fecha del registro
                              </label>
                              <input
                                id="fecha-registro"
                                type="date"
                                required
                                value={date}
                                onChange={(e) => setDate(e.target.value)}
                                className={inputBase}
                              />
                            </div>

                            {isCreditGateway && (
                              <>
                                <div>
                                  <label htmlFor="comision-registro" className="block text-base font-bold text-[#111827] dark:text-white mb-2">
                                    Porcentaje de comisión (%)
                                  </label>
                                  <input
                                    id="comision-registro"
                                    type="number"
                                    inputMode="decimal"
                                    step="0.1"
                                    min="0"
                                    max="100"
                                    value={customCommissionRate}
                                    onChange={(e) => setCustomCommissionRate(e.target.value)}
                                    className={inputBase}
                                  />
                                </div>
                                <div>
                                  <p className="text-base font-bold text-[#111827] dark:text-white mb-2">¿Ya te pagaron este dinero?</p>
                                  <div className="grid grid-cols-2 gap-2.5">
                                    <button
                                      type="button"
                                      onClick={() => setDisbursementStatus('pendiente')}
                                      aria-pressed={disbursementStatus === 'pendiente'}
                                      className={`min-h-[52px] px-3 rounded-2xl border-2 text-base font-semibold active:scale-95 transition ${
                                        disbursementStatus === 'pendiente'
                                          ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-blue-400'
                                          : 'border-slate-200 dark:border-white/10 text-[#111827] dark:text-zinc-200'
                                      }`}
                                    >
                                      Todavía no
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDisbursementStatus('desembolsado')}
                                      aria-pressed={disbursementStatus === 'desembolsado'}
                                      className={`min-h-[52px] px-3 rounded-2xl border-2 text-base font-semibold active:scale-95 transition ${
                                        disbursementStatus === 'desembolsado'
                                          ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:text-blue-400'
                                          : 'border-slate-200 dark:border-white/10 text-[#111827] dark:text-zinc-200'
                                      }`}
                                    >
                                      Sí, ya llegó
                                    </button>
                                  </div>
                                </div>
                              </>
                            )}

                            {isSeparado && (
                              <div>
                                <p className="text-base font-bold text-[#111827] dark:text-white mb-2">Foto del producto (opcional)</p>
                                <label className="min-h-[52px] flex items-center justify-center gap-3 border-2 border-dashed border-slate-300 dark:border-white/20 rounded-2xl py-3 px-4 text-base font-semibold text-[#4B5563] dark:text-zinc-300 cursor-pointer active:scale-[0.98] transition">
                                  <ImageIcon size={22} />
                                  <span className="truncate">{fotoProd ? fotoProd.name : 'Subir una foto'}</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => setFotoProd(e.target.files?.[0] || null)}
                                  />
                                </label>
                              </div>
                            )}

                            {type === 'gasto_variable' && (
                              <button
                                type="button"
                                onClick={() => setMarkUnnecessary((v) => !v)}
                                aria-pressed={markUnnecessary}
                                className={`w-full min-h-[56px] px-4 py-3 rounded-2xl border-2 text-left flex items-center gap-3 active:scale-[0.98] transition ${
                                  markUnnecessary
                                    ? 'border-[#DC2626] bg-red-50 dark:bg-red-950/30'
                                    : 'border-slate-200 dark:border-white/10'
                                }`}
                              >
                                <span
                                  className={`w-6 h-6 rounded-md border-2 flex items-center justify-center shrink-0 ${
                                    markUnnecessary ? 'border-[#DC2626] bg-[#DC2626] text-white' : 'border-slate-300 dark:border-white/20'
                                  }`}
                                >
                                  {markUnnecessary && <Check size={14} strokeWidth={3.5} />}
                                </span>
                                <span className="text-base font-semibold text-[#111827] dark:text-zinc-200">
                                  Fue un gasto que se pudo evitar
                                </span>
                              </button>
                            )}

                            {showInvestmentLink && (
                              <div>
                                <label htmlFor="inversion-vinculada" className="block text-base font-bold text-[#111827] dark:text-white mb-2">
                                  ¿Recupera una inversión anterior?
                                </label>
                                <select
                                  id="inversion-vinculada"
                                  value={inversionIdRelacionada}
                                  onChange={(e) => setInversionIdRelacionada(e.target.value)}
                                  className={inputBase}
                                >
                                  <option value="">No, es una venta normal</option>
                                  {investments.map((inv) => (
                                    <option key={inv.id} value={inv.id}>
                                      Inversión: ${inv.amount.toLocaleString()} - {inv.description || 'Capital'}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </section>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Mensaje de error visible */}
        {formError && (
          <div
            role="alert"
            className="shrink-0 mx-5 sm:mx-8 mb-3 flex items-start gap-3 p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-base font-semibold text-[#DC2626] dark:text-red-300"
          >
            <AlertCircle size={22} className="shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        {/* Boton principal fijo abajo */}
        {step === 2 && (
          <div className="shrink-0 px-5 sm:px-8 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-white/[0.08] bg-white dark:bg-[#161618]">
            <button
              type="submit"
              disabled={grossNum <= 0}
              className="w-full min-h-[60px] bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500 text-white font-bold text-xl rounded-[20px] active:scale-[0.98] transition"
            >
              Continuar
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="shrink-0 px-5 sm:px-8 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-white/[0.08] bg-white dark:bg-[#161618]">
            <button
              type="submit"
              disabled={loading || profiles.length === 0}
              className="w-full min-h-[64px] bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-bold text-xl rounded-[20px] active:scale-[0.98] transition flex items-center justify-center gap-3"
            >
              {loading ? (
                <>
                  <span className="w-6 h-6 border-[3px] border-white/40 border-t-white rounded-full animate-spin" />
                  Guardando...
                </>
              ) : (
                <>
                  <Check size={26} strokeWidth={3} />
                  Guardar registro
                </>
              )}
            </button>
          </div>
        )}
      </form>
    </div>
  );
};
