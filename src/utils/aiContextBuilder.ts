import {
  BOGOTA_TIMEZONE,
  getTodayColombia,
  formatToColombiaDate,
  getColombiaRangeBounds,
  getColombiaTimeParts,
} from './dateUtils';

export interface PeriodSummary {
  ventas: number;
  gastosFijos: number;
  gastosVariables: number;
  gastosInnecesarios: number;
  inversiones: number;
  balanceNeto: number;
  dineroEnTransito: number;
  cantidadMovimientos: number;
}

export interface FinancialAIContext {
  fechaHoyColombia: string;
  espacioActivo: {
    id: string;
    nombre: string;
    tipo: string;
  };
  resumenPeriodos: {
    hoy: PeriodSummary;
    ultimos7Dias: PeriodSummary;
    ultimos30Dias: PeriodSummary;
  };
  saldoLibreProyectado30d: number;
  horariosPico: {
    porFranja: {
      franja: string;
      ventas: number;
      gastos: number;
      numVentas: number;
    }[];
    horaPicoVentas: {
      hora: string;
      totalVentas: number;
      numVentas: number;
    } | null;
  };
  diasSemana: {
    mejorDiaVentas: { dia: string; total: number } | null;
    diaMayorGasto: { dia: string; total: number } | null;
    detalle: { dia: string; ventas: number; gastos: number }[];
  };
  rankingCategorias: {
    topIngresos: { categoria: string; total: number }[];
    topGastos: { categoria: string; total: number; incluyeInnecesarios: boolean }[];
    totalGastosInnecesarios30d: number;
  };
  estadoCompromisosYCobros: {
    gastosFijosTotalMes: number;
    gastosFijosPagadosMes: number;
    gastosFijosPendientesMes: number;
    dineroEnTransitoTotal: number;
    cantidadPagosEnTransito: number;
    apartadosPorCobrar: number;
    cantidadApartadosPendientes: number;
    deudasYMetasPendientes: number;
  };
  ultimos25Movimientos: {
    fecha: string;
    hora: string;
    tipo: string;
    categoria: string;
    metodoPago: string;
    estado: string;
    monto: number;
    nota: string;
  }[];
  resumenGlobal?: {
    totalEspacios: number;
    nombresEspacios: string[];
  };
}

export interface BuildContextExtras {
  categories?: any[];
  separados?: any[];
  obligations?: any[];
  allProfiles?: { id: string; name: string; type: string }[];
}

const toSafeDate = (dateInput: any): Date | null => {
  if (!dateInput) return null;
  if (typeof dateInput?.toDate === 'function') {
    const d = dateInput.toDate();
    return isNaN(d.getTime()) ? null : d;
  }
  if (typeof dateInput?.seconds === 'number') {
    const d = new Date(dateInput.seconds * 1000);
    return isNaN(d.getTime()) ? null : d;
  }
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  return isNaN(d.getTime()) ? null : d;
};

const createEmptySummary = (): PeriodSummary => ({
  ventas: 0,
  gastosFijos: 0,
  gastosVariables: 0,
  gastosInnecesarios: 0,
  inversiones: 0,
  balanceNeto: 0,
  dineroEnTransito: 0,
  cantidadMovimientos: 0,
});

const accumulateSummary = (target: PeriodSummary, tx: any) => {
  const amt = Number(tx.amount) || 0;
  const isPending = tx.status === 'pendiente' || tx.disbursementStatus === 'pendiente';
  target.cantidadMovimientos += 1;

  if (tx.type === 'ingreso') {
    if (isPending) {
      target.dineroEnTransito += Number(tx.netAmount ?? tx.amount ?? 0);
    } else {
      target.ventas += amt;
    }
  } else if (tx.type === 'gasto_fijo') {
    target.gastosFijos += amt;
  } else if (tx.type === 'gasto_variable') {
    target.gastosVariables += amt;
  } else if (tx.type === 'gasto_innecesario') {
    target.gastosInnecesarios += amt;
  } else if (tx.type === 'inversion') {
    target.inversiones += amt;
  }
};

