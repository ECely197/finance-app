import { collection, doc, setDoc, getDocs, updateDoc, deleteDoc, addDoc, query, where, Timestamp, writeBatch, orderBy } from 'firebase/firestore';
import { db } from './firebase';
import { getTodayColombia, createColombiaDateTime } from '../utils/dateUtils';

export interface Profile {
  id?: string;
  name: string;
  type: 'Personal' | 'Business' | 'Project';
  createdAt: Date;
}

export interface Transaction {
  amount: number;
  type: 'ingreso' | 'gasto_fijo' | 'gasto_variable' | 'gasto_innecesario' | 'inversion';
  date: Date;
  categoryId: string;
  inversionIdRelacionada?: string; 
  description?: string;
  createdAt?: Date;
  // Campos de Pasarelas de Crédito y ERP
  paymentMethod?: string; // 'contado' | 'addi' | 'sistecredito' | 'tarjeta' | 'apartado' | etc.
  grossAmount?: number; // Monto bruto de venta
  netAmount?: number; // Monto neto recibido
  commissionRate?: number; // % comisión
  commissionAmount?: number; // Descuento comisión ($)
  disbursementDays?: number; // Días de desembolso
  estimatedDisbursementDate?: Date; // Fecha estimada de desembolso
  disbursementStatus?: 'desembolsado' | 'pendiente';
  status?: 'liquidado' | 'pendiente'; // Estado del pago / liquidez real en balance
  separadoId?: string;
}

export const createProfile = async (userId: string, profileId: string, profileData: Profile): Promise<void> => {
  const profileRef = doc(db, `users/${userId}/profiles/${profileId}`);
  await setDoc(profileRef, {
    ...profileData,
    createdAt: Timestamp.fromDate(profileData.createdAt)
  });
};

export const updateProfile = async (userId: string, profileId: string, data: Partial<Profile>) => {
  const profileRef = doc(db, `users/${userId}/profiles/${profileId}`);
  await updateDoc(profileRef, data as any);
};

export const deleteProfile = async (userId: string, profileId: string) => {
  const profileRef = doc(db, `users/${userId}/profiles/${profileId}`);
  await deleteDoc(profileRef);
};

export const createTransaction = async (
  userId: string, 
  profileId: string, 
  transactionId: string, 
  transactionData: Transaction
): Promise<void> => {
  const transactionRef = doc(db, `users/${userId}/profiles/${profileId}/transactions/${transactionId}`);
  const payload: any = {
    ...transactionData,
    date: Timestamp.fromDate(transactionData.date),
    status: transactionData.status || (transactionData.disbursementStatus === 'pendiente' ? 'pendiente' : 'liquidado'),
  };
  if (transactionData.estimatedDisbursementDate) {
    payload.estimatedDisbursementDate = Timestamp.fromDate(new Date(transactionData.estimatedDisbursementDate));
  }
  if (transactionData.createdAt) {
    payload.createdAt = Timestamp.fromDate(new Date(transactionData.createdAt));
  }
  await setDoc(transactionRef, payload);
};

export const getTransactionsByDateRange = async (
  userId: string, 
  profileId: string, 
  startDate: Date, 
  endDate: Date
) => {
  const transactionsRef = collection(db, `users/${userId}/profiles/${profileId}/transactions`);
  const q = query(
    transactionsRef,
    where('date', '>=', Timestamp.fromDate(startDate)),
    where('date', '<=', Timestamp.fromDate(endDate)),
    orderBy('date', 'desc')
  );
  
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ 
    id: doc.id, 
    ...doc.data(),
  }));
};

export const getProfiles = async (userId: string) => {
  const profilesRef = collection(db, `users/${userId}/profiles`);
  const snapshot = await getDocs(profilesRef);
  return snapshot.docs.map(doc => ({ 
    id: doc.id, 
    ...doc.data() 
  })) as Profile[];
};

export const getCategories = async (userId: string, profileId: string) => {
  const categoriesRef = collection(db, `users/${userId}/profiles/${profileId}/categories`);
  const snapshot = await getDocs(categoriesRef);
  return snapshot.docs.map(doc => ({ 
    id: doc.id, 
    ...doc.data() 
  }));
};

