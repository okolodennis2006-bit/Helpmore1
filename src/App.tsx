import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { HomePage } from './components/HomePage';
import {
  AboutPage,
  EligibilityPage,
  FaqPage,
  HowItWorksPage,
  PrivacyPage,
  TermsPage,
} from './components/InfoPages';
import { Layout } from './components/Layout';
import { RegistrationPage } from './components/RegistrationPage';
import { RegistrationSuccessPage } from './components/RegistrationSuccessPage';
import type { AppRoute, ConfirmedApplicantReceipt } from './types/app';

const VALID_ROUTES: readonly AppRoute[] = [
  '/',
  '/about',
  '/eligibility',
  '/how-it-works',
  '/register',
  '/register/success',
  '/faq',
  '/privacy',
  '/terms',
  '/admin',
];

function parseRoute(pathname: string): AppRoute {
  const cleaned = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  if ((VALID_ROUTES as readonly string[]).includes(cleaned)) {
    return cleaned as AppRoute;
  }
  return '/';
}

const RECEIPT_STORAGE_KEY = 'helpmore_confirmed_receipt';

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? parseRoute(window.location.pathname) : '/'
  );

  const [confirmedReceipt, setConfirmedReceipt] = useState<ConfirmedApplicantReceipt | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.sessionStorage.getItem(RECEIPT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as ConfirmedApplicantReceipt;
      if (parsed && typeof parsed.application_ref === 'string') {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  });

  const navigate = useCallback((nextRoute: AppRoute) => {
    setRoute(nextRoute);
    if (typeof window !== 'undefined') {
      if (window.location.pathname !== nextRoute) {
        window.history.pushState({}, '', nextRoute);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleRegistrationSuccess = useCallback(
    (receipt: ConfirmedApplicantReceipt) => {
      setConfirmedReceipt(receipt);
      try {
        window.sessionStorage.setItem(RECEIPT_STORAGE_KEY, JSON.stringify(receipt));
      } catch {
        // Ignore storage restrictions
      }
      navigate('/register/success');
    },
    [navigate]
  );

  if (route === '/admin') {
    return (
      <div className="min-h-screen bg-[#F8FAF9] text-[#0E1A14]">
        <AdminDashboard onNavigate={navigate} />
      </div>
    );
  }

  return (
    <Layout currentRoute={route} onNavigate={navigate}>
      {route === '/' && <HomePage onNavigate={navigate} />}
      {route === '/about' && <AboutPage onNavigate={navigate} />}
      {route === '/eligibility' && <EligibilityPage onNavigate={navigate} />}
      {route === '/how-it-works' && <HowItWorksPage onNavigate={navigate} />}
      {route === '/register' && (
        <RegistrationPage onNavigate={navigate} onSuccess={handleRegistrationSuccess} />
      )}
      {route === '/register/success' && (
        <RegistrationSuccessPage receipt={confirmedReceipt} onNavigate={navigate} />
      )}
      {route === '/faq' && <FaqPage onNavigate={navigate} />}
      {route === '/privacy' && <PrivacyPage onNavigate={navigate} />}
      {route === '/terms' && <TermsPage onNavigate={navigate} />}
    </Layout>
  );
}
