import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ActiveTimersMenu } from '../tasks/ActiveTimersMenu';
import { User, Task } from '../../types';
import {
  Clock,
  UserCheck,
  ChevronDown,
  LogOut,
  LogIn,
  RefreshCw,
  Sparkles,
  Shield,
  Layers,
  Building2
} from 'lucide-react';

interface NavbarProps {
  onOpenAuth: () => void;
  onOpenProfile: () => void;
  onTimerCompleted?: (task: Task) => void;
  isMobileMenuOpen: boolean;
  onToggleMobileMenu: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenAuth,
  onOpenProfile,
  onTimerCompleted,
  isMobileMenuOpen,
  onToggleMobileMenu
}) => {
  const { currentUser, users, switchUser, signOutUser, isDemoDataActive, resetDemoData, currencyMode, setCurrencyMode, exchangeRate } = useApp();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Mobile Toggle + Portal Logo & Title */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <button
            onClick={onToggleMobileMenu}
            aria-label="Toggle navigation menu"
            className="md:hidden p-1.5 rounded-xl text-slate-600 hover:bg-slate-100 shrink-0"
          >
            <div className="w-5 h-4 flex flex-col justify-between">
              <span className="w-full h-0.5 bg-slate-700 rounded-full" />
              <span className="w-full h-0.5 bg-slate-700 rounded-full" />
              <span className="w-full h-0.5 bg-slate-700 rounded-full" />
            </div>
          </button>

          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white flex items-center justify-center font-bold shadow-md shadow-indigo-100 shrink-0">
            <Clock className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-900 text-sm sm:text-base tracking-tight whitespace-nowrap">
                Team Timesheet
              </span>
              <span className="hidden 2xl:inline-block text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100 whitespace-nowrap">
                Asia/Dhaka · {currencyMode === 'USD' ? `$ USD` : '৳ BDT'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 hidden xl:block truncate max-w-[230px]">
              Daily Hours, Projects, BU Allocation & Billing Portal
            </p>
          </div>
        </div>

        {/* Center: Currency Toggle + Demo Data Indicator */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Global Currency Switcher (BDT / USD) */}
          <div className="flex items-center bg-slate-100/90 p-0.5 rounded-xl border border-slate-200 text-xs shadow-2xs">
            <button
              onClick={() => setCurrencyMode('BDT')}
              className={`flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg font-bold transition-all whitespace-nowrap ${
                currencyMode === 'BDT'
                  ? 'bg-white text-indigo-700 shadow-2xs font-extrabold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              title="Calculate and display all amounts in BDT (৳)"
            >
              <span>৳ BDT</span>
            </button>
            <button
              onClick={() => setCurrencyMode('USD')}
              className={`flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg font-bold transition-all whitespace-nowrap ${
                currencyMode === 'USD'
                  ? 'bg-white text-indigo-700 shadow-2xs font-extrabold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
              title={`Calculate and display all amounts in USD ($) at 1 USD = ${exchangeRate} BDT`}
            >
              <span>$ USD</span>
            </button>
          </div>

          <span className="hidden xl:inline-flex items-center text-[10px] font-mono text-slate-400 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200 whitespace-nowrap">
            1 USD = {exchangeRate} BDT
          </span>

          <div className="hidden md:flex items-center gap-2">
            {isDemoDataActive ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                <span>Demo Data</span>
              </span>
            ) : (
              <button
                onClick={resetDemoData}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Load Demo</span>
              </button>
            )}
          </div>
        </div>

        {/* Right: Live Timers Menu + User Switcher & Sign Out */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <ActiveTimersMenu onTimerCompleted={onTimerCompleted} />

          {/* Quick User Switcher Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
              className="flex items-center gap-1.5 sm:gap-2.5 p-1 sm:px-3 sm:py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 transition-colors bg-white shadow-2xs"
            >
              {currentUser.avatar ? (
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  onError={e => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-bold shrink-0">
                  {currentUser.name.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="text-left hidden md:block">
                <div className="text-xs font-semibold text-slate-900 leading-tight">
                  {currentUser.name}
                </div>
                <div className="text-[10px] uppercase tracking-wider font-bold">
                  {currentUser.email.toLowerCase() === 'aishti@gmail.com' ? (
                    <span className="text-amber-600">👑 Super Admin</span>
                  ) : currentUser.role === 'admin' ? (
                    <span className="text-purple-600">● Admin</span>
                  ) : currentUser.role === 'boss' ? (
                    <span className="text-amber-600">★ Boss</span>
                  ) : (
                    <span className="text-slate-600">○ Member</span>
                  )}
                </div>
              </div>
              <ChevronDown className="w-4 h-4 text-slate-400" />
            </button>

            {/* Dropdown Menu */}
            {isUserMenuOpen && (
              <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50">
                {/* Profile & Security Quick Link */}
                <div className="p-2 border-b border-slate-100 space-y-1.5">
                  <button
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      onOpenProfile();
                    }}
                    className="w-full flex items-center gap-2.5 p-2 rounded-xl text-xs font-semibold text-slate-800 bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 transition-colors border border-slate-100"
                  >
                    <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold">
                      👤
                    </div>
                    <div className="text-left">
                      <div>My Profile & Password</div>
                      <div className="text-[10px] text-slate-400 font-normal">Update info & Modify password</div>
                    </div>
                  </button>

                  {currentUser.email.toLowerCase() !== 'aishti@gmail.com' && (
                    <button
                      onClick={() => {
                        const admin = users.find(u => u.email.toLowerCase() === 'aishti@gmail.com');
                        if (admin) switchUser(admin);
                        setIsUserMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between p-2 rounded-xl text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 transition-colors border border-amber-200"
                    >
                      <span className="flex items-center gap-1.5">
                        <span>👑</span> Login as Super Admin
                      </span>
                      <span className="text-[10px] text-amber-700 font-mono">aishti@...</span>
                    </button>
                  )}
                </div>

                <div className="px-4 py-2 border-b border-slate-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Switch Active User (For Testing):
                  </p>
                </div>

                <div className="max-h-60 overflow-y-auto p-1.5 space-y-1">
                  {users.map(u => (
                    <button
                      key={u.id}
                      onClick={() => {
                        switchUser(u);
                        setIsUserMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between p-2 rounded-xl text-xs transition-colors ${
                        currentUser.id === u.id
                          ? 'bg-indigo-50 font-bold text-indigo-900'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <img
                          src={u.avatar || 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100'}
                          alt={u.name}
                          className="w-6 h-6 rounded-full object-cover"
                        />
                        <div className="truncate text-left">
                          <div className="truncate">{u.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono truncate">{u.email}</div>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-sm uppercase font-semibold shrink-0 ${
                          u.role === 'admin'
                            ? 'bg-purple-100 text-purple-800'
                            : u.role === 'boss'
                            ? 'bg-amber-100 text-amber-800 font-bold'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {u.role}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="pt-2 border-t border-slate-100 px-2 space-y-1">
                  <button
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      onOpenAuth();
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
                  >
                    <LogIn className="w-3.5 h-3.5 text-slate-500" />
                    <span>Switch Credentials / Security</span>
                  </button>
                  <button
                    onClick={async () => {
                      setIsUserMenuOpen(false);
                      await signOutUser();
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5 text-rose-600" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Direct Top-Bar Sign Out Button */}
          <button
            type="button"
            onClick={signOutUser}
            aria-label="Sign Out"
            title="Sign out and return to Home page"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-rose-700 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );
};