export const getInvestments = async (userId: string, profileId: string) => {
  const transactionsRef = collection(db, `users/${userId}/profiles/${profileId}/transactions`);
  const q = query(transactionsRef, where('type', '==', 'inversion'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ 
    id: doc.id, 
    ...doc.data() 
  }));
};

export const getIncomesLinkedToInvestment = async (userId: string, profileId: string, investmentId: string) => {
  const transactionsRef = collection(db, `users/${userId}/profiles/${profileId}/transactions`);
  const q = query(
    transactionsRef, 
    where('type', '==', 'ingreso'),
    where('inversionIdRelacionada', '==', investmentId)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ 
    id: doc.id, 
    ...doc.data() 
  }));
};

export const createCategory = async (
  userId: string, 
  profileId: string, 
  categoryId: string, 
  name: string, 
  type: string
): Promise<void> => {
  const catRef = doc(db, `users/${userId}/profiles/${profileId}/categories/${categoryId}`);
  await setDoc(catRef, { name, type });
};

export const deleteCategory = async (userId: string, profileId: string, categoryId: string) => {
  const catRef = doc(db, `users/${userId}/profiles/${profileId}/categories/${categoryId}`);
  await deleteDoc(catRef);
};

export const deleteTransaction = async (userId: string, profileId: string, transactionId: string) => {
  const txRef = doc(db, `users/${userId}/profiles/${profileId}/transactions/${transactionId}`);
  await deleteDoc(txRef);
};

export const updateTransaction = async (userId: string, profileId: string, transactionId: string, data: any) => {
  const txRef = doc(db, `users/${userId}/profiles/${profileId}/transactions/${transactionId}`);
  await updateDoc(txRef, data);
};

export const createObligation = async (userId: string, profileId: string, data: any) => {
  const obRef = collection(db, `users/${userId}/profiles/${profileId}/obligations`);
  await addDoc(obRef, data);
};

export const deleteObligation = async (userId: string, profileId: string, obligationId: string) => {
  const obRef = doc(db, `users/${userId}/profiles/${profileId}/obligations/${obligationId}`);
  await deleteDoc(obRef);
};

export const updateObligation = async (userId: string, profileId: string, obligationId: string, data: any) => {
  const obRef = doc(db, `users/${userId}/profiles/${profileId}/obligations/${obligationId}`);
  await updateDoc(obRef, data);
};

export const createProject = async (userId: string, profileId: string, data: any) => {
  const projRef = collection(db, `users/${userId}/profiles/${profileId}/projects`);
  await addDoc(projRef, data);
};

export const deleteProject = async (userId: string, profileId: string, projectId: string) => {
  const projRef = doc(db, `users/${userId}/profiles/${profileId}/projects/${projectId}`);
  await deleteDoc(projRef);
};

export const updateProject = async (userId: string, profileId: string, projectId: string, data: any) => {
  const projRef = doc(db, `users/${userId}/profiles/${profileId}/projects/${projectId}`);
  await updateDoc(projRef, data);
};

export const createTask = async (userId: string, profileId: string, projectId: string, data: any) => {
  const taskRef = collection(db, `users/${userId}/profiles/${profileId}/projects/${projectId}/tasks`);
  await addDoc(taskRef, data);
};

export const updateTask = async (userId: string, profileId: string, projectId: string, taskId: string, data: any) => {
  const taskRef = doc(db, `users/${userId}/profiles/${profileId}/projects/${projectId}/tasks/${taskId}`);
  await updateDoc(taskRef, data);
};

