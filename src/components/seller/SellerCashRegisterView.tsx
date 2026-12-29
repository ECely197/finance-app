import { useState, useEffect, useMemo } from 'react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAppStore } from '../../store/useAppStore';
import {
  subscribeTodayShift,
  openLocalShift,
  type LocalShift,
} from '../../services/businessService';
import { subscribeTodayStoreVisits, type StoreVisit } from '../../services/visitService';
import { CustomerConversionCard } from '../visits/CustomerConversionCard';
import {
  Store,
  Plus,
  Minus,
  Clock,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
  CreditCard,
  Package,
  ShieldCheck,
} from 'lucide-react';
import {
  getTodayColombia,
  formatToColombiaDate,
  formatHumanDateTime,
} from '../../utils/dateUtils';

export const SellerCashRegisterView = () => {
  const {
    user,
    businessId,
    ownerUid,
    currentProfile,
    userDisplayName,
    openTransactionModal,
  } = useAppStore();

  const effectiveBusinessId = businessId || ownerUid || '';
  const effectiveOwnerUid = ownerUid || businessId || '';

  const [todayShift, setTodayShift] = useState<LocalShift | null>(null);
  const [openingShift, setOpeningShift] = useState(false);
  const [myTodayTxs, setMyTodayTxs] = useState<any[]>([]);
  const [loadingTxs, setLoadingTxs] = useState(true);
  const [todayVisits, setTodayVisits] = useState<StoreVisit[]>([]);

  const todayColombia = getTodayColombia();

  // Escuchar apertura del local hoy
  useEffect(() => {
    if (!effectiveBusinessId) return;
    return subscribeTodayShift(effectiveBusinessId, setTodayShift);
  }, [effectiveBusinessId]);

  // Escuchar visitas de clientes al local hoy
  useEffect(() => {
    if (!effectiveBusinessId) return;
    return subscribeTodayStoreVisits(effectiveBusinessId, setTodayVisits);
  }, [effectiveBusinessId]);

  // Escuchar ÚNICAMENTE transacciones creadas por este vendedor hoy
  useEffect(() => {
    if (!user || !effectiveOwnerUid || !currentProfile) {
      setMyTodayTxs([]);
      setLoadingTxs(false);
      return;
    }

    setLoadingTxs(true);
    const txRef = collection(db, `users/${effectiveOwnerUid}/profiles/${currentProfile.id}/transactions`);
    const q = query(txRef, where('createdByUid', '==', user.uid));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) }))
          .filter((tx) => formatToColombiaDate(tx.date) === todayColombia)
          .sort((a, b) => {
            const dA = a.date?.toDate ? a.date.toDate().getTime() : (a.date?.seconds ? a.date.seconds * 1000 : 0);
            const dB = b.date?.toDate ? b.date.toDate().getTime() : (b.date?.seconds ? b.date.seconds * 1000 : 0);
            return dB - dA;
          });
        setMyTodayTxs(list);
        setLoadingTxs(false);
      },
      (err) => {
        console.error('[SellerCaja] Error leyendo movimientos del día:', err);
        setLoadingTxs(false);
      }
    );

    return () => unsub();
  }, [user, effectiveOwnerUid, currentProfile, todayColombia]);

  const handleOpenLocal = async () => {
    if (!user || !effectiveBusinessId || openingShift) return;
    setOpeningShift(true);
    try {
      await openLocalShift({
        businessId: effectiveBusinessId,
        sellerUid: user.uid,
        sellerName: userDisplayName || user.email || 'Vendedor',
      });
    } catch (err) {
      console.error('[SellerCaja] Error al abrir local:', err);
    } finally {
      setOpeningShift(false);
    }
  };

  const myTodaySales = useMemo(
    () => myTodayTxs.filter((tx) => tx.type === 'ingreso'),
    [myTodayTxs]
  );

  const totalSalesToday = useMemo(
    () => myTodaySales.reduce((sum, tx) => sum + (Number(tx.grossAmount ?? tx.amount) || 0), 0),
    [myTodaySales]
  );

  const formatCurrency = (val: number) =>
    `$${Math.abs(val || 0).toLocaleString('es-CO', { minimumFractionDigits: 0 })}`;

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4 pb-8">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            {currentProfile?.name || 'Punto de venta'} · {userDisplayName}
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            Caja del Día
          </h1>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EEF2F6] dark:bg-[#1F1F23] text-xs font-semibold text-slate-600 dark:text-zinc-300">
          <ShieldCheck size={13} className="text-[#1A73E8]" />
          Modo Vendedor
        </span>
      </div>

      {/* 1. Tarjeta de Apertura de Local */}
      {!todayShift ? (
        <section className="rounded-[26px] p-[1.5px] bg-gradient-to-br from-[#1A73E8]/40 via-indigo-400/25 to-emerald-400/35 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
          <div className="bg-white dark:bg-[#141416] rounded-[24.5px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="w-11 h-11 rounded-2xl bg-[#1A73E8]/12 text-[#1A73E8] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                <Store size={22} strokeWidth={2.2} />
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Aún no has registrado la apertura de hoy
                </h2>
                <p className="text-xs font-medium text-slate-500 dark:text-zinc-400 mt-0.5">
                  Registra tu hora de entrada antes de comenzar a facturar.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleOpenLocal}
              disabled={openingShift}
              className="h-11 px-5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white font-semibold text-sm flex items-center justify-center gap-2 shrink-0 active:scale-95 transition disabled:opacity-50"
            >
              <Store size={16} />
              <span>{openingShift ? 'Registrando...' : 'Abrir local ahora'}</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="app-card px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 size={17} />
            </span>
            <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-zinc-200 truncate">
              Local abierto a las <b className="text-slate-900 dark:text-white">{todayShift.openedTimeBogota}</b> por{' '}
              <b className="text-slate-900 dark:text-white">{todayShift.sellerName}</b>
            </p>
          </div>
          <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">Activo</span>
        </div>
      )}

      {/* 2. Acciones rápidas permitidas: Solo Venta y Gasto del día */}
      <section className="app-card p-5 space-y-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Tus ventas de hoy ({myTodaySales.length})
          </span>
          <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            +{formatCurrency(totalSalesToday)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => openTransactionModal({ type: 'ingreso' })}
            className="h-12 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-1.5 shadow-xs active:scale-[0.97] transition"
          >
            <Plus size={18} strokeWidth={2.5} />
            <span>Registrar Venta</span>
          </button>
          <button
            type="button"
            onClick={() => openTransactionModal({ type: 'gasto_variable' })}
            className="h-12 px-4 rounded-full bg-rose-500/12 hover:bg-rose-500/18 text-rose-600 dark:text-rose-400 font-semibold text-sm flex items-center justify-center gap-1.5 active:scale-[0.97] transition"
          >
            <Minus size={18} strokeWidth={2.5} />
            <span>Registrar Gasto</span>
          </button>
        </div>
      </section>

      {/* 3. Tráfico y Conversión del día */}
      <CustomerConversionCard
        visits={todayVisits}
        salesCount={myTodaySales.length}
        periodLabel="Hoy"
        canDelete={false}
        showInlineRegister={true}
      />

      {/* 4. Lista estricta: Solo tus ventas registradas hoy (sin Editar ni Eliminar) */}
      <section className="app-card overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-white/[0.06] flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Mis registros de hoy ({todayColombia})
          </h2>
          <span className="text-xs font-medium text-slate-400 dark:text-zinc-500">Solo lectura</span>
        </div>

        {loadingTxs ? (
          <div className="flex justify-center items-center h-36">
            <div className="w-7 h-7 border-[3px] border-slate-200 dark:border-zinc-800 border-t-[#1A73E8] rounded-full animate-spin" />
          </div>
        ) : myTodayTxs.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-500 dark:text-zinc-400">
              Aún no has registrado ventas ni gastos hoy.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {myTodayTxs.map((tx) => {
              const isIncome = tx.type === 'ingreso';
              const categoriesLabel = Array.isArray(tx.categories) && tx.categories.length > 0
                ? tx.categories.join(' · ')
                : tx.category || 'General';
              const title = tx.description || categoriesLabel;
              const methodLabel =
                tx.paymentMethod === 'addi'
                  ? 'Addi'
                  : tx.paymentMethod === 'sistecredito'
                  ? 'Sistecrédito'
                  : tx.paymentMethod === 'tarjeta'
                  ? 'Tarjeta'
                  : tx.paymentMethod === 'apartado'
                  ? 'Apartado'
                  : isIncome
                  ? 'Contado'
                  : '';

              return (
                <li key={tx.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isIncome
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isIncome ? <ArrowUpRight size={18} /> : <ArrowDownRight size={18} />}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{title}</p>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Clock size={11} />
                          {formatHumanDateTime(tx.date)}
                        </span>
                        {methodLabel && (
                          <span className="inline-flex items-center gap-1 font-medium">
                            {tx.paymentMethod === 'apartado' ? <Package size={11} /> : <CreditCard size={11} />}
                            {methodLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`text-sm font-bold tabular-nums whitespace-nowrap shrink-0 ${
                      isIncome
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {isIncome ? '+' : '-'}
                    {formatCurrency(tx.amount)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
