import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  addDoc,
  collection,
  query,
  where,
  onSnapshot,
  deleteField,
} from 'firebase/firestore';
import { db, firebaseConfig } from '../lib/firebase';
import { BOGOTA_TIMEZONE, getTodayColombia } from '../utils/dateUtils';

export interface SellerRecord {
  id: string;
  uid: string;
  name: string;
  email: string;
  role: 'seller';
  businessId: string;
  ownerUid: string;
  profileId: string;
  active: boolean;
  createdAt?: any;
}

export interface BusinessDoc {
  id: string;
  ownerUid: string;
  ownerEmail?: string;
  businessName?: string;
  telegramChatId?: string | number | null;
  telegramUsername?: string | null;
  linkingCode?: string | null;
  linkingCodeExpiresAt?: any;
  updatedAt?: any;
}

export interface LocalShift {
  id: string;
  businessId: string;
  dateStr: string; // YYYY-MM-DD (America/Bogota)
  openedAt: any;
  openedTimeBogota: string;
  sellerUid: string;
  sellerName: string;
}

export interface UserRoleInfo {
  role: 'owner' | 'seller';
  businessId: string;
  ownerUid: string;
  profileId?: string;
  name: string;
  active: boolean;
}

/**
 * Lee users/{uid} para determinar si el usuario autenticado es 'owner' o 'seller'.
 * Los usuarios existentes sin documento se tratan como 'owner' automáticamente.
 */
export async function resolveUserRoleInfo(uid: string, fallbackEmail?: string | null, fallbackName?: string | null): Promise<UserRoleInfo> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const data = snap.data() as any;
      if (data.role === 'seller') {
        return {
          role: 'seller',
          businessId: String(data.businessId || data.ownerUid || ''),
          ownerUid: String(data.ownerUid || data.businessId || ''),
          profileId: data.profileId ? String(data.profileId) : undefined,
          name: data.name || fallbackName || fallbackEmail || 'Vendedor',
          active: data.active !== false,
        };
      }
      return {
        role: 'owner',
        businessId: String(data.businessId || uid),
        ownerUid: uid,
        name: data.name || fallbackName || fallbackEmail || 'Dueño',
        active: true,
      };
    }
  } catch (err) {
    console.warn('[AuthRole] Error leyendo users/{uid}:', err);
  }

  return {
    role: 'owner',
    businessId: uid,
    ownerUid: uid,
    name: fallbackName || fallbackEmail || 'Dueño',
    active: true,
  };
}

/**
 * Garantiza que exista businesses/{ownerUid} y users/{ownerUid} con role: 'owner'.
 */