export const completeTaskWithRecurrence = async (
  userId: string, 
  profileId: string, 
  projectId: string, 
  task: any // The full task object including id, titulo, isRecurring, recurrenceType, etc.
) => {
  const taskRef = doc(db, `users/${userId}/profiles/${profileId}/projects/${projectId}/tasks/${task.id}`);
  const batch = writeBatch(db);

  // 1. Mark current task as completed
  batch.update(taskRef, { 
     isCompleted: true, 
     completedAt: new Date() 
  });

  // 2. If it's recurring, clone it with a new date
  if (task.isRecurring && task.recurrenceType) {
      let nextDate = new Date(); // default to today
      if (task.dueDate && task.dueDate.toDate) {
         nextDate = new Date(task.dueDate.toDate());
      } else if (task.dueDate instanceof Date) {
         nextDate = new Date(task.dueDate);
      }

      if (task.recurrenceType === 'daily') {
         nextDate.setDate(nextDate.getDate() + 1);
      } else if (task.recurrenceType === 'weekly') {
         nextDate.setDate(nextDate.getDate() + 7);
      } else if (task.recurrenceType === 'monthly') {
         nextDate.setMonth(nextDate.getMonth() + 1);
      }

      const newTaskRef = doc(collection(db, `users/${userId}/profiles/${profileId}/projects/${projectId}/tasks`));
      batch.set(newTaskRef, {
         titulo: task.titulo,
         isCompleted: false,
         createdAt: new Date(),
         dueDate: nextDate,
         timeOfDay: task.timeOfDay || null,
         isRecurring: true,
         recurrenceType: task.recurrenceType
      });
  }

  await batch.commit();
};

export const deleteTask = async (userId: string, profileId: string, projectId: string, taskId: string) => {
  const taskRef = doc(db, `users/${userId}/profiles/${profileId}/projects/${projectId}/tasks/${taskId}`);
  await deleteDoc(taskRef);
};

export const createNote = async (userId: string, profileId: string, data: any) => {
  const notesRef = collection(db, `users/${userId}/profiles/${profileId}/notes`);
  await addDoc(notesRef, data);
};

export const updateNote = async (userId: string, profileId: string, noteId: string, data: any) => {
  const noteRef = doc(db, `users/${userId}/profiles/${profileId}/notes/${noteId}`);
  await updateDoc(noteRef, data);
};

export const deleteNote = async (userId: string, profileId: string, noteId: string) => {
  const noteRef = doc(db, `users/${userId}/profiles/${profileId}/notes/${noteId}`);
  await deleteDoc(noteRef);
};

export const createRecurringExpense = async (userId: string, profileId: string, data: any) => {
  const ref = collection(db, `users/${userId}/profiles/${profileId}/recurring_expenses`);
  await addDoc(ref, data);
};

export const updateRecurringExpense = async (userId: string, profileId: string, expenseId: string, data: any) => {
  const ref = doc(db, `users/${userId}/profiles/${profileId}/recurring_expenses/${expenseId}`);
  await updateDoc(ref, data);
};

export const deleteRecurringExpense = async (userId: string, profileId: string, expenseId: string) => {
  const ref = doc(db, `users/${userId}/profiles/${profileId}/recurring_expenses/${expenseId}`);
  await deleteDoc(ref);
};

// Separados
export const createSeparado = async (userId: string, profileId: string, data: any) => {
  const ref = collection(db, `users/${userId}/profiles/${profileId}/separados`);
  const docRef = await addDoc(ref, {
    ...data,
    createdAt: data.createdAt ? (data.createdAt instanceof Date ? Timestamp.fromDate(data.createdAt) : data.createdAt) : Timestamp.fromDate(new Date()),
    updatedAt: Timestamp.fromDate(new Date())
  });
  return docRef.id;
};

export const updateSeparado = async (userId: string, profileId: string, separadoId: string, data: any) => {
  const ref = doc(db, `users/${userId}/profiles/${profileId}/separados/${separadoId}`);
  await updateDoc(ref, {
    ...data,
    updatedAt: Timestamp.fromDate(new Date())
  });
};

export const deleteSeparado = async (userId: string, profileId: string, separadoId: string) => {
  const ref = doc(db, `users/${userId}/profiles/${profileId}/separados/${separadoId}`);
  await deleteDoc(ref);
};

