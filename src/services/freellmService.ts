import type { FinancialAIContext } from '../utils/aiContextBuilder';

export interface AIChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface DailyBriefingResult {
  pulso: string;
  fuga: string;
  consejo: string;
  generatedAt: string;
}

export interface SaleForMatching {
  categories: string[];
  description: string;
  amount: number;
  dateStr: string; // YYYY-MM-DD (America/Bogota)
}

export interface ActiveInvestmentCandidate {
  id: string;
  name: string;
  category?: string;
  amount: number;
  dateStr: string; // YYYY-MM-DD (America/Bogota)
}

const DEFAULT_BASE_URL = 'http://127.0.0.1:31415/v1';
const FALLBACK_LOCAL_URL = 'http://localhost:3001/v1';

const SYSTEM_PROMPT_EXPERT = `Eres el Asistente Financiero IA de SofiLu, experto en finanzas personales, flujo de caja y comercio electrónico en Colombia (pesos colombianos COP).

Tu estilo de comunicación:
- Cercano, directo, práctico y fácil de entender (cero jerga académica innecesaria).
- Enfocado en rentabilidad real, control de fugas de dinero, flujo de caja, ahorro e inversión inteligente.
- Siempre basas tus respuestas en los datos reales del JSON financiero del usuario; nunca inventes cifras ni transacciones.
- Formatea las cifras en pesos colombianos (ej. $150.000 COP) y usa párrafos cortos o viñetas limpias con **negritas** para destacar datos clave.
- Ten en cuenta el contexto colombiano: pagos de contado/transferencia, pasarelas a crédito como Addi, Sistecrédito y datáfonos/tarjetas (donde el dinero en tránsito aún no está en caja), apartados de clientes y gastos fijos mensuales.
- Si el usuario pregunta algo sobre un movimiento puntual, horario pico, día de la semana o categoría, responde con exactitud usando el contexto provisto.`;

