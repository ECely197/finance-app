import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  MessageSquare,
  ShoppingBag,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import {
  calculateConversionStats,
  deleteStoreVisit,
  recordStoreVisit,
  type StoreVisit,
} from '../../services/visitService';

interface CustomerConversionCardProps {
  visits: StoreVisit[];
  salesCount: number;
  periodLabel?: string;
  canDelete?: boolean;
  showInlineRegister?: boolean;
}

export const CustomerConversionCard = ({
  visits,
  salesCount,
  periodLabel = 'Hoy',
  canDelete = false,
  showInlineRegister = true,
}: CustomerConversionCardProps) => {
  const { user, businessId, ownerUid, currentProfile, userDisplayName } = useAppStore();
  const effectiveBusinessId = businessId || ownerUid || user?.uid || '';

  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const stats = useMemo(
    () => calculateConversionStats(visits.length, salesCount),
    [visits.length, salesCount]
  );

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !effectiveBusinessId || saving) return;

    setSaving(true);
    try {
      await recordStoreVisit({
        businessId: effectiveBusinessId,
        profileId: currentProfile?.id,
        createdByUid: user.uid,
        createdByName: userDisplayName || user.displayName || user.email || 'Usuario',
        comment,
      });
      setComment('');
    } catch (err) {
      console.error('[CustomerConversionCard] Error registrando visita:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (visitId: string) => {
    if (!effectiveBusinessId || deletingId) return;
    setDeletingId(visitId);
    try {
      await deleteStoreVisit(effectiveBusinessId, visitId);
    } catch (err) {
      console.error('[CustomerConversionCard] Error eliminando visita:', err);
    } finally {
      setDeletingId(null);
    }
  };

  const commentsCount = useMemo(
    () => visits.filter((v) => Boolean(v.comment && v.comment.trim())).length,
    [visits]
  );

  return (
    <section className="app-card p-5 space-y-4">
      {/* Encabezado */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-10 h-10 rounded-2xl bg-[#1A73E8]/12 text-[#1A73E8] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
            <Users size={20} strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight truncate">
              Tráfico y Conversión de Clientes
            </h2>
            <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              {periodLabel} · Compran vs. No compran
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF2F6] dark:bg-[#1F1F23] text-xs font-bold text-slate-800 dark:text-zinc-200 tabular-nums shrink-0">
          <Users size={13} className="text-[#1A73E8]" />
          {stats.totalVisits} {stats.totalVisits === 1 ? 'ingreso' : 'ingresos'}
        </span>
      </div>

      {/* Registro rápido en línea (1 clic + comentario opcional) */}
      {showInlineRegister && (
        <form onSubmit={handleQuickAdd} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            maxLength={140}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Comentario opcional (ej. solo mirando, buscaba talla...)"
            className="flex-1 h-11 px-3.5 rounded-full bg-[#F4F6F9] dark:bg-[#1F1F23] border border-slate-200/80 dark:border-white/[0.08] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#1A73E8]/40"
          />
          <button
            type="submit"
            disabled={saving}
            className="h-11 px-5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white font-semibold text-sm flex items-center justify-center gap-2 shrink-0 shadow-xs active:scale-[0.97] transition disabled:opacity-50"
          >
            <UserPlus size={17} strokeWidth={2.4} />
            <span>{saving ? 'Contando...' : 'Ingresó cliente (+1)'}</span>
          </button>
        </form>
      )}

      {/* Métricas de Conversión */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-[#F4F6F9] dark:bg-[#1F1F23] p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            <Users size={13} className="text-[#1A73E8]" />
            <span>Ingresaron</span>
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {stats.totalVisits}
          </p>
        </div>

        <div className="rounded-2xl bg-emerald-500/10 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            <UserCheck size={13} />
            <span>Compran</span>
          </div>
          <div className="flex items-baseline gap-1.5 mt-1">
            <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {stats.purchaseRate}%
            </p>
            <span className="text-xs font-semibold text-emerald-600/80 dark:text-emerald-400/80 tabular-nums">
              ({stats.totalPurchases})
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-amber-500/10 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
            <UserX size={13} />
            <span>No compran</span>
          </div>
          <div className="flex items-baseline gap-1.5 mt-1">
            <p className="text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
              {stats.nonPurchaseRate}%
            </p>
            <span className="text-xs font-semibold text-amber-600/80 dark:text-amber-400/80 tabular-nums">
              ({stats.nonPurchases})
            </span>
          </div>
        </div>
      </div>

      {/* Barra comparativa visual */}
      <div className="space-y-1.5">
        <div className="h-3 w-full rounded-full bg-slate-200 dark:bg-zinc-800 overflow-hidden flex">
          {stats.totalVisits > 0 ? (
            <>
              <div
                style={{ width: `${stats.purchaseRate}%` }}
                className="h-full bg-emerald-500 transition-all duration-300"
                title={`Compran: ${stats.purchaseRate}%`}
              />
              <div
                style={{ width: `${stats.nonPurchaseRate}%` }}
                className="h-full bg-amber-400 dark:bg-amber-500/80 transition-all duration-300"
                title={`No compran: ${stats.nonPurchaseRate}%`}
              />
            </>
          ) : (
            <div className="h-full w-full bg-slate-200 dark:bg-zinc-800" />
          )}
        </div>
        <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <ShoppingBag size={12} className="text-emerald-600 dark:text-emerald-400" />
            {stats.totalPurchases} {stats.totalPurchases === 1 ? 'venta' : 'ventas'} en el periodo
          </span>
          {stats.exceededVisits && stats.totalVisits > 0 && (
            <span className="text-amber-600 dark:text-amber-400">
              Hay más ventas que ingresos registrados
            </span>
          )}
        </div>
      </div>

      {/* Desplegable de historial de ingresos y comentarios */}
      {visits.length > 0 && (
        <div className="pt-1 border-t border-slate-100 dark:border-white/[0.06]">
          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className="w-full flex items-center justify-between py-1.5 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:text-[#1A73E8] transition"
          >
            <span className="inline-flex items-center gap-1.5">
              <MessageSquare size={13} />
              Ver detalle de ingresos ({visits.length})
              {commentsCount > 0 ? ` · ${commentsCount} con comentario` : ''}
            </span>
            {showHistory ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {showHistory && (
            <ul className="mt-2 max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-white/[0.06] pr-1">
              {visits.map((v) => (
                <li key={v.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-zinc-200">
                        <Clock size={11} className="text-slate-400" />
                        {v.dateStr} · {v.timeBogota}
                      </span>
                      <span className="text-slate-400 dark:text-zinc-500">· {v.createdByName}</span>
                    </div>
                    {v.comment ? (
                      <p className="text-xs text-slate-600 dark:text-zinc-300 mt-1 break-words">
                        “{v.comment}”
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-400 dark:text-zinc-500 italic mt-0.5">
                        Sin comentario
                      </p>
                    )}
                  </div>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(v.id)}
                      disabled={deletingId === v.id}
                      className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 transition shrink-0 disabled:opacity-50"
                      title="Eliminar registro"
                      aria-label="Eliminar registro"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};