export async function ensureOwnerBusinessDoc(ownerUid: string, ownerEmail?: string | null, businessName?: string) {
  try {
    const bizRef = doc(db, 'businesses', ownerUid);
    await setDoc(
      bizRef,
      {
        ownerUid,
        ...(ownerEmail ? { ownerEmail: ownerEmail.toLowerCase() } : {}),
        ...(businessName ? { businessName } : {}),
        updatedAt: new Date(),
      },
      { merge: true }
    );

    await setDoc(
      doc(db, 'users', ownerUid),
      {
        role: 'owner',
        businessId: ownerUid,
        ownerUid,
        ...(ownerEmail ? { email: ownerEmail.toLowerCase() } : {}),
        active: true,
        updatedAt: new Date(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('[Business] No se pudo sincronizar documento de negocio:', err);
  }
}

/**
 * Registra un nuevo vendedor en Firebase Auth usando una app secundaria
 * (para NO cerrar la sesión del Dueño) y guarda su perfil con role: 'seller'.
 */
export async function registerSellerAccount(params: {
  ownerUid: string;
  businessId: string;
  profileId: string;
  name: string;
  email: string;
  password: string;
}): Promise<SellerRecord> {
  const { ownerUid, businessId, profileId, name, email, password } = params;
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();

  if (!cleanName || !cleanEmail || password.length < 6) {
    throw new Error('Completa nombre, correo válido y contraseña de al menos 6 caracteres.');
  }

  const secondaryName = `seller-creator-${Date.now()}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
    const sellerUid = cred.user.uid;
    await signOut(secondaryAuth);

    const record: Omit<SellerRecord, 'id'> = {
      uid: sellerUid,
      name: cleanName,
      email: cleanEmail,
      role: 'seller',
      businessId,
      ownerUid,
      profileId,
      active: true,
      createdAt: new Date(),
    };

    // Guardar en users/{sellerUid} (fuente de verdad para reglas de Firestore y login)
    await setDoc(doc(db, 'users', sellerUid), record, { merge: true });
    // Guardar también en businesses/{businessId}/sellers/{sellerUid} para la gestión del dueño
    await setDoc(doc(db, 'businesses', businessId, 'sellers', sellerUid), record, { merge: true });

    return { id: sellerUid, ...record };
  } catch (err: any) {
    if (err?.code === 'auth/email-already-in-use') {
      throw new Error('Ese correo ya está registrado en Firebase Auth.');
    }
    if (err?.code === 'auth/invalid-email') {
      throw new Error('El formato del correo electrónico no es válido.');
    }
    if (err?.code === 'auth/weak-password') {
      throw new Error('La contraseña debe tener al menos 6 caracteres.');
    }
    throw new Error(err?.message || 'No se pudo crear la cuenta del vendedor.');
  } finally {
    await deleteApp(secondaryApp).catch(() => {});
  }
}

/**
 * Activa o desactiva el acceso de un vendedor en tiempo real.
 */
export async function toggleSellerAccess(businessId: string, sellerUid: string, active: boolean) {
  await Promise.all([
    updateDoc(doc(db, 'businesses', businessId, 'sellers', sellerUid), {
      active,
      updatedAt: new Date(),
    }),
    setDoc(
      doc(db, 'users', sellerUid),
      {
        active,
        updatedAt: new Date(),
      },
      { merge: true }
    ),
  ]);
}

/**
 * Suscripción en tiempo real a los vendedores de un negocio.
 */
export function subscribeSellers(businessId: string, onChange: (sellers: SellerRecord[]) => void) {
  const colRef = collection(db, 'businesses', businessId, 'sellers');
  return onSnapshot(
    query(colRef),
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as SellerRecord[];
      list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      onChange(list);
    },
    (err) => {
      console.error('[Sellers] Error escuchando vendedores:', err);
      onChange([]);
    }
  );
}

/**
 * Suscripción al documento del negocio (vinculación con Telegram).
 */
export function subscribeBusinessDoc(businessId: string, onChange: (biz: BusinessDoc | null) => void) {
  const docRef = doc(db, 'businesses', businessId);
  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      onChange({ id: snap.id, ...(snap.data() as any) } as BusinessDoc);
    },
    (err) => {
      console.error('[Business] Error escuchando negocio:', err);
      onChange(null);
    }
  );
}

/**
 * Genera código aleatorio de 6 dígitos con expiración de 10 minutos para /vincular.
 */
export async function generateTelegramLinkingCode(
  businessId: string,
  ownerEmail: string
): Promise<{ code: string; expiresAt: Date }> {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await setDoc(
    doc(db, 'businesses', businessId),
    {
      ownerUid: businessId,
      ownerEmail: ownerEmail.toLowerCase(),
      linkingCode: code,
      linkingCodeExpiresAt: expiresAt,
      updatedAt: new Date(),
    },
    { merge: true }
  );

  return { code, expiresAt };
}

/**
 * Desvincula el bot de Telegram del negocio.
 */
export async function unlinkTelegram(businessId: string) {
  await updateDoc(doc(db, 'businesses', businessId), {
    telegramChatId: deleteField(),
    telegramUsername: deleteField(),
    linkingCode: deleteField(),
    linkingCodeExpiresAt: deleteField(),
    updatedAt: new Date(),
  });
}

/**
 * Registra la apertura del local para el día actual (zona horaria America/Bogota).
 */
export async function openLocalShift(params: {
  businessId: string;
  sellerUid: string;
  sellerName: string;
}): Promise<LocalShift> {
  const now = new Date();
  const dateStr = getTodayColombia();
  const openedTimeBogota = now.toLocaleTimeString('es-CO', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: BOGOTA_TIMEZONE,
  });

  const payload = {
    businessId: params.businessId,
    dateStr,
    openedAt: now,
    openedTimeBogota,
    sellerUid: params.sellerUid,
    sellerName: params.sellerName,
  };

  const docRef = await addDoc(collection(db, 'businesses', params.businessId, 'shifts'), payload);
  return { id: docRef.id, ...payload };
}

/**
 * Escucha si ya existe apertura de local hoy (America/Bogota) en businesses/{businessId}/shifts.
 */
export function subscribeTodayShift(businessId: string, onChange: (shift: LocalShift | null) => void) {
  const todayStr = getTodayColombia();
  const colRef = collection(db, 'businesses', businessId, 'shifts');
  const q = query(colRef, where('dateStr', '==', todayStr));

  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onChange(null);
        return;
      }
      const first = snap.docs[0];
      onChange({ id: first.id, ...(first.data() as any) } as LocalShift);
    },
    (err) => {
      console.error('[Shifts] Error escuchando apertura del día:', err);
      onChange(null);
    }
  );
}