const getConfig = () => {
  const apiKey = (import.meta.env.VITE_FREELLM_API_KEY || '').trim();
  const baseUrl = (import.meta.env.VITE_FREELLM_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  const model = (import.meta.env.VITE_FREELLM_MODEL || 'auto').trim();
  return { apiKey, baseUrl, model };
};

async function callFreeLLM(
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
  options?: { temperature?: number; maxTokens?: number }
): Promise<string> {
  const { apiKey, baseUrl, model } = getConfig();

  if (!apiKey) {
    throw new Error('Falta configurar VITE_FREELLM_API_KEY en el archivo .env.');
  }

  const candidateUrls = [baseUrl];
  if (baseUrl === DEFAULT_BASE_URL) {
    candidateUrls.push(FALLBACK_LOCAL_URL);
  }

  let lastError: Error | null = null;

  for (const urlBase of candidateUrls) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch(`${urlBase}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: options?.temperature ?? 0.5,
          max_tokens: options?.maxTokens ?? 900,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new Error('API Key de FreeLLM inválida o sin permisos.');
        }
        if (response.status === 429) {
          throw new Error('Límite temporal de peticiones alcanzado. Intenta de nuevo en unos segundos.');
        }
        const errText = await response.text().catch(() => '');
        throw new Error(`Error del servicio IA (${response.status})${errText ? `: ${errText.slice(0, 120)}` : ''}`);
      }

      const data = await response.json();
      const content = data?.choices?.[0]?.message?.content;
      if (!content || typeof content !== 'string') {
        throw new Error('La IA devolvió una respuesta vacía.');
      }

      return content.trim();
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (err?.name === 'AbortError') {
        lastError = new Error('Tiempo de espera agotado al conectar con FreeLLM.');
      } else if (err instanceof TypeError) {
        lastError = new Error('No se pudo conectar con el servidor de FreeLLM. Verifica que esté activo.');
        continue; // Intentar URL local alternativa si aplica
      } else {
        throw err;
      }
    }
  }

  throw lastError || new Error('No se pudo establecer conexión con FreeLLM.');
}

/**
 * Envía una conversación al Asistente Financiero IA inyectando el contexto actualizado de la BD.
 */
export async function sendFinancialChatMessage(
  history: AIChatMessage[],
  context: FinancialAIContext
): Promise<string> {
  const contextMessage = `CONTEXTO FINANCIERO REAL DEL USUARIO (JSON compacto, zona horaria America/Bogota, moneda COP):\n${JSON.stringify(context)}`;

  const payload: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: `${SYSTEM_PROMPT_EXPERT}\n\n${contextMessage}` },
    ...history.slice(-12).map((m) => ({
      role: m.role,
      content: m.content,
    })),
  ];

  return callFreeLLM(payload, { temperature: 0.45, maxTokens: 900 });
}

/**
 * Genera el Resumen Diario IA estructurado en 3 bloques cortos y escaneables.
 */
export async function generateDailyBriefing(context: FinancialAIContext): Promise<DailyBriefingResult> {
  const prompt = `Analiza el contexto financiero adjunto y genera el "Resumen Diario IA" en formato JSON ESTRICTO (sin bloques de código markdown, solo el objeto JSON válido) con exactamente estas 3 claves de texto corto (máximo 2 frases concretas por bloque, usando cifras en COP cuando existan datos):
{
  "pulso": "Pulso de ventas y gastos, mencionando los mejores horarios y días pico detectados.",
  "fuga": "Alerta concreta sobre en qué categoría o tipo de gasto se está yendo más dinero o si hay gastos evitables/fijos pendientes.",
  "consejo": "Recomendación práctica de ahorro o inversión basada en el saldo libre proyectado y el dinero en tránsito."
}`;

  const raw = await callFreeLLM(
    [
      { role: 'system', content: SYSTEM_PROMPT_EXPERT },
      {
        role: 'user',
        content: `DATOS FINANCIEROS:\n${JSON.stringify(context)}\n\n${prompt}`,
      },
    ],
    { temperature: 0.35, maxTokens: 500 }
  );

  const generatedAt = new Date().toISOString();

  // Intentar parsear JSON aunque venga envuelto en ```json ... ```
  try {
    const cleaned = raw
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : cleaned);

    if (parsed && typeof parsed.pulso === 'string' && typeof parsed.fuga === 'string' && typeof parsed.consejo === 'string') {
      return {
        pulso: parsed.pulso.trim(),
        fuga: parsed.fuga.trim(),
        consejo: parsed.consejo.trim(),
        generatedAt,
      };
    }
  } catch {
    // Fallback limpio si el modelo devolvió texto plano en lugar de JSON
  }

  const paragraphs = raw
    .split(/\n+/)
    .map((line) => line.replace(/^[-*•\d.]+\s*/, '').trim())
    .filter(Boolean);

  return {
    pulso: paragraphs[0] || 'Tus movimientos recientes ya están analizados. Revisa el chat IA para más detalle.',
    fuga: paragraphs[1] || 'Mantén control sobre tus gastos del día y pagos fijos pendientes de este mes.',
    consejo: paragraphs[2] || 'Reserva primero tus gastos fijos antes de destinar el saldo libre a nuevas inversiones.',
    generatedAt,
  };
}

/**
 * Vincula automáticamente una venta con la inversión activa que mejor coincida semánticamente.
 * Regla estricta: solo considera inversiones cuya fecha <= fecha de la venta.
 * Devuelve el id exacto de la inversión o null si ninguna coincide.
 */
export async function matchSaleToInvestment(
  sale: SaleForMatching,
  activeInvestments: ActiveInvestmentCandidate[]
): Promise<string | null> {
  // Validacion estricta de fecha: fecha_inversion <= fecha_venta
  const eligible = (activeInvestments || []).filter(
    (inv) => Boolean(inv.id) && Boolean(inv.dateStr) && inv.dateStr <= sale.dateStr
  );

  if (eligible.length === 0) return null;

  const prompt = `Eres un motor de clasificación contable para comercio electrónico y negocios en Colombia.
Tu única tarea es decidir si la siguiente VENTA corresponde al retorno de alguna de las INVERSIONES ACTIVAS listadas abajo.

REGLAS ESTRICTAS:
1. Analiza la coincidencia semántica entre las categorías/nota de la venta y el nombre/categoría de cada inversión (ejemplo: venta de "Peluche" o "Termos" coincide con "Termos y estuches", "Mercancía" o "Capital base").
2. Todas las inversiones listadas ya tienen fecha <= fecha de la venta.
3. Si existe una coincidencia clara (o una inversión genérica tipo "Capital base" / "Inventario" que cubra la venta del negocio), devuelve su "id" exacto.
4. Si la venta NO corresponde claramente a ninguna inversión, devuelve null.
5. Responde ÚNICAMENTE con un objeto JSON válido sin texto adicional: {"investmentId": "<id_exacto_o_null>"}

VENTA:
${JSON.stringify(sale)}

INVERSIONES ACTIVAS ELEGIBLES:
${JSON.stringify(eligible)}`;

  try {
    const raw = await callFreeLLM(
      [
        { role: 'system', content: 'Devuelve únicamente JSON válido: {"investmentId": string | null}.' },
        { role: 'user', content: prompt },
      ],
      { temperature: 0.1, maxTokens: 120 }
    );

    const cleaned = raw
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : cleaned);
    const matchedId = parsed?.investmentId;

    if (typeof matchedId === 'string' && eligible.some((inv) => inv.id === matchedId)) {
      return matchedId;
    }
    return null;
  } catch (err) {
    console.warn('[ROI AI] No se pudo auto-asignar la venta con FreeLLM:', err);
    return null;
  }
}
