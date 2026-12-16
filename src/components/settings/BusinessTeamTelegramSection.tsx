import React, { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  Send,
  Copy,
  Check,
  CheckCircle2,
  Unlink,
  ShieldCheck,
  AlertCircle,
  KeyRound,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import {
  subscribeSellers,
  subscribeBusinessDoc,
  registerSellerAccount,
  toggleSellerAccess,
  generateTelegramLinkingCode,
  unlinkTelegram,
  type SellerRecord,
  type BusinessDoc,
} from '../../services/businessService';

export const BusinessTeamTelegramSection = () => {
  const { user, userRole, businessId, currentProfile } = useAppStore();
  const effectiveBusinessId = businessId || user?.uid || '';

  const [sellers, setSellers] = useState<SellerRecord[]>([]);
  const [businessDoc, setBusinessDoc] = useState<BusinessDoc | null>(null);

  // Form nuevo vendedor
  const [sellerName, setSellerName] = useState('');
  const [sellerEmail, setSellerEmail] = useState('');
  const [sellerPassword, setSellerPassword] = useState('');
  const [creatingSeller, setCreatingSeller] = useState(false);
  const [sellerFeedback, setSellerFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Telegram linking
  const [generatingCode, setGeneratingCode] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!effectiveBusinessId || userRole !== 'owner') return;
    const unsubSellers = subscribeSellers(effectiveBusinessId, setSellers);
    const unsubBiz = subscribeBusinessDoc(effectiveBusinessId, setBusinessDoc);
    return () => {
      unsubSellers();
      unsubBiz();
    };
  }, [effectiveBusinessId, userRole]);

  // Solo visible para el Dueño
  if (userRole !== 'owner' || !user) return null;

  const handleCreateSeller = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveBusinessId || !currentProfile) return;

    setCreatingSeller(true);
    setSellerFeedback(null);
    try {
      await registerSellerAccount({
        ownerUid: user.uid,
        businessId: effectiveBusinessId,
        profileId: currentProfile.id,
        name: sellerName,
        email: sellerEmail,
        password: sellerPassword,
      });
      setSellerName('');
      setSellerEmail('');
      setSellerPassword('');
      setSellerFeedback({ type: 'ok', text: 'Vendedor registrado. Ya puede iniciar sesión en Modo Caja.' });
      setTimeout(() => setSellerFeedback(null), 4500);
    } catch (err: any) {
      setSellerFeedback({ type: 'err', text: err?.message || 'No se pudo registrar el vendedor.' });
    } finally {
      setCreatingSeller(false);
    }
  };

  const handleToggleSeller = async (seller: SellerRecord) => {
    if (!effectiveBusinessId || togglingId) return;
    setTogglingId(seller.uid);
    try {
      await toggleSellerAccess(effectiveBusinessId, seller.uid, !seller.active);
    } catch (err) {
      console.error('Error cambiando estado del vendedor:', err);
    } finally {
      setTogglingId(null);
    }
  };

  const handleGenerateCode = async () => {
    if (!effectiveBusinessId || !user.email) return;
    setGeneratingCode(true);
    setCopied(false);
    try {
      await generateTelegramLinkingCode(effectiveBusinessId, user.email);
    } catch (err) {
      console.error('Error generando código Telegram:', err);
    } finally {
      setGeneratingCode(false);
    }
  };

  const handleUnlinkTelegram = async () => {
    if (!effectiveBusinessId) return;
    if (!window.confirm('¿Desvincular tu cuenta del bot de Telegram?')) return;
    setUnlinking(true);
    try {
      await unlinkTelegram(effectiveBusinessId);
    } catch (err) {
      console.error('Error desvinculando Telegram:', err);
    } finally {
      setUnlinking(false);
    }
  };

  const isTelegramConnected = Boolean(businessDoc?.telegramChatId);

  // Verificar si el codigo actual sigue vigente (10 min)
  const activeCode = (() => {
    if (!businessDoc?.linkingCode || !businessDoc?.linkingCodeExpiresAt) return null;
    const exp = businessDoc.linkingCodeExpiresAt?.toDate
      ? businessDoc.linkingCodeExpiresAt.toDate()
      : new Date(
          businessDoc.linkingCodeExpiresAt?.seconds
            ? businessDoc.linkingCodeExpiresAt.seconds * 1000
            : businessDoc.linkingCodeExpiresAt
        );
    if (isNaN(exp.getTime()) || exp.getTime() < Date.now()) return null;
    return {
      code: businessDoc.linkingCode,
      expiresAt: exp,
    };
  })();

  const commandText = activeCode && user.email ? `/vincular ${user.email} ${activeCode.code}` : '';

  const handleCopyCommand = async () => {
    if (!commandText) return;
    try {
      await navigator.clipboard.writeText(commandText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback silencioso
    }
  };

  const inputCompact =
    'w-full h-11 px-3.5 bg-[#EEF2F6] dark:bg-[#1F1F23] border border-transparent focus:border-[#1A73E8] rounded-xl text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none transition-colors';

  return (
    <div className="space-y-4">
      {/* 1. Tarjeta: Conectar Asistente de Telegram */}
      <section className="app-card p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[#1A73E8]/10 text-[#1A73E8] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <Send size={18} strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                Conectar Asistente de Telegram
              </h2>
              <p className="text-xs font-medium text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                Cuenta: {user.email}
              </p>
            </div>
          </div>

          {isTelegramConnected && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 text-xs font-semibold shrink-0">
              <CheckCircle2 size={13} />
              Conectado ✓
            </span>
          )}
        </div>

        {isTelegramConnected ? (
          <div className="rounded-2xl bg-[#EEF2F6]/70 dark:bg-[#1F1F23] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600 dark:text-zinc-300">
              <p className="font-semibold text-slate-900 dark:text-white">
                Bot vinculado al chat ID: <span className="tabular-nums">{String(businessDoc?.telegramChatId)}</span>
              </p>
              <p className="mt-0.5 text-slate-500 dark:text-zinc-400">
                Tus ventas, inventario y alertas están sincronizados con Telegram.
              </p>
            </div>
            <button
              type="button"
              onClick={handleUnlinkTelegram}
              disabled={unlinking}
              className="h-9 px-3.5 rounded-full bg-rose-500/10 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition disabled:opacity-50"
            >
              <Unlink size={13} />
              {unlinking ? 'Desvinculando...' : 'Desvincular'}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
              Genera un código temporal de 6 dígitos (válido por 10 minutos) y envíalo a tu bot de Telegram para enlazar este negocio.
            </p>

            {activeCode && (
              <div className="rounded-2xl bg-[#EEF2F6] dark:bg-[#1F1F23] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <KeyRound size={12} className="text-[#1A73E8]" />
                    Envía este comando al bot
                  </span>
                  <span className="text-[11px] font-semibold text-[#1A73E8] dark:text-[#60A5FA] tabular-nums">
                    Código: {activeCode.code}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-[#141416] text-xs sm:text-sm font-mono font-semibold text-slate-900 dark:text-white truncate border border-slate-200/70 dark:border-white/[0.06]">
                    {commandText}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyCommand}
                    className="h-9 px-3.5 rounded-xl bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 transition"
                  >
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copied ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleGenerateCode}
              disabled={generatingCode}
              className="h-11 px-4 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white font-semibold text-sm flex items-center gap-2 active:scale-95 transition disabled:opacity-50"
            >
              <KeyRound size={16} />
              <span>{generatingCode ? 'Generando...' : activeCode ? 'Generar nuevo código' : 'Generar código de vinculación'}</span>
            </button>
          </div>
        )}
      </section>

      {/* 2. Sección: Equipo y Vendedores */}
      <section className="app-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Users size={18} strokeWidth={2.2} />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                Equipo y Vendedores
              </h2>
              <p className="text-xs font-medium text-slate-500 dark:text-zinc-400 mt-0.5">
                Acceso restringido a Caja del Día (sin edición ni borrado).
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-600 dark:text-zinc-300 tabular-nums">
            {sellers.length}
          </span>
        </div>

        {/* Formulario registro de vendedor */}
        <form onSubmit={handleCreateSeller} className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={sellerName}
              onChange={(e) => setSellerName(e.target.value)}
              placeholder="Nombre del vendedor"
              aria-label="Nombre del vendedor"
              className={inputCompact}
            />
            <input
              type="email"
              required
              value={sellerEmail}
              onChange={(e) => setSellerEmail(e.target.value)}
              placeholder="Correo electrónico"
              aria-label="Correo del vendedor"
              className={inputCompact}
            />
            <input
              type="password"
              required
              minLength={6}
              value={sellerPassword}
              onChange={(e) => setSellerPassword(e.target.value)}
              placeholder="Contraseña (mín. 6)"
              aria-label="Contraseña del vendedor"
              className={inputCompact}
            />
          </div>

          {sellerFeedback && (
            <div
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold ${
                sellerFeedback.type === 'ok'
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                  : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
              }`}
            >
              {sellerFeedback.type === 'ok' ? <ShieldCheck size={15} /> : <AlertCircle size={15} />}
              <span>{sellerFeedback.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={creatingSeller || !currentProfile}
            className="h-11 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center gap-2 active:scale-95 transition disabled:opacity-50"
          >
            <UserPlus size={16} />
            <span>{creatingSeller ? 'Registrando...' : 'Registrar vendedor'}</span>
          </button>
        </form>

        {/* Lista de vendedores */}
        {sellers.length > 0 && (
          <ul className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
            {sellers.map((s) => (
              <li
                key={s.uid}
                className="rounded-2xl bg-[#EEF2F6]/70 dark:bg-[#1F1F23] px-3.5 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">{s.name}</span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        s.active
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                          : 'bg-slate-200 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400'
                      }`}
                    >
                      {s.active ? 'Activo' : 'Desactivado'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">{s.email}</p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={s.active}
                  disabled={togglingId === s.uid}
                  onClick={() => handleToggleSeller(s)}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 disabled:opacity-50 ${
                    s.active ? 'bg-emerald-500 justify-end' : 'bg-slate-300 dark:bg-zinc-700 justify-start'
                  }`}
                  title={s.active ? 'Desactivar acceso' : 'Activar acceso'}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
