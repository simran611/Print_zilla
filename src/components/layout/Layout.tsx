import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { AuthModal } from '../auth/AuthModal';
import { ToastContainer } from '../common/ToastContainer';
import { Footer } from './Footer';
import { Navbar } from './Navbar';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname, search } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname, search]);

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#111111]">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
      <ToastContainer />
      <AuthModal />
    </div>
  );
};
