import React, { useEffect, useRef, useState } from 'react';
import { Lock, MapPin, Phone, ShieldAlert, Smartphone, User, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiGet } from '../../services/apiClient';

export const AuthPanel: React.FC<{
  onSuccess?: () => void;
  promptReason?: string | null;
}> = ({ onSuccess, promptReason }) => {
  const {
    requestPhoneOtp,
    verifyPhoneOtp,
    loginWithPassword,
    loginWithGoogle,
    registerWithPassword,
    pushToast,
  } = useStore();
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const googleBtnRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    apiGet<{ enabled: boolean; clientId: string | null }>('/api/v1/auth/google/config')
      .then((res) => {
        if (res.enabled && res.clientId) setGoogleClientId(res.clientId);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return;
    const renderGoogleButton = () => {
      const g = (window as unknown as {
        google?: {
          accounts?: {
            id?: {
              initialize: (opts: Record<string, unknown>) => void;
              renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
            };
          };
        };
      }).google;
      if (!g?.accounts?.id || !googleBtnRef.current) return;
      g.accounts.id.initialize({
        client_id: googleClientId,
        callback: (resp: { credential?: string }) => {
          if (resp.credential) {
            void loginWithGoogle(resp.credential).then(() => onSuccess?.());
          }
        },
      });
      g.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 340,
      });
    };

    if ((window as unknown as { google?: unknown }).google) {
      renderGoogleButton();
      return;
    }
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = renderGoogleButton;
      document.body.appendChild(script);
    } else {
      existing.addEventListener('load', renderGoogleButton, { once: true });
    }
  }, [googleClientId, loginWithGoogle, onSuccess]);

  const [mode, setMode] = useState<'otp' | 'password'>('otp');
  const [authAction, setAuthAction] = useState<'login' | 'register'>('login');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [isExistingOtpUser, setIsExistingOtpUser] = useState(true);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Optional address during registration (with Skip option)
  const [skipAddress, setSkipAddress] = useState(true);
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const buildOptionalAddress = () => {
    if (skipAddress) return undefined;
    if (!street.trim() || !city.trim() || !stateName.trim() || !pinCode.trim()) {
      return undefined;
    }
    return {
      label: 'Home' as const,
      fullName: fullName.trim() || undefined,
      phone: phone.trim() || undefined,
      street: street.trim(),
      city: city.trim(),
      state: stateName.trim(),
      pinCode: pinCode.trim(),
    };
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await requestPhoneOtp(phone.trim());
      setOtpSent(true);
      setIsExistingOtpUser(res.isExistingUser);
      setDevOtpHint(res.devOtp ?? null);
      pushToast({
        title: res.devOtp
          ? `Verification OTP ready: ${res.devOtp}`
          : 'OTP sent to your phone number',
        description: res.devOtp
          ? 'SMS provider not connected — enter this OTP below (or use Password tab).'
          : `Sent via SMS to ${res.phone}`,
        variant: 'gold',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send OTP');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await verifyPhoneOtp({
        phone: phone.trim(),
        otp: otp.trim(),
        fullName: isExistingOtpUser ? undefined : fullName.trim(),
        email: email.trim() || undefined,
        password: password.trim() || undefined,
        address: isExistingOtpUser ? undefined : buildOptionalAddress(),
      });
      onSuccess?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OTP verification failed');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      if (authAction === 'login') {
        await loginWithPassword({
          emailOrPhone: (phone || email).trim(),
          password,
        });
      } else {
        await registerWithPassword({
          fullName: fullName.trim(),
          phone: phone.trim() || undefined,
          email: email.trim() || undefined,
          password,
          address: buildOptionalAddress(),
        });
      }
      onSuccess?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#9E7722]">
          Print Zilla Account
        </span>
        <h2 className="text-xl sm:text-2xl font-extrabold text-[#111111] mt-1">
          {promptReason ? 'Login Required to Continue' : 'Sign In or Create Account'}
        </h2>
        <p className="text-xs text-zinc-600 mt-1">
          {promptReason ||
            'Once signed in, this device stays logged in automatically for 6 months unless you log out.'}
        </p>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#FAF9F6] border border-[#E6E2D8]">
        <button
          type="button"
          onClick={() => {
            setMode('otp');
            setErrorMsg(null);
          }}
          className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
            mode === 'otp' ? 'bg-[#111111] text-[#EAD28B]' : 'text-zinc-600'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" />
          Phone + OTP
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('password');
            setErrorMsg(null);
          }}
          className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
            mode === 'password' ? 'bg-[#111111] text-[#EAD28B]' : 'text-zinc-600'
          }`}
        >
          <Lock className="w-3.5 h-3.5" />
          Password
        </button>
      </div>

      {mode === 'otp' ? (
        !otpSent ? (
          <form onSubmit={handleSendOtp} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-[#111111] mb-1">
                Phone Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-zinc-400 absolute left-3 top-3" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g., 9876543210 or +919876543210"
                  className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 rounded-xl gold-shimmer-btn font-extrabold text-sm cursor-pointer disabled:opacity-50"
            >
              {busy ? 'SENDING OTP...' : 'SEND OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-3.5">
            {devOtpHint && (
              <div className="p-3 rounded-xl bg-[#FAF3DE] border border-[#DFC067] text-xs text-[#8E6919] flex items-center justify-between gap-2">
                <div>
                  Demo OTP (no SMS gateway key set yet):{' '}
                  <strong className="font-mono text-sm">{devOtpHint}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => setOtp(devOtpHint)}
                  className="px-2.5 py-1 rounded-lg bg-[#111111] text-[#EAD28B] text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  Fill OTP
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#111111] mb-1">
                Enter 6-digit OTP sent to {phone}
              </label>
              <input
                type="text"
                required
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="123456"
                className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm font-mono tracking-widest focus:outline-none focus:border-[#C69A3B]"
              />
            </div>

            {!isExistingOtpUser && (
              <>
                <div>
                  <label className="block text-xs font-bold text-[#111111] mb-1">
                    Full Name *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-zinc-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-[#111111] mb-1">
                      Email (optional)
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#111111] mb-1">
                      Password (optional)
                    </label>
                    <input
                      type="password"
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 8 chars"
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E6E2D8] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#111111] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#9E7722]" />
                      Delivery Address
                    </span>
                    <button
                      type="button"
                      onClick={() => setSkipAddress((v) => !v)}
                      className="text-[11px] font-bold text-[#9E7722] underline cursor-pointer"
                    >
                      {skipAddress ? '+ Add address now' : 'Skip for now (add later)'}
                    </button>
                  </div>

                  {!skipAddress && (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={street}
                        onChange={(e) => setStreet(e.target.value)}
                        placeholder="House no., Street, Apartment"
                        className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] bg-white text-xs focus:outline-none focus:border-[#C69A3B]"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="City"
                          className="h-9 px-2.5 rounded-lg border border-[#E6E2D8] bg-white text-xs"
                        />
                        <input
                          type="text"
                          value={stateName}
                          onChange={(e) => setStateName(e.target.value)}
                          placeholder="State"
                          className="h-9 px-2.5 rounded-lg border border-[#E6E2D8] bg-white text-xs"
                        />
                        <input
                          type="text"
                          value={pinCode}
                          onChange={(e) => setPinCode(e.target.value)}
                          placeholder="PIN Code"
                          className="h-9 px-2.5 rounded-lg border border-[#E6E2D8] bg-white text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setOtpSent(false);
                  setOtp('');
                }}
                className="px-4 h-11 rounded-xl border border-[#E6E2D8] text-xs font-bold cursor-pointer"
              >
                Change Phone
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 h-11 rounded-xl gold-shimmer-btn font-extrabold text-sm cursor-pointer disabled:opacity-50"
              >
                {busy
                  ? 'VERIFYING...'
                  : isExistingOtpUser
                  ? 'VERIFY & LOGIN'
                  : 'CREATE ACCOUNT'}
              </button>
            </div>
          </form>
        )
      ) : (
        <form onSubmit={handlePasswordSubmit} className="space-y-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-zinc-600">
              {authAction === 'login' ? 'Sign in with password' : 'Create new account'}
            </span>
            <button
              type="button"
              onClick={() =>
                setAuthAction((a) => (a === 'login' ? 'register' : 'login'))
              }
              className="font-bold text-[#9E7722] underline cursor-pointer"
            >
              {authAction === 'login' ? 'Need an account? Sign Up' : 'Already registered? Login'}
            </button>
          </div>

          {authAction === 'register' && (
            <div>
              <label className="block text-xs font-bold text-[#111111] mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#111111] mb-1">
              Phone Number {authAction === 'login' ? 'or Email' : '*'}
            </label>
            <input
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone no. or email"
              className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
            />
          </div>

          {authAction === 'register' && (
            <div>
              <label className="block text-xs font-bold text-[#111111] mb-1">
                Email (optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#111111] mb-1">Password *</label>
            <input
              type="password"
              required
              minLength={authAction === 'register' ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
            />
          </div>

          {authAction === 'register' && (
            <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E6E2D8] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#111111] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#9E7722]" />
                  Delivery Address
                </span>
                <button
                  type="button"
                  onClick={() => setSkipAddress((v) => !v)}
                  className="text-[11px] font-bold text-[#9E7722] underline cursor-pointer"
                >
                  {skipAddress ? '+ Add address now' : 'Skip for now (add later)'}
                </button>
              </div>
              {!skipAddress && (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    placeholder="House no., Street, Apartment"
                    className="w-full h-9 px-3 rounded-lg border border-[#E6E2D8] bg-white text-xs"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="City"
                      className="h-9 px-2.5 rounded-lg border border-[#E6E2D8] bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="State"
                      className="h-9 px-2.5 rounded-lg border border-[#E6E2D8] bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value)}
                      placeholder="PIN Code"
                      className="h-9 px-2.5 rounded-lg border border-[#E6E2D8] bg-white text-xs"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full h-11 rounded-xl gold-shimmer-btn font-extrabold text-sm cursor-pointer disabled:opacity-50"
          >
            {busy ? 'PLEASE WAIT...' : authAction === 'login' ? 'LOGIN' : 'CREATE ACCOUNT'}
          </button>
        </form>
      )}

      {googleClientId && (
        <div className="pt-2 space-y-2 border-t border-[#E6E2D8]">
          <p className="text-[11px] text-center font-semibold text-zinc-400">
            OR CONTINUE INSTANTLY
          </p>
          <div ref={googleBtnRef} className="flex justify-center" />
        </div>
      )}
    </div>
  );
};

export const AuthModal: React.FC = () => {
  const { authModalOpen, authModalReason, closeAuthModal } = useStore();
  if (!authModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-[#E6E2D8] rounded-2xl w-full max-w-md p-6 relative shadow-2xl max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={closeAuthModal}
          aria-label="Close login dialog"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <AuthPanel promptReason={authModalReason} onSuccess={closeAuthModal} />
      </div>
    </div>
  );
};
