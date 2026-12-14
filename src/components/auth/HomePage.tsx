import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  signInPortalUser,
  sendPortalPasswordResetEmail
} from '../../lib/firestoreSync';
import {
  validateSignInAttempt,
  validateForgotPasswordEmail
} from '../../utils/authUtils';
import { DEFAULT_USER_PASSWORD, SUPER_ADMIN_EMAIL } from '../../types';
import {
  Clock,
  Mail,
  KeyRound,
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  LogIn
} from 'lucide-react';

interface HomePageProps {
  onOpenAdminSecurity?: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onOpenAdminSecurity }) => {
  const { users, signInUser } = useApp();

  const [mode, setMode] = useState<'signin' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const validation = validateSignInAttempt(email, password, users);
    if (!validation.valid) {
      setError(validation.error || 'Please enter valid sign-in credentials.');
      return;
    }

    setLoading(true);
    try {
      const result = await signInPortalUser(email, password, users);
      if (!result.success) {
        setError(result.error || 'Invalid email or password.');
        setLoading(false);
        return;
      }

      if (result.user) {
        signInUser(result.user);
      } else {
        // Authenticated in Firebase Auth with email not yet in local directory list
        const cleanEmail = email.trim().toLowerCase();
        signInUser({
          id: `user-${Date.now()}`,
          name: cleanEmail.split('@')[0],
          email: cleanEmail,
          role: cleanEmail === SUPER_ADMIN_EMAIL.toLowerCase() ? 'admin' : 'member',
          active: true
        });
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to sign in right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const validation = validateForgotPasswordEmail(email);
    if (!validation.valid) {
      setError(validation.error || 'Please enter a valid work email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await sendPortalPasswordResetEmail(validation.cleanEmail);
      setSuccess(res.message);
    } catch (err: any) {
      setError(err?.message || 'Could not send reset email. Please verify your email address.');
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (nextMode: 'signin' | 'forgot') => {
    setMode(nextMode);
    setError(null);
    setSuccess(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Simple Single-Row Top Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
            <span className="text-base font-bold tracking-tight text-slate-900">
              Team Timesheet
            </span>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {onOpenAdminSecurity && (
              <button
                type="button"
                onClick={onOpenAdminSecurity}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded-md px-2 py-1"
              >
                Admin Password Settings
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Centered Content */}
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-8 space-y-6">
            {/* Heading */}
            <div className="space-y-1.5">
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight text-balance">
                {mode === 'signin' ? 'Sign in to your workspace' : 'Forgot your password?'}
              </h1>
              <p className="text-sm text-slate-500 leading-relaxed">
                {mode === 'signin'
                  ? 'Log daily tasks, review assigned projects, and manage team timesheets.'
                  : 'Enter your work email address to receive a password reset link.'}
              </p>
            </div>

            {/* Feedback Messages */}
            {error && (
              <div
                role="alert"
                className="p-3.5 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5"
              >
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div
                role="status"
                className="p-3.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2.5"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{success}</span>
              </div>
            )}

            {mode === 'signin' ? (
              <form onSubmit={handleSignInSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="home-email"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Work Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      id="home-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="home-password"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 hover:underline whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      id="home-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-10 pr-10 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(prev => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-2.5 p-0.5 text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-indigo-600"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{loading ? 'Signing in...' : 'Sign In'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="reset-email"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Work Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="flex-1 py-2.5 px-4 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Sign In</span>
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 py-2.5 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {loading ? 'Sending...' : 'Send Reset Link'}
                  </button>
                </div>
              </form>
            )}

            {/* Quiet Helper Footer inside Card */}
            <div className="pt-5 border-t border-slate-100 flex items-center justify-between gap-3 text-xs text-slate-500">
              <span>
                Default password:{' '}
                <code className="font-mono font-semibold text-slate-700">{DEFAULT_USER_PASSWORD}</code>
              </span>
              {mode === 'signin' && (
                <button
                  type="button"
                  onClick={() => {
                    setEmail(SUPER_ADMIN_EMAIL);
                    setPassword(DEFAULT_USER_PASSWORD);
                    setError(null);
                  }}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 hover:underline whitespace-nowrap shrink-0"
                >
                  Fill Super Admin
                </button>
              )}
            </div>
          </div>

          <p className="text-center text-xs text-slate-400">
            Asia/Dhaka · Accounts are provisioned by Admin or Boss
          </p>
        </div>
      </main>
    </div>
  );
};
