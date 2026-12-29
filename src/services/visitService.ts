import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { BOGOTA_TIMEZONE, getColombiaRangeBounds, getTodayColombia } from '../utils/dateUtils';

export interface StoreVisit {
  id: string;
  businessId: string;
  profileId?: string;
  dateStr: string; // YYYY-MM-DD (America/Bogota)
  timeBogota: string; // HH:mm
  createdAt: Timestamp | Date | { seconds: number } | string | number | null;
  createdByUid: string;
  createdByName: string;
  comment?: string;
}

/**
 * Registra el ingreso de un cliente al local con un comentario opcional.
 */
export async function recordStoreVisit(params: {
  businessId: string;
  profileId?: string;
  createdByUid: string;
  createdByName: string;
  comment?: string;
}): Promise<StoreVisit> {
  const { businessId, profileId, createdByUid, createdByName, comment } = params;
  const now = new Date();
  const dateStr = getTodayColombia();
  const timeBogota = new Intl.DateTimeFormat('es-CO', {
    timeZone: BOGOTA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(now);

  const cleanComment = comment?.trim() || '';

  const payload = {
    businessId,
    ...(profileId ? { profileId } : {}),
    dateStr,
    timeBogota,
    createdAt: Timestamp.fromDate(now),
    createdByUid,
    createdByName: createdByName || 'Usuario',
    ...(cleanComment ? { comment: cleanComment } : {}),
  };

  const visitsRef = collection(db, 'businesses', businessId, 'store_visits');
  const docRef = await addDoc(visitsRef, payload);

  return {
    id: docRef.id,
    ...payload,
  };
}

/**
 * Elimina un registro de visita (solo Dueño).
 */
export async function deleteStoreVisit(businessId: string, visitId: string): Promise<void> {
  await deleteDoc(doc(db, 'businesses', businessId, 'store_visits', visitId));
}

function getVisitTimestampMs(visit: StoreVisit): number {
  const c = visit.createdAt;
  if (!c) return 0;
  if (c instanceof Timestamp) return c.toDate().getTime();
  if (c instanceof Date) return c.getTime();
  if (typeof c === 'object' && 'seconds' in c && typeof c.seconds === 'number') {
    return c.seconds * 1000;
  }
  if (typeof c === 'string' || typeof c === 'number') {
    const parsed = new Date(c).getTime();
    return isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

/**
 * Suscribe a las visitas de un rango de fechas (startStr..endStr ISO).
 */
export function subscribeStoreVisits(
  businessId: string,
  startStr: string,
  endStr: string,
  callback: (visits: StoreVisit[]) => void
): () => void {
  if (!businessId || !startStr || !endStr) {
    callback([]);
    return () => {};
  }

  const start = new Date(startStr);
  const end = new Date(endStr);

  const visitsRef = collection(db, 'businesses', businessId, 'store_visits');
  const q = query(
    visitsRef,
    where('createdAt', '>=', Timestamp.fromDate(start)),
    where('createdAt', '<=', Timestamp.fromDate(end))
  );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<StoreVisit, 'id'>) }))
        .sort((a, b) => getVisitTimestampMs(b) - getVisitTimestampMs(a));
      callback(list);
    },
    (err) => {
      console.error('[Visits] Error leyendo visitas del local:', err);
      callback([]);
    }
  );
}

/**
 * Suscribe únicamente a las visitas de hoy (America/Bogota).
 */
export function subscribeTodayStoreVisits(
  businessId: string,
  callback: (visits: StoreVisit[]) => void
): () => void {
  const { startStr, endStr } = getColombiaRangeBounds('today');
  return subscribeStoreVisits(businessId, startStr, endStr, callback);
}

export interface ConversionStats {
  totalVisits: number;
  totalPurchases: number;
  nonPurchases: number;
  purchaseRate: number; // 0..100
  nonPurchaseRate: number; // 0..100
  exceededVisits: boolean;
}

/**
 * Calcula el porcentaje de clientes que compran vs los que no compran.
 */
export function calculateConversionStats(visitsCount: number, purchasesCount: number): ConversionStats {
  const totalVisits = Math.max(0, visitsCount);
  const totalPurchases = Math.max(0, purchasesCount);

  if (totalVisits === 0) {
    return {
      totalVisits: 0,
      totalPurchases,
      nonPurchases: 0,
      purchaseRate: 0,
      nonPurchaseRate: 0,
      exceededVisits: totalPurchases > 0,
    };
  }

  const rawRate = (totalPurchases / totalVisits) * 100;
  const purchaseRate = Math.min(100, Math.round(rawRate));
  const nonPurchases = Math.max(0, totalVisits - totalPurchases);
  const nonPurchaseRate = 100 - purchaseRate;

  return {
    totalVisits,
    totalPurchases,
    nonPurchases,
    purchaseRate,
    nonPurchaseRate,
    exceededVisits: totalPurchases > totalVisits,
  };
}