export const toggleTransactionStatus = async (
  userId: string,
  profileId: string,
  txId: string,
  newStatus: 'liquidado' | 'pendiente'
) => {
  const txRef = doc(db, `users/${userId}/profiles/${profileId}/transactions/${txId}`);
  await updateDoc(txRef, {
    status: newStatus,
    disbursementStatus: newStatus === 'liquidado' ? 'desembolsado' : 'pendiente'
  });
};

export const toggleTransactionDisbursement = async (
  userId: string,
  profileId: string,
  txId: string,
  newStatus: 'desembolsado' | 'pendiente'
) => {
  const txRef = doc(db, `users/${userId}/profiles/${profileId}/transactions/${txId}`);
  await updateDoc(txRef, {
    disbursementStatus: newStatus,
    status: newStatus === 'desembolsado' ? 'liquidado' : 'pendiente'
  });
};

/**
 * Registra un abono a un apartado:
 * 1. Crea la transacción de ingreso para el flujo de caja del día
 * 2. Actualiza el totalAbonado del apartado y su lista de abonos
 */
export const addAbonoToSeparado = async (
  userId: string,
  profileId: string,
  separadoId: string,
  separado: { cliente: string; valorTotal: number; totalAbonado: number; abonos?: any[] },
  abonoData: { amount: number; paymentMethod?: string; note?: string; date?: Date }
) => {
  const batch = writeBatch(db);
  const now = abonoData.date || createColombiaDateTime(getTodayColombia());
  const txId = crypto.randomUUID();
  const txRef = doc(db, `users/${userId}/profiles/${profileId}/transactions/${txId}`);

  // Transacción en flujo de caja del día
  batch.set(txRef, {
    amount: abonoData.amount,
    type: 'ingreso',
    date: Timestamp.fromDate(now),
    categoryId: 'abono-separado',
    description: `Abono apartado: ${separado.cliente}${abonoData.note ? ` - ${abonoData.note}` : ''}`,
    paymentMethod: abonoData.paymentMethod || 'contado',
    separadoId,
    status: 'liquidado',
    disbursementStatus: 'desembolsado',
    createdAt: Timestamp.fromDate(now)
  });

  const newTotalAbonado = (separado.totalAbonado || 0) + abonoData.amount;
  const isCompleted = newTotalAbonado >= separado.valorTotal;

  const abonoItem = {
    id: txId,
    amount: abonoData.amount,
    date: Timestamp.fromDate(now),
    paymentMethod: abonoData.paymentMethod || 'contado',
    note: abonoData.note || '',
    transactionId: txId
  };

  const sepRef = doc(db, `users/${userId}/profiles/${profileId}/separados/${separadoId}`);
  batch.update(sepRef, {
    totalAbonado: newTotalAbonado,
    estado: isCompleted ? 'completado' : 'pendiente',
    updatedAt: Timestamp.fromDate(now),
    abonos: [...(separado.abonos || []), abonoItem]
  });

  await batch.commit();
};

/**
 * Liquida un apartado pagando el 100% del saldo pendiente:
 * 1. Genera la transacción de ingreso por el saldo restante con el método elegido
 * 2. Marca el apartado como 'completado'
 */
