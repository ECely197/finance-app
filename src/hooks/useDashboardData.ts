import { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAppStore } from '../store/useAppStore';

export const useDashboardData = (startStr: string, endStr: string) => {
  const { user, currentProfile } = useAppStore();
  const [data, setData] = useState<{ 
    transactions: any[], 
    categories: any[], 
    investments: any[], 
    linkedIncomes: any[],
    allPendingTransactions: any[]
  }>({
    transactions: [],
    categories: [],
    investments: [],
    linkedIncomes: [],
    allPendingTransactions: []
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || !currentProfile) return;

    let unsubscribeTxs: () => void;
    let unsubscribeCats: () => void;
    let unsubscribeInvs: () => void;
    let unsubscribeLinked: () => void;
    let unsubscribePending: () => void;

    const start = new Date(startStr);
    const end = new Date(endStr);

    setLoading(true);

    try {
      const txRef = collection(db, `users/${user.uid}/profiles/${currentProfile.id}/transactions`);

      // 1. Transactions subscription (for the date range)
      const txQuery = query(txRef, where('date', '>=', start), where('date', '<=', end));
      
      unsubscribeTxs = onSnapshot(txQuery, (snap) => {
        const txs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setData(prev => ({ ...prev, transactions: txs }));
      });

      // 2. All pending transactions for the profile (Dinero en tránsito acumulado)
      const pendingQuery = query(txRef, where('type', '==', 'ingreso'));
      unsubscribePending = onSnapshot(pendingQuery, (snap) => {
        const pendingList = snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .filter((d: any) => d.status === 'pendiente' || d.disbursementStatus === 'pendiente');
        
        pendingList.sort((a: any, b: any) => {
          const tA = a.estimatedDisbursementDate?.toDate 
            ? a.estimatedDisbursementDate.toDate().getTime() 
            : (a.date?.toDate ? a.date.toDate().getTime() : 0);
          const tB = b.estimatedDisbursementDate?.toDate 
            ? b.estimatedDisbursementDate.toDate().getTime() 
            : (b.date?.toDate ? b.date.toDate().getTime() : 0);
          return tA - tB;
        });

        setData(prev => ({ ...prev, allPendingTransactions: pendingList }));
      });

      // 3. Categories subscription (all categories for mapping)
      const catRef = collection(db, `users/${user.uid}/profiles/${currentProfile.id}/categories`);
      unsubscribeCats = onSnapshot(catRef, (snap) => {
        const cats = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setData(prev => ({ ...prev, categories: cats }));
      });

      // 4. Investments and Linked Incomes (for Business ROI)
      if (currentProfile.type === 'Business') {
          // Fetch all investments
          const invQuery = query(txRef, where('type', '==', 'inversion'));
          unsubscribeInvs = onSnapshot(invQuery, (snap) => {
             const invs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
             setData(prev => ({ ...prev, investments: invs }));
          });

          // Fetch all incomes (to find linked ones independently of date range)
          const incQuery = query(txRef, where('type', '==', 'ingreso'));
          unsubscribeLinked = onSnapshot(incQuery, (snap) => {
             const incomes = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter((d: any) => d.inversionIdRelacionada);
             setData(prev => ({ ...prev, linkedIncomes: incomes }));
          });
      }

      // Allow initial load
      setTimeout(() => setLoading(false), 800);

    } catch (error) {
      console.error(error);
      setLoading(false);
    }

    return () => {
      if (unsubscribeTxs) unsubscribeTxs();
      if (unsubscribePending) unsubscribePending();
      if (unsubscribeCats) unsubscribeCats();
      if (unsubscribeInvs) unsubscribeInvs();
      if (unsubscribeLinked) unsubscribeLinked();
    };

  }, [user, currentProfile, startStr, endStr]);

  return { ...data, loading };
};
