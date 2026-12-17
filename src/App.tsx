import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './lib/firebase';
import { getProfiles } from './lib/firestore';
import { useAppStore } from './store/useAppStore';
import { resolveUserRoleInfo, ensureOwnerBusinessDoc } from './services/businessService';

import { MainLayout } from './components/layout/MainLayout';
import { AuthForm } from './components/auth/AuthForm';
import { DashboardView } from './components/dashboard/DashboardView';
import { OnboardingProfile } from './components/auth/OnboardingProfile';
import { SettingsView } from './components/settings/SettingsView';
import { InvestmentsView } from './components/investments/InvestmentsView';
import { TransactionsView } from './components/transactions/TransactionsView';
import { ObligationsView } from './components/obligations/ObligationsView';
import { RecurringExpensesView } from './components/recurring/RecurringExpensesView';
import { ProductivityWorkspace } from './components/productivity/ProductivityWorkspace';
import { SellerCashRegisterView } from './components/seller/SellerCashRegisterView';
import { motion, AnimatePresence } from 'framer-motion';

const AnimatedRoutes = () => {
  const { user, isLoading, profiles, userRole, sellerActive } = useAppStore();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F9] dark:bg-black">
        <div className="w-12 h-12 rounded-2xl bg-[#1A73E8]/15 flex items-center justify-center animate-pulse">
          <span className="text-[#1A73E8] font-bold text-xl">S</span>
        </div>
      </div>
    );
  }

  // Bloqueo de acceso si el usuario (dueño o vendedor) fue pausado desde Super Admin (active === false)
  if (user && !sellerActive) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F9] dark:bg-black p-4">
        <div className="app-card max-w-sm w-full p-6 text-center space-y-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Acceso pausado</h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Acceso pausado. Contacta al administrador.
          </p>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full h-11 rounded-full bg-[#1A73E8] text-white font-semibold text-sm active:scale-95 transition"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  // Si es dueño y no tiene perfiles creados, forzar Onboarding
  if (user && userRole === 'owner' && !isLoading && profiles.length === 0) {
    return <OnboardingProfile />;
  }

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        {user ? (
          <Route
            path="/"
            element={
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.22 }}
                className="w-full min-h-screen"
              >
                <MainLayout />
              </motion.div>
            }
          >
            {userRole === 'seller' ? (
              <>
                <Route index element={<Navigate to="/caja" replace />} />
                <Route path="caja" element={<SellerCashRegisterView />} />
                <Route path="*" element={<Navigate to="/caja" replace />} />
              </>
            ) : (
              <>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="dashboard" element={<DashboardView />} />
                <Route path="transactions" element={<TransactionsView />} />
                <Route path="productividad" element={<ProductivityWorkspace />} />
                <Route path="projects" element={<Navigate to="/productividad" replace />} />
                <Route path="investments" element={<InvestmentsView />} />
                <Route path="recurring" element={<RecurringExpensesView />} />
                <Route path="obligations" element={<ObligationsView />} />
                <Route path="settings" element={<SettingsView />} />
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </>
            )}
          </Route>
        ) : (
          <>
            <Route path="/login" element={<AuthForm />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </>
        )}
      </Routes>
    </AnimatePresence>
  );
};

function App() {
  const { setUser, setProfiles, setCurrentProfile, setIsLoading, setRoleContext } = useAppStore();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          // Garantizar documento raíz en users/{uid} (evita documentos fantasma en Firestore)
          await setDoc(
            doc(db, 'users', currentUser.uid),
            {
              uid: currentUser.uid,
              email: currentUser.email ? currentUser.email.toLowerCase() : '',
              displayName: currentUser.displayName || '',
              photoURL: currentUser.photoURL || '',
              lastLogin: serverTimestamp(),
            },
            { merge: true }
          ).catch((errSync) => {
            console.warn('[Auth] No se pudo sincronizar perfil raíz en users/{uid}:', errSync);
          });

          const roleInfo = await resolveUserRoleInfo(
            currentUser.uid,
            currentUser.email,
            currentUser.displayName
          );

          setRoleContext({
            userRole: roleInfo.role,
            businessId: roleInfo.businessId,
            ownerUid: roleInfo.ownerUid,
            userDisplayName: roleInfo.name,
            sellerActive: roleInfo.active,
            telegramChatId: roleInfo.telegramChatId ?? null,
          });

          const targetUid = roleInfo.ownerUid || currentUser.uid;
          const profilesData = await getProfiles(targetUid);
          // @ts-ignore
          setProfiles(profilesData);

          if (profilesData.length > 0) {
            const preferred = roleInfo.profileId
              ? profilesData.find((p: any) => p.id === roleInfo.profileId) || profilesData[0]
              : profilesData[0];
            // @ts-ignore
            setCurrentProfile(preferred);

            if (roleInfo.role === 'owner') {
              void ensureOwnerBusinessDoc(currentUser.uid, currentUser.email, (preferred as any)?.name);
            }
          } else if (roleInfo.role === 'owner') {
            void ensureOwnerBusinessDoc(currentUser.uid, currentUser.email);
          }
        } catch (error) {
          console.error('Error fetching profiles or role:', error);
        }
      } else {
        setProfiles([]);
        setCurrentProfile(null);
        setRoleContext({
          userRole: 'owner',
          businessId: null,
          ownerUid: null,
          userDisplayName: '',
          sellerActive: true,
          telegramChatId: null,
        });
      }
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [setUser, setProfiles, setCurrentProfile, setIsLoading, setRoleContext]);

  return (
    <Router>
      <AnimatedRoutes />
    </Router>
  );
}

export default App;