export const liquidateSeparado = async (
  userId: string,
  profileId: string,
  separado: { id: string; cliente: string; valorTotal: number; totalAbonado: number; abonos?: any[] },
  liquidacionData: {
    paymentMethod: string;
    note?: string;
    date?: Date;
    grossAmount?: number;
    netAmount?: number;
    commissionRate?: number;
    commissionAmount?: number;
    disbursementDays?: number;
    estimatedDisbursementDate?: Date;
    disbursementStatus?: 'desembolsado' | 'pendiente';
  }
) => {
  const batch = writeBatch(db);
  const now = liquidacionData.date || createColombiaDateTime(getTodayColombia());
  const falta = Math.max(0, separado.valorTotal - (separado.totalAbonado || 0));

  if (falta > 0) {
    const txId = crypto.randomUUID();
    const txRef = doc(db, `users/${userId}/profiles/${profileId}/transactions/${txId}`);

    const txPayload: any = {
      amount: liquidacionData.netAmount !== undefined ? liquidacionData.netAmount : falta,
      type: 'ingreso',
      date: Timestamp.fromDate(now),
      categoryId: 'abono-separado',
      description: `Liquidación total apartado: ${separado.cliente}${liquidacionData.note ? ` - ${liquidacionData.note}` : ''}`,
      paymentMethod: liquidacionData.paymentMethod || 'contado',
      separadoId: separado.id,
      grossAmount: falta,
      createdAt: Timestamp.fromDate(now)
    };

    if (liquidacionData.commissionRate !== undefined) txPayload.commissionRate = liquidacionData.commissionRate;
    if (liquidacionData.commissionAmount !== undefined) txPayload.commissionAmount = liquidacionData.commissionAmount;
    if (liquidacionData.netAmount !== undefined) txPayload.netAmount = liquidacionData.netAmount;
    if (liquidacionData.disbursementDays !== undefined) txPayload.disbursementDays = liquidacionData.disbursementDays;
    if (liquidacionData.estimatedDisbursementDate) {
      txPayload.estimatedDisbursementDate = Timestamp.fromDate(new Date(liquidacionData.estimatedDisbursementDate));
    }
    if (liquidacionData.disbursementStatus) {
      txPayload.disbursementStatus = liquidacionData.disbursementStatus;
      txPayload.status = liquidacionData.disbursementStatus === 'desembolsado' ? 'liquidado' : 'pendiente';
    } else {
      txPayload.disbursementStatus = 'desembolsado';
      txPayload.status = 'liquidado';
    }

    batch.set(txRef, txPayload);

    const abonoItem = {
      id: txId,
      amount: falta,
      date: Timestamp.fromDate(now),
      paymentMethod: liquidacionData.paymentMethod || 'contado',
      note: 'Liquidación final' + (liquidacionData.note ? ` - ${liquidacionData.note}` : ''),
      transactionId: txId
    };

    const sepRef = doc(db, `users/${userId}/profiles/${profileId}/separados/${separado.id}`);
    batch.update(sepRef, {
      totalAbonado: separado.valorTotal,
      estado: 'completado',
      updatedAt: Timestamp.fromDate(now),
      abonos: [...(separado.abonos || []), abonoItem]
    });
  } else {
    const sepRef = doc(db, `users/${userId}/profiles/${profileId}/separados/${separado.id}`);
    batch.update(sepRef, {
      totalAbonado: separado.valorTotal,
      estado: 'completado',
      updatedAt: Timestamp.fromDate(now)
    });
  }

  await batch.commit();
};

/**
 * Registra el pago de una obligación recurrente o deuda.
 * 1. Crea la transacción en el historial.
 * 2. Actualiza el gasto recurrente (ultimoPago, remainingAmount, paidInstallments).
 */
export const payRecurringExpense = async (
  userId: string, 
  profileId: string, 
  expense: any // RecurringExpense extendido
) => {
  const batch = writeBatch(db);
  
  // 1. Crear la transacción
  const txRef = doc(collection(db, `users/${userId}/profiles/${profileId}/transactions`));
  const now = createColombiaDateTime(getTodayColombia());
  
  batch.set(txRef, {
    amount: expense.monto,
    type: 'gasto_fijo',
    date: now,
    categoryId: expense.categoryId,
    description: `Pago: ${expense.titulo}${!expense.isRecurring ? ` (Cuota ${ (expense.paidInstallments || 0) + 1 })` : ''}`,
    createdAt: now
  });

  // 2. Actualizar el gasto recurrente
  const expenseRef = doc(db, `users/${userId}/profiles/${profileId}/recurring_expenses/${expense.id}`);
  const updateData: any = {
    ultimoPago: now
  };

  // Si es una deuda amortizable
  if (!expense.isRecurring) {
    const currentPaid = expense.paidInstallments || 0;
    const currentRemaining = expense.remainingAmount || 0;
    
    updateData.paidInstallments = currentPaid + 1;
    updateData.remainingAmount = Math.max(0, currentRemaining - expense.monto);
  }

  batch.update(expenseRef, updateData);

  await batch.commit();
};
