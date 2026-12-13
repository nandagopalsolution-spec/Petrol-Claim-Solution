import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ArrowRight, ShieldCheck, KeyRound, CheckCircle2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isFirebaseConfigured } from '../services/firebase';

const DEMO_ACCOUNTS = [
  { label: 'Admin (Nanda Gopal)', email: 'nanda.gopal@fujitec.co.in', password: 'Admin@123', role: 'Admin' },
  { label: 'Employee (Arindam R.)', email: 'employee@fujitec.co.in', password: 'Fujitec@2026', role: 'Employee' },
  { label: 'Checker (Subrata M.)', email: 'checker@fujitec.co.in', password: 'Fujitec@2026', role: 'Checker' },
  { label: 'Approver (Debashis S.)', email: 'approver@fujitec.co.in', password: 'Fujitec@2026', role: 'Approver' },
];

export const LoginPage: React.FC = () => {
  const { loginWithEmail, loginWithGoogle, requestPasswordReset } = useApp();
  const navigate = useNavigate();

  const [email, setEmail] = useState('nanda.gopal@fujitec.co.in');
  const [password, setPassword] = useState('Admin@123');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetMessage, setResetMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const res = await loginWithEmail(email, password);
    setLoading(false);
    if (res.ok) {
      navigate('/claims', { replace: true });
    } else {
      setError(res.error || 'Unable to sign in.');
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleLoading(true);
    const res = await loginWithGoogle();
    setGoogleLoading(false);
    if (res.ok) {
      navigate('/claims', { replace: true });
    } else if (res.error) {
      setError(res.error);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await requestPasswordReset(resetEmail || email);
    setResetMessage({ ok: res.ok, text: res.message });
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-white dark:bg-[#0B1120]">
      {/* Left Brand Panel */}
      <div className="bg-[#0D1B2A] text-white p-8 sm:p-12 lg:p-16 flex flex-col justify-between relative overflow-hidden">
        {/* Subtle geometric accent lines */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 w-96 h-96 rounded-full border border-white/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-20 -bottom-28 w-80 h-80 rounded-full border border-[#E4002B]/25"
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-12 h-12 rounded-full overflow-hidden shrink-0 ring-1 ring-white/20 bg-[#0D1B2A]">
            <img
              src="/assets/aistudio/WhatsApp_Image_2026-08-25_at_1.50.59_PM_b319b1ee.jpeg"
              alt="Nanda Gopal Chatterjee Logo"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover scale-[1.36]"
            />
          </div>
          <div>
            <div className="text-sm font-bold tracking-widest">NANDA GOPAL</div>
            <div className="text-xs text-slate-400">Solution for Petrol Claim</div>
          </div>
        </div>

        <div className="relative z-10 my-12 lg:my-0 max-w-lg">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#E4002B] mb-3">
            Transport Reimbursement Management
          </p>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-tight [text-wrap:balance]">
            Petrol Claim
          </h1>
          <p className="mt-5 text-base sm:text-lg text-slate-300 leading-relaxed">
            Record every journey, calculate your reimbursement, and export your claim with
            confidence.
          </p>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 border-t border-white/10">
            <div>
              <div className="text-sm font-semibold text-white">Zero Manual Math</div>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                Odometer, route master, and mileage totals calculate live.
              </p>
            </div>
            <div>
              <div className="text-sm font-semibold text-white">Exact Corporate Export</div>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                Live-formula Excel &amp; A4 portrait PDF matching Fujitec sheets.
              </p>
            </div>
            <div>
              <div className="text-sm font-semibold text-white">Offline Field Ready</div>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                Installable PWA with automatic local &amp; Firestore cloud sync.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400 flex items-center justify-between gap-4">
          <span>Copyright © {new Date().getFullYear()} by Nanda Gopal</span>
          <span>Developed by Nanda Gopal</span>
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="flex items-center justify-center p-6 sm:p-12 lg:p-16 bg-[#F3F5F8] dark:bg-[#0B1120]">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7 sm:p-9 shadow-xs">
          {!forgotMode ? (
            <>
              <div className="mb-7">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#E4002B] mb-1.5">
                  Secure sign in
                </p>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                  Welcome back
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  Sign in with your Fujitec staff email to manage monthly transport claims.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Staff Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@fujitec.co.in"
                    autoComplete="email"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none focus:ring-2 focus:ring-[#E4002B]/20"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(email);
                        setResetMessage(null);
                        setForgotMode(true);
                      }}
                      className="text-xs font-medium text-[#E4002B] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 pr-10 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none focus:ring-2 focus:ring-[#E4002B]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#E4002B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#C20024] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <span>{loading ? 'Signing in...' : 'Sign in'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {isFirebaseConfigured && (
                <>
                  <div className="relative my-5">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-slate-200 dark:border-slate-800" />
                    </div>
                    <div className="relative flex justify-center text-xs">
                      <span className="bg-white dark:bg-slate-900 px-2.5 text-slate-500">
                        or cloud workspace
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={googleLoading}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      {googleLoading ? 'Connecting Google...' : 'Sign in with Google (Cloud Sync)'}
                    </span>
                  </button>
                </>
              )}

              {/* Quick Demo Role Switcher */}
              <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Quick sign-in accounts (Admin: <span className="font-mono">Admin@123</span> · Staff: <span className="font-mono">Fujitec@2026</span>):
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword(acc.password);
                        setError('');
                      }}
                      className={`text-left px-2.5 py-1.5 rounded-md border text-xs transition-colors ${
                        email === acc.email
                          ? 'border-[#E4002B] bg-red-50/60 dark:bg-red-950/30 text-slate-900 dark:text-white font-medium'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="truncate">{acc.label}</div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div>
              <div className="mb-6">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#E4002B] mb-1.5">
                  Account recovery
                </p>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[#E4002B]" />
                  Reset password
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  Enter your registered Fujitec staff email to initiate a password reset.
                </p>
              </div>

              {resetMessage && (
                <div
                  className={`mb-4 rounded-lg border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                    resetMessage.ok
                      ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                      : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                  }`}
                >
                  {resetMessage.ok && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
                  <span>{resetMessage.text}</span>
                </div>
              )}

              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="reset-email"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Staff Email
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="nanda.gopal@fujitec.co.in"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none focus:ring-2 focus:ring-[#E4002B]/20"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#E4002B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#C20024] transition-colors"
                >
                  Request Reset Instructions
                </button>
                <button
                  type="button"
                  onClick={() => setForgotMode(false)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Back to sign in
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