const finalizeSummary = (s: PeriodSummary): PeriodSummary => ({
  ...s,
  balanceNeto: s.ventas - (s.gastosFijos + s.gastosVariables + s.gastosInnecesarios + s.inversiones),
});

const formatHourRange = (hour24: number): string => {
  const fmt = (h: number) => {
    const mod = ((h % 24) + 24) % 24;
    const suffix = mod >= 12 ? 'PM' : 'AM';
    const h12 = mod % 12 === 0 ? 12 : mod % 12;
    return `${h12}:00 ${suffix}`;
  };
  return `${fmt(hour24)} - ${fmt(hour24 + 1)}`;
};

/**
 * Procesa todos los movimientos del espacio activo (y datos complementarios)
 * generando un JSON compacto optimizado para consultas con FreeLLM.
 */
export function buildFinancialContext(
  transactions: any[],
  fixedExpenses: any[],
  activeWorkspace: { id?: string; name?: string; type?: string } | null,
  extras?: BuildContextExtras
): FinancialAIContext {
  const todayStr = getTodayColombia();
  const [ty, tm, td] = todayStr.split('-').map(Number);

  const todayBounds = getColombiaRangeBounds('today');
  const last7Bounds = getColombiaRangeBounds('last_7_days');
  const monthBounds = getColombiaRangeBounds('this_month');

  // Limite exacto ultimos 30 dias en America/Bogota
  const d30 = new Date(ty, tm - 1, td);
  d30.setDate(d30.getDate() - 29);
  const pad = (n: number) => n.toString().padStart(2, '0');
  const start30 = new Date(`${d30.getFullYear()}-${pad(d30.getMonth() + 1)}-${pad(d30.getDate())}T00:00:00.000-05:00`);
  const endToday = todayBounds.end || new Date();

  const catMap: Record<string, string> = {};
  (extras?.categories || []).forEach((c: any) => {
    if (c?.id && c?.name) catMap[c.id] = c.name;
  });

  const getCategoryLabels = (tx: any): string[] => {
    if (Array.isArray(tx.categories) && tx.categories.length > 0) return tx.categories;
    if (typeof tx.category === 'string' && tx.category.trim()) {
      return tx.category.split(',').map((s: string) => s.trim()).filter(Boolean);
    }
    if (tx.categoryId && catMap[tx.categoryId]) return [catMap[tx.categoryId]];
    return ['General'];
  };

  const hoy = createEmptySummary();
  const ultimos7 = createEmptySummary();
  const ultimos30 = createEmptySummary();

  // Franjas horarias
  const franjas: Record<string, { ventas: number; gastos: number; numVentas: number }> = {
    'Mañana (6am-12pm)': { ventas: 0, gastos: 0, numVentas: 0 },
    'Tarde (12pm-6pm)': { ventas: 0, gastos: 0, numVentas: 0 },
    'Noche (6pm-12am)': { ventas: 0, gastos: 0, numVentas: 0 },
    'Madrugada (12am-6am)': { ventas: 0, gastos: 0, numVentas: 0 },
  };
  const ventasPorHora: Record<number, { total: number; count: number }> = {};

  // Dias de la semana
  const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const dayIdxMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const diasAcc = dayNames.map((dia) => ({ dia, ventas: 0, gastos: 0 }));

  // Categorias
  const incomeCatMap: Record<string, number> = {};
  const expenseCatMap: Record<string, { total: number; hasUnnecessary: boolean }> = {};

  // Transito global
  let dineroEnTransitoTotal = 0;
  let cantidadPagosEnTransito = 0;

  const sortedTxs = [...(transactions || [])]
    .map((tx) => ({ tx, dateObj: toSafeDate(tx.date) }))
    .filter((item) => item.dateObj !== null)
    .sort((a, b) => (b.dateObj!.getTime() - a.dateObj!.getTime()));

  for (const { tx, dateObj } of sortedTxs) {
    const d = dateObj!;
    const amt = Number(tx.amount) || 0;
    const isPending = tx.status === 'pendiente' || tx.disbursementStatus === 'pendiente';
    const isExpense = tx.type === 'gasto_fijo' || tx.type === 'gasto_variable' || tx.type === 'gasto_innecesario';

    if (tx.type === 'ingreso' && isPending) {
      dineroEnTransitoTotal += Number(tx.netAmount ?? tx.amount ?? 0);
      cantidadPagosEnTransito += 1;
    }

    if (todayBounds.start && d >= todayBounds.start && d <= endToday) {
      accumulateSummary(hoy, tx);
    }
    if (last7Bounds.start && d >= last7Bounds.start && d <= endToday) {
      accumulateSummary(ultimos7, tx);
    }
    if (d >= start30 && d <= endToday) {
      accumulateSummary(ultimos30, tx);
    }

    // Horarios pico (America/Bogota)
    const { hours } = getColombiaTimeParts(d);
    const franjaKey =
      hours >= 6 && hours < 12
        ? 'Mañana (6am-12pm)'
        : hours >= 12 && hours < 18
        ? 'Tarde (12pm-6pm)'
        : hours >= 18
        ? 'Noche (6pm-12am)'
        : 'Madrugada (12am-6am)';

    if (tx.type === 'ingreso') {
      franjas[franjaKey].ventas += amt;
      franjas[franjaKey].numVentas += 1;
      if (!ventasPorHora[hours]) ventasPorHora[hours] = { total: 0, count: 0 };
      ventasPorHora[hours].total += amt;
      ventasPorHora[hours].count += 1;
    } else if (isExpense) {
      franjas[franjaKey].gastos += amt;
    }

    // Dia de la semana (America/Bogota)
    const wkShort = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: BOGOTA_TIMEZONE });
    const dayIdx = dayIdxMap[wkShort] ?? d.getDay();
    if (tx.type === 'ingreso') {
      diasAcc[dayIdx].ventas += amt;
    } else if (isExpense) {
      diasAcc[dayIdx].gastos += amt;
    }

    // Ranking categorias
    const labels = getCategoryLabels(tx);
    if (tx.type === 'ingreso') {
      for (const lbl of labels) {
        incomeCatMap[lbl] = (incomeCatMap[lbl] || 0) + amt;
      }
    } else if (isExpense) {
      for (const lbl of labels) {
        if (!expenseCatMap[lbl]) expenseCatMap[lbl] = { total: 0, hasUnnecessary: false };
        expenseCatMap[lbl].total += amt;
        if (tx.type === 'gasto_innecesario') expenseCatMap[lbl].hasUnnecessary = true;
      }
    }
  }

  // Hora pico exacta de ventas
  let horaPicoVentas: { hora: string; totalVentas: number; numVentas: number } | null = null;
  Object.entries(ventasPorHora).forEach(([hStr, info]) => {
    if (!horaPicoVentas || info.total > horaPicoVentas.totalVentas) {
      horaPicoVentas = {
        hora: formatHourRange(Number(hStr)),
        totalVentas: info.total,
        numVentas: info.count,
      };
    }
  });

  // Orden Lunes a Domingo
  const diasOrdenados = [diasAcc[1], diasAcc[2], diasAcc[3], diasAcc[4], diasAcc[5], diasAcc[6], diasAcc[0]];
  const mejorDia = [...diasOrdenados].sort((a, b) => b.ventas - a.ventas)[0];
  const diaMasGasto = [...diasOrdenados].sort((a, b) => b.gastos - a.gastos)[0];

  // Top 5 categorias
  const topIngresos = Object.entries(incomeCatMap)
    .map(([categoria, total]) => ({ categoria, total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  const topGastos = Object.entries(expenseCatMap)
    .map(([categoria, info]) => ({
      categoria,
      total: info.total,
      incluyeInnecesarios: info.hasUnnecessary,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  // Gastos fijos del mes
  const monthStart = monthBounds.start || new Date();
  let gastosFijosTotalMes = 0;
  let gastosFijosPagadosMes = 0;
  let gastosFijosPendientesMes = 0;

  (fixedExpenses || []).forEach((exp: any) => {
    const monto = Number(exp.monto) || 0;
    gastosFijosTotalMes += monto;
    const isPaid = sortedTxs.some(
      ({ tx, dateObj }) =>
        tx.type === 'gasto_fijo' &&
        tx.categoryId === exp.categoryId &&
        tx.description?.includes(exp.titulo) &&
        dateObj! >= monthStart
    );
    if (isPaid) gastosFijosPagadosMes += monto;
    else gastosFijosPendientesMes += monto;
  });

  // Apartados pendientes
  const pendingSeparados = (extras?.separados || []).filter((s: any) => s.estado === 'pendiente');
  const apartadosPorCobrar = pendingSeparados.reduce(
    (sum: number, s: any) => sum + Math.max(0, (Number(s.valorTotal) || 0) - (Number(s.totalAbonado) || 0)),
    0
  );

  // Deudas y metas pendientes
  const deudasYMetasPendientes = (extras?.obligations || [])
    .filter((ob: any) => !ob.cumplida)
    .reduce((sum: number, ob: any) => sum + Math.max(0, (Number(ob.montoObjetivo) || 0) - (Number(ob.montoActual) || 0)), 0);

  // Ultimos 25 movimientos detallados
  const ultimos25Movimientos = sortedTxs.slice(0, 25).map(({ tx, dateObj }) => {
    const d = dateObj!;
    const horaStr = d.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: BOGOTA_TIMEZONE,
    });
    const isPending = tx.status === 'pendiente' || tx.disbursementStatus === 'pendiente';
    return {
      fecha: formatToColombiaDate(d),
      hora: horaStr,
      tipo: tx.type || 'general',
      categoria: getCategoryLabels(tx).join(', '),
      metodoPago: tx.paymentMethod || (tx.type === 'ingreso' ? 'contado' : '-'),
      estado: isPending ? 'pendiente' : 'liquidado',
      monto: Number(tx.amount) || 0,
      nota: (tx.description || '').slice(0, 80),
    };
  });

  const hoyFinal = finalizeSummary(hoy);
  const ult7Final = finalizeSummary(ultimos7);
  const ult30Final = finalizeSummary(ultimos30);

  return {
    fechaHoyColombia: todayStr,
    espacioActivo: {
      id: activeWorkspace?.id || 'default',
      nombre: activeWorkspace?.name || 'Espacio principal',
      tipo: activeWorkspace?.type || 'Personal',
    },
    resumenPeriodos: {
      hoy: hoyFinal,
      ultimos7Dias: ult7Final,
      ultimos30Dias: ult30Final,
    },
    saldoLibreProyectado30d: ult30Final.balanceNeto - gastosFijosPendientesMes,
    horariosPico: {
      porFranja: Object.entries(franjas)
        .filter(([k, v]) => k !== 'Madrugada (12am-6am)' || v.ventas > 0 || v.gastos > 0)
        .map(([franja, v]) => ({ franja, ...v })),
      horaPicoVentas,
    },
    diasSemana: {
      mejorDiaVentas: mejorDia && mejorDia.ventas > 0 ? { dia: mejorDia.dia, total: mejorDia.ventas } : null,
      diaMayorGasto: diaMasGasto && diaMasGasto.gastos > 0 ? { dia: diaMasGasto.dia, total: diaMasGasto.gastos } : null,
      detalle: diasOrdenados,
    },
    rankingCategorias: {
      topIngresos,
      topGastos,
      totalGastosInnecesarios30d: ult30Final.gastosInnecesarios,
    },
    estadoCompromisosYCobros: {
      gastosFijosTotalMes,
      gastosFijosPagadosMes,
      gastosFijosPendientesMes,
      dineroEnTransitoTotal,
      cantidadPagosEnTransito,
      apartadosPorCobrar,
      cantidadApartadosPendientes: pendingSeparados.length,
      deudasYMetasPendientes,
    },
    ultimos25Movimientos,
    ...(extras?.allProfiles && extras.allProfiles.length > 1
      ? {
          resumenGlobal: {
            totalEspacios: extras.allProfiles.length,
            nombresEspacios: extras.allProfiles.map((p) => `${p.name} (${p.type})`),
          },
        }
      : {}),
  };
}
