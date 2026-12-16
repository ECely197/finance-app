import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppStore, type TransactionPreset } from '../../store/useAppStore';
import { createTransaction, getCategories, getInvestments, createSeparado } from '../../lib/firestore';
import { uploadSeparadoImage } from '../../lib/storage';
import { collection, query, orderBy, limit, getDocs } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import {
  Check,
  ChevronDown,
  Image as ImageIcon,
  AlertCircle,
  Briefcase,
  User as UserIcon,
  SlidersHorizontal,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePaymentMethods } from '../../hooks/usePaymentMethods';
import { getTodayColombia, createColombiaDateTime, parseSafeDate } from '../../utils/dateUtils';

type Segment = 'venta' | 'gasto' | 'inversion';
type ExpenseSubType = 'gasto_variable' | 'gasto_fijo' | 'gasto_innecesario';

const SEGMENTS: { id: Segment; label: string; activeText: string }[] = [
  { id: 'venta', label: 'Venta', activeText: 'text-emerald-600 dark:text-emerald-400' },
  { id: 'gasto', label: 'Gasto', activeText: 'text-rose-600 dark:text-rose-400' },
  { id: 'inversion', label: 'Inversión', activeText: 'text-[#1A73E8] dark:text-[#60A5FA]' },
];

const EXPENSE_SUBTYPES: { id: ExpenseSubType; label: string }[] = [
  { id: 'gasto_variable', label: 'Del día' },
  { id: 'gasto_fijo', label: 'Gasto fijo' },
  { id: 'gasto_innecesario', label: 'Evitable' },
];

const formatDigits = (digits: string) =>
  digits ? new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(Number(digits)) : '';

const onlyDigits = (value: string) => value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 12);

