import React, { useState } from 'react';
import { Lock, Mail, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { adminService, type AdminAuthSession } from '../../services/adminService';

interface Props {
  onAuthenticated: (session: AdminAuthSession) => void;
}

export const AdminAuthGate: React.FC<Props> = ({ onAuthenticated }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const session = await adminService.login(email.trim(), password);
      onAuthenticated(session);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to verify administrator credentials.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#111111] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E6E2D8] rounded-2xl shadow-xl overflow-hidden">
        <div className="bg-[#111111] px-6 py-5 flex items-center justify-between border-b border-[#C69A3B]/30">
          <BrandLogo size="sm" />
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1F1B12] border border-[#C69A3B]/40 text-[10px] font-bold uppercase tracking-[0.18em] text-[#EAD28B]">
            <ShieldCheck className="w-3.5 h-3.5" />
            Protected Console
          </span>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <h1 className="text-xl font-extrabold text-[#111111]">Studio Admin Sign In</h1>
            <p className="text-xs text-zinc-500 mt-1">
              Sign in with your Printora server administrator credentials to unlock operations,
              orders, and print files.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#111111] mb-1">
              Administrator Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-3" />
              <input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@printora.in"
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#111111] mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-3" />
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter administrator password"
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-xl bg-[#111111] text-[#EAD28B] font-extrabold text-sm hover:bg-zinc-900 transition cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'VERIFYING SESSION...' : 'UNLOCK ADMIN CONSOLE'}
          </button>
        </form>
      </div>
    </div>
  );
};
