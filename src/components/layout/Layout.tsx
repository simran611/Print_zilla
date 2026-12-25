import React, { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { trackSiteVisitIfNeeded } from '../../services/analyticsTracker';
import { apiPost } from '../../services/apiClient';
import { AuthModal } from '../auth/AuthModal';
import { SupportChatWidget } from '../common/SupportChatWidget';
import { ToastContainer } from '../common/ToastContainer';
import { Footer } from './Footer';
import { Navbar } from './Navbar';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname, search } = useLocation();
  const navigationType = useNavigationType();
  const isAdminRoute = pathname.startsWith('/adminlim067');

  useEffect(() => {
    if (navigationType !== 'POP') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [pathname, search, navigationType]);

  useEffect(() => {
    trackSiteVisitIfNeeded(pathname);
  }, [pathname]);

  useEffect(() => {
    const params = new URLSearchParams(search);
    const refCode = params.get('ref')?.trim();
    if (!refCode) return;
    const normalized = refCode.toUpperCase();
    try {
      const prev = sessionStorage.getItem('printora_tracked_ref') ?? sessionStorage.getItem('print_zilla_tracked_ref');
      localStorage.setItem('printora_partner_ref_v1', normalized);
      if (prev !== normalized) {
        sessionStorage.setItem('printora_tracked_ref', normalized);
        void apiPost('/api/v1/partners/track', { code: normalized }).catch(() => {});
      }
    } catch {
      // ignore storage errors
    }
  }, [search]);

  if (isAdminRoute) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] text-[#111111]">
        {children}
        <ToastContainer />
        <AuthModal />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#111111]">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
      <SupportChatWidget />
      <ToastContainer />
      <AuthModal />
    </div>
  );
};
