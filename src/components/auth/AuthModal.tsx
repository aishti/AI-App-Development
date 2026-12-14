import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { auth } from '../../lib/firebase';
import {
  signInWithEmailAndPassword
} from 'firebase/auth';
import {
  signInPortalUser,
  sendPortalPasswordResetEmail,
  provisionFirebaseAuthAccount,
  modifyUserPasswordWithCredentials
} from '../../lib/firestoreSync';
import { User, DEFAULT_USER_PASSWORD, SUPER_ADMIN_EMAIL } from '../../types';
import { X, Lock, Mail, AlertTriangle, CheckCircle2, UserCheck, KeyRound, Copy, Check, Shield, Crown, Eye, EyeOff } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'signin' | 'forgot' | 'modify_admin_password';
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, initialMode = 'signin' }) => {
  const { currentUser, users, switchUser, signInUser } = useApp();
  const [mode, setMode] = useState<'signin' | 'forgot' | 'modify_admin_password'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedDefault, setCopiedDefault] = useState(false);

  // Super Admin Password Modify state
  const [adminCurrentPassword, setAdminCurrentPassword] = useState('');
  const [adminNewPassword, setAdminNewPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError(null);
      setSuccess(null);
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const superAdminUser = users.find(u => u.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase());

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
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
        setSuccess(`Signed in as ${result.user.name} (${result.user.role.toUpperCase()})`);
      } else {
        const cleanEmail = email.trim().toLowerCase();
        signInUser({
          id: `user-${Date.now()}`,
          name: cleanEmail.split('@')[0],
          email: cleanEmail,
          role: cleanEmail === SUPER_ADMIN_EMAIL.toLowerCase() ? 'admin' : 'member',
          active: true
        });
        setSuccess('Successfully authenticated.');
      }
      setTimeout(onClose, 600);
    } catch (err: any) {
      setError(err?.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSuperAdminQuickLogin = async () => {
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      if (superAdminUser) {
        // Provision in background if not already created
        provisionFirebaseAuthAccount(SUPER_ADMIN_EMAIL, DEFAULT_USER_PASSWORD).catch(() => {});
        switchUser(superAdminUser);
        setSuccess(`Signed in as Super Admin (${SUPER_ADMIN_EMAIL})`);
        setTimeout(onClose, 500);
      } else {
        setError('Super Admin account not found in team directory.');
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to sign in as Super Admin.');
    } finally {
      setLoading(false);
    }
  };

  const handleModifyAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!adminCurrentPassword) {
      setError('Current password is required.');
      return;
    }
    if (adminNewPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (adminNewPassword !== adminConfirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await modifyUserPasswordWithCredentials(
        SUPER_ADMIN_EMAIL,
        adminCurrentPassword,
        adminNewPassword
      );

      if (res.success) {
        setSuccess(`Super Admin password updated successfully! Please sign in with your new password.`);
        setAdminCurrentPassword('');
        setAdminNewPassword('');
        setAdminConfirmPassword('');
        // Automatically switch to signin mode after 2.5 seconds
        setTimeout(() => {
          setMode('signin');
          setEmail(SUPER_ADMIN_EMAIL);
        }, 2000);
      } else {
        setError(res.error || 'Failed to modify Super Admin password.');
      }
    } catch (err: any) {
      setError(err?.message || 'Password update failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      const targetEmail = mode === 'modify_admin_password' ? SUPER_ADMIN_EMAIL : email.trim();
      const res = await sendPortalPasswordResetEmail(targetEmail);
      setSuccess(res.message);
    } catch (err: any) {
      console.error('Password reset failed:', err);
      setError(err?.message || 'Could not send reset email. Please ensure the email address is valid.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemoLogin = (user: User) => {
    if (!user.active) {
      setError(`Cannot sign in as ${user.name}: account is deactivated.`);
      return;
    }
    switchUser(user);
    setSuccess(`Switched active profile to ${user.name} (${user.role.toUpperCase()})`);
    setTimeout(onClose, 500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              {mode === 'modify_admin_password' ? <KeyRound className="w-5 h-5 text-amber-600" /> : <Lock className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="font-bold text-slate-800 text-base">
                {mode === 'signin'
                  ? 'Sign In to Portal'
                  : mode === 'modify_admin_password'
                  ? 'Super Admin Security'
                  : 'Reset Password'}
              </h3>
              <p className="text-xs text-slate-500">
                {mode === 'modify_admin_password'
                  ? 'Change password for aishti@gmail.com'
                  : 'Internal Team Timesheet & Project Portal'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Prominent Super Admin Access Card */}
          <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-3.5 rounded-2xl shadow-sm border border-indigo-500/20">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center text-sm font-bold border border-amber-400/30">
                  👑
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-amber-300 uppercase tracking-wider">Super Admin</span>
                    <span className="text-[9px] bg-white/15 text-slate-200 px-1.5 py-0.2 rounded-sm font-medium">Owner</span>
                  </div>
                  <div className="text-xs font-semibold text-white font-mono">
                    {SUPER_ADMIN_EMAIL}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSuperAdminQuickLogin}
                  disabled={loading}
                  className="px-2.5 py-1.5 text-xs font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-xl shadow-xs transition-colors flex items-center gap-1"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>Login</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('modify_admin_password');
                    setError(null);
                    setSuccess(null);
                  }}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-xl border transition-colors flex items-center gap-1 ${
                    mode === 'modify_admin_password'
                      ? 'bg-indigo-600 text-white border-indigo-400'
                      : 'bg-white/10 hover:bg-white/20 text-indigo-100 border-white/15'
                  }`}
                  title="Modify Super Admin Password"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Password</span>
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {mode === 'modify_admin_password' ? (
            /* Dedicated Super Admin Password Modification Form */
            <form onSubmit={handleModifyAdminPassword} className="space-y-3.5 bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-indigo-600" />
                  <span>Modify Super Admin Password</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAdminCurrentPassword(DEFAULT_USER_PASSWORD);
                    navigator.clipboard.writeText(DEFAULT_USER_PASSWORD);
                    setCopiedDefault(true);
                    setTimeout(() => setCopiedDefault(false), 2000);
                  }}
                  className="text-[10px] text-indigo-600 font-mono bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded-sm hover:bg-indigo-100"
                >
                  {copiedDefault ? 'Copied default!' : `Default: ${DEFAULT_USER_PASSWORD}`}
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600 mb-1">
                  Super Admin Email
                </label>
                <input
                  type="email"
                  disabled
                  value={SUPER_ADMIN_EMAIL}
                  className="w-full px-3 py-1.5 text-xs bg-slate-100 border border-slate-300 rounded-xl text-slate-500 font-mono cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-600 mb-1">
                  Current Password
                </label>
                <div className="relative">
                  <input
                    type={showCurrentPass ? 'text' : 'password'}
                    required
                    value={adminCurrentPassword}
                    onChange={e => setAdminCurrentPassword(e.target.value)}
                    placeholder="Enter current or default password"
                    className="w-full pl-3 pr-9 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPass(!showCurrentPass)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                  >
                    {showCurrentPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-600 mb-1">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={adminNewPassword}
                      onChange={e => setAdminNewPassword(e.target.value)}
                      placeholder="Min 6 chars"
                      className="w-full pl-3 pr-8 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPass(!showNewPass)}
                      className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                    >
                      {showNewPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-600 mb-1">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={adminConfirmPassword}
                    onChange={e => setAdminConfirmPassword(e.target.value)}
                    placeholder="Confirm password"
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                    setSuccess(null);
                  }}
                  className="flex-1 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Back to Sign In
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{loading ? 'Updating...' : 'Save New Password'}</span>
                </button>
              </div>

              <div className="pt-2 border-t border-slate-200/80 text-center">
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={loading}
                  className="text-xs text-indigo-600 hover:underline"
                >
                  Forgot current password? Send reset email to {SUPER_ADMIN_EMAIL}
                </button>
              </div>
            </form>
          ) : mode === 'signin' ? (
            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="e.g. aishti@gmail.com"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError(null);
                      setSuccess(null);
                    }}
                    className="text-xs text-indigo-600 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                  />
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl shadow-xs transition-colors disabled:opacity-50"
              >
                {loading ? 'Authenticating...' : 'Sign In'}
              </button>

              <div className="flex items-center justify-between gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                <span className="text-slate-600">Fill Super Admin:</span>
                <button
                  type="button"
                  onClick={() => {
                    setEmail(SUPER_ADMIN_EMAIL);
                    setPassword(DEFAULT_USER_PASSWORD);
                  }}
                  className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-indigo-700 rounded-lg font-semibold text-[11px] transition-colors"
                >
                  ⚡ aishti@gmail.com
                </button>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-center">
                <p className="text-[11px] text-slate-500">
                  <strong className="text-slate-700">No self sign-up:</strong> Accounts are provisioned by an Admin or Boss.
                </p>
                <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-600">
                  <span>Default password:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPassword(DEFAULT_USER_PASSWORD);
                      navigator.clipboard.writeText(DEFAULT_USER_PASSWORD);
                      setCopiedDefault(true);
                      setTimeout(() => setCopiedDefault(false), 2000);
                    }}
                    className="font-mono font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-1.5 py-0.5 rounded-sm border border-indigo-200 inline-flex items-center gap-1 transition-colors"
                  >
                    {DEFAULT_USER_PASSWORD}
                    {copiedDefault ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-indigo-400" />}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <p className="text-xs text-slate-600">
                Enter your work email address and we will dispatch a secure link to reset your portal password.
              </p>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Work Email
                </label>
                <div className="relative">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="e.g. member@company.com"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                    setSuccess(null);
                  }}
                  className="flex-1 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Back to Sign In
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-50"
                >
                  Send Reset Link
                </button>
              </div>
            </form>
          )}

          {/* Quick Demo Switcher inside modal for seamless testing */}
          <div className="pt-4 border-t border-slate-100">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-2">
              Quick One-Click Test Accounts:
            </span>
            <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto">
              {users.map(u => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleQuickDemoLogin(u)}
                  className={`p-2 rounded-xl text-left border text-xs transition-colors flex items-center justify-between ${
                    currentUser.id === u.id
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-900 font-bold'
                      : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="truncate">
                    <div className="font-semibold truncate">{u.name}</div>
                    <div className="text-[10px] text-slate-400">{u.role}</div>
                  </div>
                  {currentUser.id === u.id && (
                    <UserCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
