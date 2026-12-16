import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, X, Send, RotateCcw, AlertCircle } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { useAIFinancialContext } from '../../hooks/useAIFinancialContext';
import { sendFinancialChatMessage, type AIChatMessage } from '../../services/freellmService';

const QUICK_PROMPTS = [
  '¿En qué horarios y días vendo más?',
  '¿En qué puedo recortar gastos este mes?',
  '¿Cuánto puedo invertir sin descuadrarme?',
  'Resumen completo de mis ventas e inversiones',
];

const SHEET_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 36,
};

/**
 * Renderizador ligero de Markdown (**negritas**, viñetas y párrafos limpios).
 */
const FormattedMessage = ({ content }: { content: string }) => {
  const lines = content.split('\n');

  const renderInlineBold = (text: string) => {
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={i} className="font-semibold text-slate-900 dark:text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={i}>{part}</span>;
    });
  };

  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;

        if (/^[-*•]\s+/.test(trimmed)) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1A73E8] dark:bg-[#60A5FA] mt-2 shrink-0" />
              <span>{renderInlineBold(trimmed.replace(/^[-*•]\s+/, ''))}</span>
            </div>
          );
        }

        if (/^#{1,3}\s+/.test(trimmed)) {
          return (
            <p key={idx} className="font-bold text-slate-900 dark:text-white pt-1">
              {renderInlineBold(trimmed.replace(/^#{1,3}\s+/, ''))}
            </p>
          );
        }

        return <p key={idx}>{renderInlineBold(trimmed)}</p>;
      })}
    </div>
  );
};

interface AIChatSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AIChatSheet = ({ isOpen, onClose }: AIChatSheetProps) => {
  const { currentProfile } = useAppStore();
  const { aiContext, loading: contextLoading } = useAIFinancialContext();

  const [messages, setMessages] = useState<AIChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Reiniciar hilo al cambiar de espacio de trabajo
  useEffect(() => {
    setMessages([]);
    setErrorMsg('');
  }, [currentProfile?.id]);

  // Auto-scroll al final
  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sending, isOpen]);

  // Cerrar con Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const handleSend = async (textToSend?: string) => {
    const clean = (textToSend ?? inputValue).trim();
    if (!clean || sending) return;

    const nextHistory: AIChatMessage[] = [...messages, { role: 'user', content: clean }];
    setMessages(nextHistory);
    setInputValue('');
    setErrorMsg('');
    setSending(true);

    try {
      const reply = await sendFinancialChatMessage(nextHistory, aiContext);
      setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Ocurrió un error al consultar la IA.');
    } finally {
      setSending(false);
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSend();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={SHEET_SPRING}
            role="dialog"
            aria-modal="true"
            aria-label="Asistente Financiero IA"
            className="relative w-full max-w-lg bg-white dark:bg-[#141416] sm:rounded-[28px] rounded-t-[28px] shadow-2xl z-10 h-[86dvh] sm:h-[78vh] max-h-[720px] flex flex-col overflow-hidden border border-slate-200/70 dark:border-white/[0.08]"
          >
            {/* Drag Handle */}
            <div className="w-9 h-1 bg-slate-300 dark:bg-zinc-700 rounded-full mx-auto mt-2.5 shrink-0 sm:hidden" />

            {/* Header */}
            <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-slate-200/60 dark:border-white/[0.06] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#1A73E8] to-indigo-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Sparkles size={17} strokeWidth={2.2} />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-bold text-slate-900 dark:text-white leading-tight truncate">
                    Asistente Financiero IA
                  </h2>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 truncate">
                    {contextLoading ? 'Sincronizando datos...' : `Analizando: ${currentProfile?.name || 'SofiLu'}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([]);
                      setErrorMsg('');
                    }}
                    className="w-9 h-9 rounded-full bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center active:scale-90 transition"
                    title="Nueva conversación"
                    aria-label="Nueva conversación"
                  >
                    <RotateCcw size={15} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="w-9 h-9 rounded-full bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center active:scale-90 transition"
                  aria-label="Cerrar"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Area de Mensajes */}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-4 sm:px-5 py-4 space-y-3.5">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col justify-center items-center text-center py-4 space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#1A73E8]/15 to-indigo-500/15 text-[#1A73E8] dark:text-[#60A5FA] flex items-center justify-center">
                    <Sparkles size={24} />
                  </div>
                  <div className="max-w-xs space-y-1">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Pregúntame sobre tu dinero
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                      Tengo acceso en tiempo real a tus ventas, horarios pico, gastos fijos, apartados y dinero en tránsito.
                    </p>
                  </div>

                  {/* Chips de preguntas rapidas */}
                  <div className="w-full flex flex-col gap-2 pt-1">
                    {QUICK_PROMPTS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => handleSend(q)}
                        disabled={sending || contextLoading}
                        className="w-full text-left px-3.5 py-2.5 rounded-2xl bg-[#EEF2F6] dark:bg-[#1F1F23] hover:bg-[#1A73E8]/10 hover:text-[#1A73E8] dark:hover:text-[#60A5FA] text-sm font-medium text-slate-700 dark:text-zinc-200 transition active:scale-[0.98] disabled:opacity-50"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {messages.map((msg, i) => {
                    const isUser = msg.role === 'user';
                    return (
                      <div key={i} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[88%] rounded-[20px] px-3.5 py-2.5 ${
                            isUser
                              ? 'bg-[#1A73E8] text-white rounded-br-md text-sm font-medium'
                              : 'bg-[#EEF2F6] dark:bg-[#1F1F23] text-slate-800 dark:text-zinc-200 rounded-bl-md'
                          }`}
                        >
                          {isUser ? msg.content : <FormattedMessage content={msg.content} />}
                        </div>
                      </div>
                    );
                  })}

                  {sending && (
                    <div className="flex justify-start">
                      <div className="bg-[#EEF2F6] dark:bg-[#1F1F23] rounded-[20px] rounded-bl-md px-4 py-3 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#1A73E8] animate-bounce [animation-delay:-0.2s]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#1A73E8] animate-bounce [animation-delay:-0.1s]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#1A73E8] animate-bounce" />
                      </div>
                    </div>
                  )}

                  {errorMsg && (
                    <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-rose-500/10 text-xs font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle size={15} className="shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}
                  <div ref={bottomRef} />
                </>
              )}
            </div>

            {/* Input Fijo Abajo */}
            <form
              onSubmit={handleFormSubmit}
              className="shrink-0 px-3.5 sm:px-4 pt-2.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-slate-200/60 dark:border-white/[0.06] bg-white dark:bg-[#141416] flex items-center gap-2"
            >
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Escribe tu pregunta financiera..."
                disabled={sending}
                className="flex-1 min-w-0 h-11 px-4 rounded-full bg-[#EEF2F6] dark:bg-[#1F1F23] text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1A73E8]/35 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={!inputValue.trim() || sending}
                className="w-11 h-11 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] disabled:opacity-40 text-white flex items-center justify-center shrink-0 active:scale-95 transition shadow-xs"
                aria-label="Enviar pregunta"
              >
                <Send size={17} />
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
