import { useState, useEffect, useCallback, useRef } from 'react';
import { Sparkles, RefreshCw, TrendingUp, AlertTriangle, Lightbulb, MessageCircle } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { useAIFinancialContext } from '../../hooks/useAIFinancialContext';
import { generateDailyBriefing, type DailyBriefingResult } from '../../services/freellmService';
import { getTodayColombia } from '../../utils/dateUtils';

interface DailyAIBriefingProps {
  onOpenChat: () => void;
}

export const DailyAIBriefing = ({ onOpenChat }: DailyAIBriefingProps) => {
  const { currentProfile } = useAppStore();
  const { aiContext, loading: contextLoading, hasData } = useAIFinancialContext();

  const [briefing, setBriefing] = useState<DailyBriefingResult | null>(null);
  const [loadingAI, setLoadingAI] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fetchedKeyRef = useRef<string | null>(null);

  const todayColombia = getTodayColombia();
  const cacheKey = currentProfile?.id ? `sofilu_ai_briefing_${currentProfile.id}_${todayColombia}` : '';

  const fetchBriefing = useCallback(
    async (force = false) => {
      if (!cacheKey) return;

      if (!force) {
        try {
          const cached = localStorage.getItem(cacheKey);
          if (cached) {
            const parsed = JSON.parse(cached) as DailyBriefingResult;
            if (parsed?.pulso && parsed?.fuga && parsed?.consejo) {
              setBriefing(parsed);
              setErrorMsg('');
              return;
            }
          }
        } catch {
          // Ignorar cache corrupto
        }
      }

      setLoadingAI(true);
      setErrorMsg('');
      try {
        const result = await generateDailyBriefing(aiContext);
        setBriefing(result);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(result));
        } catch {
          // Ignorar errores de cuota de localStorage
        }
      } catch (err: any) {
        setErrorMsg(err?.message || 'No se pudo generar el resumen diario.');
      } finally {
        setLoadingAI(false);
      }
    },
    [aiContext, cacheKey]
  );

  // Al cargar el contexto del dia y perfil por primera vez, usar cache o consultar una vez
  useEffect(() => {
    if (contextLoading || !cacheKey) return;
    if (fetchedKeyRef.current === cacheKey) return;
    fetchedKeyRef.current = cacheKey;

    if (!hasData) {
      setBriefing({
        pulso: 'Aún no tienes movimientos registrados en este espacio. Registra tu primera venta o gasto para activar el análisis.',
        fuga: 'Sin alertas de fuga por ahora.',
        consejo: 'Empieza registrando tus gastos fijos del mes para conocer tu saldo libre real.',
        generatedAt: new Date().toISOString(),
      });
      return;
    }

    fetchBriefing(false);
  }, [contextLoading, cacheKey, hasData, fetchBriefing]);

  return (
    <section
      className="rounded-[27px] p-[1.5px] bg-gradient-to-br from-[#1A73E8]/35 via-indigo-400/25 to-sky-400/35 dark:from-[#1A73E8]/45 dark:via-indigo-500/30 dark:to-sky-500/35 shadow-[0_2px_12px_rgba(0,0,0,0.03)]"
      aria-labelledby="briefing-ia-titulo"
    >
      <div className="bg-white dark:bg-[#141416] rounded-[25.5px] p-4 sm:p-5 space-y-3.5">
        {/* Cabecera */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#1A73E8]/15 to-indigo-500/15 text-[#1A73E8] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <Sparkles size={16} strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <h2 id="briefing-ia-titulo" className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Resumen Diario IA
              </h2>
              <p className="text-[11px] font-medium text-slate-400 dark:text-zinc-500 truncate">
                Análisis inteligente · {currentProfile?.name || 'SofiLu'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => fetchBriefing(true)}
              disabled={loadingAI || contextLoading}
              className="w-8 h-8 rounded-full bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-500 dark:text-zinc-400 hover:text-[#1A73E8] flex items-center justify-center active:scale-90 transition disabled:opacity-50"
              title="Actualizar análisis"
              aria-label="Actualizar análisis"
            >
              <RefreshCw size={14} className={loadingAI ? 'animate-spin text-[#1A73E8]' : ''} />
            </button>
            <button
              type="button"
              onClick={onOpenChat}
              className="h-8 px-3 rounded-full bg-[#1A73E8]/10 hover:bg-[#1A73E8]/15 text-[#1A73E8] dark:text-[#60A5FA] text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition"
            >
              <MessageCircle size={13} strokeWidth={2.3} />
              <span>Preguntar</span>
            </button>
          </div>
        </div>

        {/* Cuerpo: Carga, Error o 3 Bloques */}
        {loadingAI || contextLoading ? (
          <div className="space-y-2.5 py-1">
            <div className="h-14 rounded-2xl bg-[#EEF2F6] dark:bg-[#1F1F23] animate-pulse" />
            <div className="h-14 rounded-2xl bg-[#EEF2F6] dark:bg-[#1F1F23] animate-pulse" />
            <div className="h-14 rounded-2xl bg-[#EEF2F6] dark:bg-[#1F1F23] animate-pulse" />
          </div>
        ) : errorMsg ? (
          <div className="rounded-2xl bg-rose-500/10 p-3.5 flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400 leading-relaxed">{errorMsg}</p>
            <button
              type="button"
              onClick={() => fetchBriefing(true)}
              className="h-8 px-3 rounded-full bg-white dark:bg-[#1F1F23] text-xs font-semibold text-rose-600 dark:text-rose-400 shrink-0 active:scale-95 transition"
            >
              Reintentar
            </button>
          </div>
        ) : briefing ? (
          <div className="grid grid-cols-1 gap-2.5">
            {/* Bloque 1: Pulso de Ventas y Gastos */}
            <div className="rounded-2xl bg-[#EEF2F6]/75 dark:bg-[#1F1F23] p-3 flex items-start gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                <TrendingUp size={14} strokeWidth={2.4} />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Pulso de ventas y gastos
                </p>
                <p className="text-sm font-medium text-slate-800 dark:text-zinc-200 leading-snug mt-0.5">
                  {briefing.pulso}
                </p>
              </div>
            </div>

            {/* Bloque 2: Alerta de Fuga */}
            <div className="rounded-2xl bg-[#EEF2F6]/75 dark:bg-[#1F1F23] p-3 flex items-start gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
                <AlertTriangle size={14} strokeWidth={2.4} />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  Alerta de fuga
                </p>
                <p className="text-sm font-medium text-slate-800 dark:text-zinc-200 leading-snug mt-0.5">
                  {briefing.fuga}
                </p>
              </div>
            </div>

            {/* Bloque 3: Consejo de Inversion / Accion */}
            <div className="rounded-2xl bg-[#EEF2F6]/75 dark:bg-[#1F1F23] p-3 flex items-start gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-[#1A73E8]/12 text-[#1A73E8] dark:text-[#60A5FA] flex items-center justify-center shrink-0 mt-0.5">
                <Lightbulb size={14} strokeWidth={2.4} />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1A73E8] dark:text-[#60A5FA]">
                  Consejo de acción
                </p>
                <p className="text-sm font-medium text-slate-800 dark:text-zinc-200 leading-snug mt-0.5">
                  {briefing.consejo}
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
};
