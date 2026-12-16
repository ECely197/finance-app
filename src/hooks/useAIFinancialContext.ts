import { useState, useEffect, useMemo } from 'react';
import { collection, query, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';
import { useRecurringExpenses } from './useRecurringExpenses';
import { useSeparadosData } from './useSeparadosData';
import { useObligationsData } from './useObligationsData';
import { buildFinancialContext, type FinancialAIContext } from '../utils/aiContextBuilder';

/**
 * Mantiene sincronizado el contexto financiero completo del espacio activo
 * (todos los movimientos, categorias, gastos fijos, apartados y metas)
 * para el Resumen Diario IA y el Chat Financiero.
 */
export const useAIFinancialContext = () => {
  const { user, currentProfile, profiles } = useAppStore();
  const { recurringExpenses } = useRecurringExpenses();
  const { separados } = useSeparadosData();
  const { processedObligations } = useObligationsData();

  const [allTransactions, setAllTransactions] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || !currentProfile) {
      setAllTransactions([]);
      setCategories([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const txRef = collection(db, `users/${user.uid}/profiles/${currentProfile.id}/transactions`);
    const catRef = collection(db, `users/${user.uid}/profiles/${currentProfile.id}/categories`);

    const unsubTx = onSnapshot(
      query(txRef),
      (snap) => {
        setAllTransactions(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error('Error cargando transacciones para IA:', err);
        setLoading(false);
      }
    );

    const unsubCat = onSnapshot(query(catRef), (snap) => {
      setCategories(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    return () => {
      unsubTx();
      unsubCat();
    };
  }, [user, currentProfile]);

  const aiContext: FinancialAIContext = useMemo(() => {
    return buildFinancialContext(allTransactions, recurringExpenses, currentProfile, {
      categories,
      separados,
      obligations: processedObligations,
      allProfiles: profiles,
    });
  }, [allTransactions, recurringExpenses, currentProfile, categories, separados, processedObligations, profiles]);

  return {
    aiContext,
    loading,
    hasData: allTransactions.length > 0 || recurringExpenses.length > 0,
  };
};