const resolveInitialSegment = (preset?: TransactionPreset | null): Segment => {
  if (!preset) return 'venta';
  if (preset.type === 'inversion') return 'inversion';
  if (preset.type === 'gasto_fijo' || preset.type === 'gasto_variable') return 'gasto';
  return 'venta';
};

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

  // Segmento principal y subtipo de gasto
  const [segment, setSegment] = useState<Segment>(() => resolveInitialSegment(preset));
  const [expenseSubType, setExpenseSubType] = useState<ExpenseSubType>(
    preset?.type === 'gasto_fijo' ? 'gasto_fijo' : 'gasto_variable'
  );

  // Tipo real persistido en Firestore
  const type = segment === 'venta' ? 'ingreso' : segment === 'inversion' ? 'inversion' : expenseSubType;

  // Estados del formulario
  const [selectedProfileId, setSelectedProfileId] = useState(currentProfile?.id || '');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => getTodayColombia());
  const [categoryId, setCategoryId] = useState('');
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [inversionIdRelacionada, setInversionIdRelacionada] = useState('');

  // Metodo de pago y pasarelas (solo Venta)
  const [paymentMethod, setPaymentMethod] = useState(preset?.type === 'apartado' ? 'apartado' : 'contado');
  const [customCommissionRate, setCustomCommissionRate] = useState<string>('');
  const [disbursementStatus, setDisbursementStatus] = useState<'desembolsado' | 'pendiente'>('desembolsado');

  // Apartados
  const [valorTotal, setValorTotal] = useState('');
  const [fotoProd, setFotoProd] = useState<File | null>(null);

  // Datos
  const [categories, setCategories] = useState<any[]>([]);
  const [investments, setInvestments] = useState<any[]>([]);

  // UI
  const [loading, setLoading] = useState(false);
  const [successAnim, setSuccessAnim] = useState(false);
  const [formError, setFormError] = useState('');
  const [showOptional, setShowOptional] = useState(false);

  const handleSegmentChange = (next: Segment) => {
    if (next === segment) return;
    const prevIsIncome = segment === 'venta' || segment === 'inversion';
    const nextIsIncome = next === 'venta' || next === 'inversion';
    if (prevIsIncome !== nextIsIncome) {
      setSelectedCategoryIds([]);
      setCategoryId('');
    }
    setSegment(next);
    if (next !== 'venta') {
      setPaymentMethod('contado');
    }
    setFormError('');
  };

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

        // Ordenar por frecuencia de uso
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

  const grossNum = parseFloat(amount) || 0;
  const activeRateNum =
    customCommissionRate !== '' ? parseFloat(customCommissionRate) || 0 : activeMethodConfig?.commissionPercent || 0;

  const gatewayBreakdown = useMemo(() => {
    const saleDate = parseSafeDate(date);
    return calculatePaymentBreakdown(grossNum, activeRateNum, activeMethodConfig?.disbursementDays || 0, saleDate);
  }, [grossNum, activeRateNum, activeMethodConfig, date, calculatePaymentBreakdown]);

  const valorTotalNum = parseFloat(valorTotal) || 0;
  const saldoPendienteSeparado = Math.max(0, valorTotalNum - grossNum);

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 0,
    }).format(val || 0);

  const formatShortDate = (d: Date) =>
    d.toLocaleDateString('es-CO', {
      day: 'numeric',
      month: 'short',
      timeZone: 'America/Bogota',
    });

  const shortMethodName = (id: string, name: string) => {
    if (id === 'contado') return 'Contado';
    if (id === 'tarjeta') return 'Tarjeta';
    return name;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedProfileId) return;

    if (grossNum <= 0) {
      setFormError('Ingresa un monto mayor a $0.');
      return;
    }

    const effectiveCatIds = selectedCategoryIds.length > 0 ? selectedCategoryIds : categoryId ? [categoryId] : [];
    if (effectiveCatIds.length === 0) {
      setFormError('Selecciona al menos una categoría.');
      return;
    }

    if (type === 'ingreso' && isSeparado && (!valorTotal || Number(valorTotal) <= 0)) {
      setFormError('Ingresa el valor total del apartado.');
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

      const txPayload: any = {
        amount: finalAmount,
        type: type as any,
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
          txPayload.amount = gatewayBreakdown.netAmount;
        } else {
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
      }, 900);
    } catch (error) {
      console.error(error);
      setFormError('No se pudo guardar el movimiento.');
    } finally {
      setLoading(false);
    }
  };

  const amountColor =
    segment === 'venta'
      ? 'text-emerald-600 dark:text-emerald-400'
      : segment === 'inversion'
      ? 'text-[#1A73E8] dark:text-[#60A5FA]'
      : 'text-rose-600 dark:text-rose-400';

  const inputCompact =
    'w-full h-11 px-3.5 bg-[#EEF2F6] dark:bg-[#1F1F23] border border-transparent focus:border-[#1A73E8] rounded-xl text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none transition-colors';

  return (
    <div className="w-full flex flex-col relative overflow-hidden bg-white dark:bg-[#141416] max-h-[88dvh]">
      {/* Confirmacion breve */}
      <AnimatePresence>
        {successAnim && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[60] bg-white/95 dark:bg-[#141416]/95 flex flex-col items-center justify-center px-6 text-center"
            role="status"
            aria-live="polite"
          >
            <motion.div
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 26 }}
              className="w-16 h-16 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mb-3"
            >
              <Check size={32} strokeWidth={3} />
            </motion.div>
            <p className="text-lg font-bold text-slate-900 dark:text-white">Guardado</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cabecera: Segmented Control con layoutId */}
      <div className="shrink-0 px-5 pt-3 pb-2 pr-14">
        <div
          className="grid grid-cols-3 p-1 rounded-full bg-[#EEF2F6] dark:bg-[#1F1F23]"
          role="tablist"
          aria-label="Tipo de movimiento"
        >
          {SEGMENTS.map((seg) => {
            const active = segment === seg.id;
            return (
              <button
                key={seg.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSegmentChange(seg.id)}
                className={`relative h-9 rounded-full text-sm font-semibold transition-colors ${
                  active ? seg.activeText : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="tx-segment-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-white dark:bg-[#2C2C30] shadow-xs"
                  />
                )}
                <span className="relative z-10">{seg.label}</span>
              </button>
            );
          })}
        </div>

        {/* Sub-selector compacto solo cuando es Gasto */}
        {segment === 'gasto' && (
          <div className="flex items-center gap-1.5 mt-2.5">
            {EXPENSE_SUBTYPES.map((sub) => {
              const active = expenseSubType === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setExpenseSubType(sub.id)}
                  className={`h-8 px-3 rounded-full text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                      : 'bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {sub.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-5 pt-2 pb-4 space-y-4">

          {/* Monto grande pero proporcionado */}
          <div className="bg-[#EEF2F6]/70 dark:bg-[#1F1F23] rounded-[22px] px-4 py-4">
            <label htmlFor="tx-amount" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 text-center mb-1">
              {isSeparado ? 'Abono inicial' : isCreditGateway ? 'Valor bruto de venta' : 'Monto'}
            </label>
            <div className="flex items-center justify-center gap-1.5">
              <span className={`text-2xl font-bold ${amountColor}`}>$</span>
              <input
                id="tx-amount"
                type="text"
                inputMode="numeric"
                autoFocus
                autoComplete="off"
                value={formatDigits(amount)}
                onChange={(e) => {
                  setAmount(onlyDigits(e.target.value));
                  setFormError('');
                }}
                placeholder="0"
                className="w-full max-w-[240px] bg-transparent text-3xl font-bold tabular-nums text-center text-slate-900 dark:text-white placeholder:text-slate-300 dark:placeholder:text-zinc-600 outline-none"
              />
            </div>
          </div>

          {/* Categorias (multi-seleccion) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Categorías {selectedCategoryIds.length > 1 ? `(${selectedCategoryIds.length})` : ''}
              </span>
            </div>
            {filteredCategories.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/10 p-4 text-center">
                <p className="text-sm text-slate-500 dark:text-zinc-400 mb-2">Sin categorías creadas.</p>
                <button
                  type="button"
                  onClick={() => {
                    if (onComplete) onComplete();
                    navigate('/settings');
                  }}
                  className="h-9 px-4 rounded-full bg-[#1A73E8] text-white text-xs font-semibold"
                >
                  Configurar categorías
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {filteredCategories.map((cat) => {
                  const selected =
                    selectedCategoryIds.includes(cat.id) ||
                    (selectedCategoryIds.length === 0 && categoryId === cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleCategory(cat.id)}
                      aria-pressed={selected}
                      className={`h-9 px-3.5 rounded-full text-sm font-medium flex items-center gap-1.5 transition-all active:scale-95 ${
                        selected
                          ? 'bg-[#1A73E8] text-white font-semibold'
                          : 'bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-700 dark:text-zinc-300 hover:bg-slate-200/80 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {selected && <Check size={14} strokeWidth={2.8} />}
                      <span>{cat.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Metodo de pago (solo Venta) */}
          {segment === 'venta' && (
            <div className="space-y-2">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Método de pago
              </span>
              <div className="flex flex-wrap gap-2">
                {methods.map((method) => {
                  const selected = paymentMethod === method.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setPaymentMethod(method.id)}
                      aria-pressed={selected}
                      className={`h-9 px-3.5 rounded-full text-sm font-medium flex items-center gap-1.5 transition-all active:scale-95 ${
                        selected
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 ring-1 ring-emerald-500/40 font-semibold'
                          : 'bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-700 dark:text-zinc-300 hover:bg-slate-200/80 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <span>{shortMethodName(method.id, method.name)}</span>
                      {method.isCreditGateway && (
                        <span className="text-[11px] opacity-75 tabular-nums">{method.commissionPercent}%</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Linea compacta de liquidacion si es credito */}
              {isCreditGateway && grossNum > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#1A73E8]/8 dark:bg-[#1A73E8]/15 text-xs">
                  <span className="font-semibold text-[#1A73E8] dark:text-[#60A5FA] tabular-nums">
                    Neto: {formatCurrency(gatewayBreakdown.netAmount)} (-{gatewayBreakdown.commissionPercent}%)
                  </span>
                  <span className="text-slate-600 dark:text-zinc-300 font-medium">
                    {gatewayBreakdown.disbursementDays === 0
                      ? 'Desembolso hoy'
                      : `Llega aprox. ${formatShortDate(gatewayBreakdown.estimatedDisbursementDate)} (${gatewayBreakdown.disbursementDays}d)`}
                  </span>
                </div>
              )}

              {/* Campos compactos de Apartado */}
              {isSeparado && (
                <div className="p-3.5 rounded-2xl bg-[#EEF2F6]/80 dark:bg-[#1F1F23] space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="apartado-total" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                        Valor total ($)
                      </label>
                      <input
                        id="apartado-total"
                        type="text"
                        inputMode="numeric"
                        value={formatDigits(valorTotal)}
                        onChange={(e) => setValorTotal(onlyDigits(e.target.value))}
                        placeholder="0"
                        className="w-full h-10 px-3 bg-white dark:bg-[#141416] rounded-xl text-sm font-bold tabular-nums text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#1A73E8]/40"
                      />
                    </div>
                    <div>
                      <label htmlFor="apartado-cliente" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                        Cliente / Producto
                      </label>
                      <input
                        id="apartado-cliente"
                        type="text"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Ej. María - Vestido M"
                        className="w-full h-10 px-3 bg-white dark:bg-[#141416] rounded-xl text-sm font-medium text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#1A73E8]/40"
                      />
                    </div>
                  </div>
                  {valorTotalNum > 0 && (
                    <p className="text-xs font-medium text-slate-600 dark:text-zinc-400 tabular-nums">
                      Saldo pendiente: <span className="font-bold text-slate-900 dark:text-white">{formatCurrency(saldoPendienteSeparado)}</span>
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Detalles opcionales colapsados */}
          <div>
            <button
              type="button"
              onClick={() => setShowOptional((v) => !v)}
              aria-expanded={showOptional}
              className="w-full h-10 px-3.5 rounded-xl bg-[#EEF2F6]/60 dark:bg-[#1F1F23]/70 hover:bg-[#EEF2F6] dark:hover:bg-[#1F1F23] flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-zinc-300 transition-colors"
            >
              <span className="flex items-center gap-2">
                <SlidersHorizontal size={14} className="text-[#1A73E8] dark:text-[#60A5FA]" />
                Nota / Fecha / Comisión
              </span>
              <ChevronDown size={15} className={`transition-transform ${showOptional ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence initial={false}>
              {showOptional && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="pt-3 space-y-3">
                    {!isSeparado && (
                      <div>
                        <label htmlFor="tx-note" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                          Nota
                        </label>
                        <input
                          id="tx-note"
                          type="text"
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          placeholder="Detalle opcional..."
                          className={inputCompact}
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="tx-date" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                          Fecha
                        </label>
                        <input
                          id="tx-date"
                          type="date"
                          required
                          value={date}
                          onChange={(e) => setDate(e.target.value)}
                          className={inputCompact}
                        />
                      </div>

                      {isCreditGateway && (
                        <div>
                          <label htmlFor="tx-rate" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                            Comisión (%)
                          </label>
                          <input
                            id="tx-rate"
                            type="number"
                            inputMode="decimal"
                            step="0.1"
                            min="0"
                            max="100"
                            value={customCommissionRate}
                            onChange={(e) => setCustomCommissionRate(e.target.value)}
                            className={`${inputCompact} tabular-nums`}
                          />
                        </div>
                      )}
                    </div>

                    {isCreditGateway && (
                      <div className="flex items-center justify-between gap-2 bg-[#EEF2F6] dark:bg-[#1F1F23] rounded-xl p-1">
                        <button
                          type="button"
                          onClick={() => setDisbursementStatus('pendiente')}
                          className={`flex-1 h-9 rounded-lg text-xs font-semibold transition-colors ${
                            disbursementStatus === 'pendiente'
                              ? 'bg-white dark:bg-[#2C2C30] text-amber-600 dark:text-amber-400 shadow-xs'
                              : 'text-slate-500 dark:text-zinc-400'
                          }`}
                        >
                          Pendiente
                        </button>
                        <button
                          type="button"
                          onClick={() => setDisbursementStatus('desembolsado')}
                          className={`flex-1 h-9 rounded-lg text-xs font-semibold transition-colors ${
                            disbursementStatus === 'desembolsado'
                              ? 'bg-white dark:bg-[#2C2C30] text-emerald-600 dark:text-emerald-400 shadow-xs'
                              : 'text-slate-500 dark:text-zinc-400'
                          }`}
                        >
                          Ya desembolsado
                        </button>
                      </div>
                    )}

                    {isSeparado && (
                      <label className="h-11 flex items-center justify-center gap-2 border border-dashed border-slate-300 dark:border-white/15 rounded-xl px-3 text-xs font-semibold text-slate-600 dark:text-zinc-300 cursor-pointer">
                        <ImageIcon size={16} />
                        <span className="truncate">{fotoProd ? fotoProd.name : 'Adjuntar foto del producto'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => setFotoProd(e.target.files?.[0] || null)}
                        />
                      </label>
                    )}

                    {profiles.length > 1 && (
                      <div>
                        <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                          Espacio
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {profiles.map((p) => {
                            const selected = selectedProfileId === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => setSelectedProfileId(p.id)}
                                className={`h-9 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                                  selected
                                    ? 'bg-[#1A73E8]/12 text-[#1A73E8] dark:text-[#60A5FA]'
                                    : 'bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-600 dark:text-zinc-400'
                                }`}
                              >
                                {p.type === 'Business' ? <Briefcase size={13} /> : <UserIcon size={13} />}
                                {p.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {showInvestmentLink && investments.length > 0 && (
                      <div>
                        <label htmlFor="tx-roi" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                          Vincular a inversión (ROI)
                        </label>
                        <select
                          id="tx-roi"
                          value={inversionIdRelacionada}
                          onChange={(e) => setInversionIdRelacionada(e.target.value)}
                          className={inputCompact}
                        >
                          <option value="">Venta independiente</option>
                          {investments.map((inv) => (
                            <option key={inv.id} value={inv.id}>
                              ${inv.amount.toLocaleString()} - {inv.description || 'Capital'}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Error */}
        {formError && (
          <div
            role="alert"
            className="shrink-0 mx-5 mb-2 flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-rose-500/10 text-xs font-semibold text-rose-600 dark:text-rose-400"
          >
            <AlertCircle size={15} className="shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Footer fijo (Thumb Zone) */}
        <div className="shrink-0 px-5 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-200/60 dark:border-white/[0.06] bg-white dark:bg-[#141416]">
          <button
            type="submit"
            disabled={loading || profiles.length === 0}
            className="w-full h-12 bg-[#1A73E8] hover:bg-[#1557B0] disabled:opacity-50 text-white font-semibold text-[15px] rounded-full shadow-sm active:scale-[0.98] transition flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                Guardando...
              </>
            ) : (
              <>
                <Check size={18} strokeWidth={2.5} />
                Guardar
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
