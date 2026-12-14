import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  User,
  BusinessUnit,
  Project,
  Rate,
  Holiday,
  ProjectStatus,
  UserRole,
  ProjectResource,
  DESIGNATIONS,
  DayScheduleType,
  WorkScheduleConfig,
  SUPER_ADMIN_EMAIL,
  DEFAULT_USER_PASSWORD
} from '../../types';
import { formatCurrencyBDT, formatCurrency, convertBDTtoUSD, getEffectiveRate } from '../../utils/rateCalculator';
import { toDhakaDateString, DAY_NAMES, DAY_SHORTS, DEFAULT_WORK_SCHEDULE } from '../../utils/timeUtils';
import { ProjectFormModal } from '../projects/ProjectFormModal';
import {
  Users,
  Building2,
  FolderKanban,
  DollarSign,
  Calendar,
  Database,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Power,
  Coins,
  Clock,
  Coffee
} from 'lucide-react';

export const SettingsView: React.FC = () => {
  const {
    currentUser,
    users,
    businessUnits,
    projects,
    rates,
    holidays,
    isDemoDataActive,
    currencyMode,
    exchangeRate,
    updateExchangeRate,
    formatMoney,
    formatRateMoney,
    addUser,
    updateUserRole,
    toggleUserActive,
    deleteUser,
    canManage,
    isAdmin,
    isBoss,
    addBusinessUnit,
    updateBusinessUnit,
    addProject,
    updateProject,
    addRate,
    updateRate,
    addHoliday,
    deleteHoliday,
    resetDemoData,
    clearAllDemoData,
    workSchedule,
    updateWorkSchedule,
    updateDayScheduleType,
    resetWorkSchedule
  } = useApp();

  const [activeTab, setActiveTab] = useState<
    'users' | 'bus' | 'projects' | 'rates' | 'holidays' | 'demo'
  >('users');

  const [scheduleStartDay, setScheduleStartDay] = useState<number>(workSchedule?.startDayIndex ?? 6);
  const [scheduleFullHours, setScheduleFullHours] = useState<number>(workSchedule?.defaultFullDayHours ?? 8);
  const [scheduleHalfHours, setScheduleHalfHours] = useState<number>(workSchedule?.defaultHalfDayHours ?? 4);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const clearAlerts = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  // --- Exchange Rate State ---
  const [editExchangeRate, setEditExchangeRate] = useState<string>(() => String(exchangeRate));

  // --- User Form Modal States ---
  const [isAddUserOpen, setIsAddUserOpen] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('member');
  const [newUserDesignation, setNewUserDesignation] = useState<string>('Senior Software Engineer');
  const [newUserPhone, setNewUserPhone] = useState<string>('');

  // --- BU Form States ---
  const [isBuModalOpen, setIsBuModalOpen] = useState(false);
  const [editingBu, setEditingBu] = useState<BusinessUnit | null>(null);
  const [buName, setBuName] = useState('');
  const [buCode, setBuCode] = useState('');
  const [buColor, setBuColor] = useState('#2563eb');

  // --- Project Form States ---
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  // --- Rate Form States ---
  const [isRateModalOpen, setIsRateModalOpen] = useState(false);
  const [editingRate, setEditingRate] = useState<Rate | null>(null);
  const [rateAmount, setRateAmount] = useState('1800');
  const [rateEffectiveFrom, setRateEffectiveFrom] = useState(toDhakaDateString());
  const [rateScope, setRateScope] = useState<'default' | string>('default');
  const [rateDesignation, setRateDesignation] = useState<string>('all');

  // --- Holiday Form States ---
  const [isHolidayModalOpen, setIsHolidayModalOpen] = useState(false);
  const [holidayName, setHolidayName] = useState('');
  const [holidayDate, setHolidayDate] = useState(toDhakaDateString());

  // Handlers for User management
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    const res = await addUser(newUserName, newUserEmail, newUserRole, newUserDesignation, newUserPhone);
    if (res.success) {
      setSuccessMsg(
        `User ${newUserName} created! Account provisioned with default password: ${DEFAULT_USER_PASSWORD}`
      );
      setIsAddUserOpen(false);
      setNewUserName('');
      setNewUserEmail('');
      setNewUserRole('member');
      setNewUserPhone('');
      setNewUserDesignation('Senior Software Engineer');
    } else {
      setErrorMsg(res.error || 'Failed to create user');
    }
  };

  // Handler for Conversion Rate
  const handleSaveExchangeRate = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    const rateNum = parseFloat(editExchangeRate);
    if (isNaN(rateNum) || rateNum <= 0) {
      setErrorMsg('Please enter a valid exchange rate (e.g. 120)');
      return;
    }
    const res = await updateExchangeRate(rateNum);
    if (res.success) {
      setSuccessMsg(`USD/BDT Conversion rate set to 1 USD = ${rateNum} BDT.`);
    } else {
      setErrorMsg(res.error || 'Failed to update conversion rate');
    }
  };

  const handleToggleRole = async (u: User, newRole: UserRole) => {
    clearAlerts();
    if (u.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()) {
      setErrorMsg(`Cannot change role of ${SUPER_ADMIN_EMAIL} (System Admin).`);
      return;
    }
    const res = await updateUserRole(u.id, newRole);
    if (!res.success) {
      setErrorMsg(res.error || 'Failed to change role');
    } else {
      setSuccessMsg(`User ${u.name} role updated to ${newRole.toUpperCase()}.`);
    }
  };

  const handleDeleteUser = async (u: User) => {
    clearAlerts();
    const res = await deleteUser(u.id);
    if (!res.success) {
      setErrorMsg(res.error || 'Failed to delete user');
    } else {
      setSuccessMsg(`User ${u.name} has been removed.`);
      setDeleteConfirmId(null);
    }
  };

  const handleToggleActive = async (u: User) => {
    clearAlerts();
    const res = await toggleUserActive(u.id);
    if (!res.success) {
      setErrorMsg(res.error || 'Failed to update user status');
    } else {
      setSuccessMsg(`User ${u.name} status updated.`);
    }
  };

  // BU handlers
  const handleSaveBU = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    if (editingBu) {
      await updateBusinessUnit(editingBu.id, {
        name: buName,
        code: buCode,
        color: buColor
      });
      setSuccessMsg(`BU ${buCode} updated.`);
    } else {
      await addBusinessUnit({
        name: buName,
        code: buCode,
        color: buColor,
        active: true
      });
      setSuccessMsg(`BU ${buCode} created.`);
    }
    setIsBuModalOpen(false);
  };

  // Rate handlers
  const handleSaveRate = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    const amount = parseFloat(rateAmount);
    if (isNaN(amount) || amount <= 0) {
      setErrorMsg('Rate amount must be greater than 0.');
      return;
    }

    const designationVal = rateDesignation === 'all' ? undefined : rateDesignation;

    if (editingRate) {
      await updateRate(editingRate.id, {
        amountPerHour: amount,
        effectiveFrom: rateEffectiveFrom,
        scope: rateScope,
        designation: designationVal
      });
      setSuccessMsg('Rate updated.');
    } else {
      await addRate({
        amountPerHour: amount,
        effectiveFrom: rateEffectiveFrom,
        scope: rateScope,
        designation: designationVal
      });
      setSuccessMsg('New rate record added.');
    }
    setIsRateModalOpen(false);
  };

  // Holiday handlers
  const handleSaveHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    if (!holidayName.trim() || !holidayDate) {
      setErrorMsg('Holiday name and date are required.');
      return;
    }
    await addHoliday({
      name: holidayName.trim(),
      date: holidayDate
    });
    setSuccessMsg(`Holiday ${holidayName} added.`);
    setIsHolidayModalOpen(false);
    setHolidayName('');
  };

  return (
    <div className="space-y-6">
      {/* Settings Navigation Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-2 flex flex-wrap gap-1">
        <button
          onClick={() => {
            setActiveTab('users');
            clearAlerts();
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-all ${
            activeTab === 'users'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Team Members & Roles</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('bus');
            clearAlerts();
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-all ${
            activeTab === 'bus'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Business Units (BUs)</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('projects');
            clearAlerts();
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-all ${
            activeTab === 'projects'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <FolderKanban className="w-4 h-4" />
          <span>Projects</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('rates');
            clearAlerts();
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-all ${
            activeTab === 'rates'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <DollarSign className="w-4 h-4" />
          <span>Billing Rates (BDT)</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('holidays');
            clearAlerts();
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-all ${
            activeTab === 'holidays'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Working Days & Holidays</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('demo');
            clearAlerts();
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-all ${
            activeTab === 'demo'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Database className="w-4 h-4" />
          <span>Demo Data Controls</span>
        </button>
      </div>

      {/* Alerts */}
      {errorMsg && (
        <div className="p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* --- TAB 1: USERS --- */}
      {activeTab === 'users' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-800 text-sm">Team User Directory</h3>
              <p className="text-xs text-slate-500">
                Manage roles and active access. Rule: At least one active Admin must always remain.
              </p>
            </div>
            <button
              onClick={() => {
                clearAlerts();
                setIsAddUserOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Team Member</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Member Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Designation</th>
                  <th className="py-3 px-4">Account Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map(u => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-semibold text-slate-900 flex items-center gap-2">
                      <img
                        src={u.avatar || 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100'}
                        alt={u.name}
                        className="w-7 h-7 rounded-full object-cover"
                      />
                      <span>{u.name}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">{u.email}</td>
                    <td className="py-3 px-4">
                      {u.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() ? (
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                          System Admin
                        </span>
                      ) : u.role === 'boss' ? (
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          ★ Boss
                        </span>
                      ) : (
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                          Member
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-800 border border-slate-200">
                        {u.designation || 'Team Member'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {u.active ? (
                        <span className="text-emerald-700 font-medium">Active</span>
                      ) : (
                        <span className="text-rose-600 font-medium">(Inactive)</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {u.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() ? (
                          <span className="text-[11px] text-slate-400 font-medium italic">Owner (Locked)</span>
                        ) : (
                          <>
                            <select
                              value={u.role}
                              onChange={e => handleToggleRole(u, e.target.value as UserRole)}
                              className="px-2 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-lg text-slate-700 focus:ring-1 focus:ring-indigo-500"
                            >
                              <option value="member">Role: Member</option>
                              <option value="boss">Role: Boss</option>
                            </select>

                            <button
                              onClick={() => handleToggleActive(u)}
                              className={`px-2 py-1 text-[11px] font-semibold rounded-lg transition-colors ${
                                u.active
                                  ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              {u.active ? 'Inactivate' : 'Reactivate'}
                            </button>

                            {deleteConfirmId === u.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => handleDeleteUser(u)}
                                  className="px-2 py-1 text-[10px] font-bold bg-rose-600 text-white rounded-lg hover:bg-rose-700 shadow-2xs"
                                >
                                  Delete
                                </button>
                                <button
                                  onClick={() => setDeleteConfirmId(null)}
                                  className="px-1.5 py-1 text-[10px] text-slate-500 hover:text-slate-800"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setDeleteConfirmId(u.id)}
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                title={`Remove ${u.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* --- TAB 2: BUSINESS UNITS --- */}
      {activeTab === 'bus' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-800 text-sm">Business Units</h3>
              <p className="text-xs text-slate-500">
                Departmental divisions. Every project and task maps to a BU.
              </p>
            </div>
            <button
              onClick={() => {
                setEditingBu(null);
                setBuName('');
                setBuCode('');
                setBuColor('#2563eb');
                setIsBuModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Add BU</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Color Tag</th>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {businessUnits.map(bu => (
                  <tr key={bu.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <span
                        className="inline-block w-4 h-4 rounded-full"
                        style={{ backgroundColor: bu.color }}
                      />
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{bu.code}</td>
                    <td className="py-3 px-4 font-medium text-slate-800">{bu.name}</td>
                    <td className="py-3 px-4">
                      {bu.active ? (
                        <span className="text-emerald-700 font-medium">Active</span>
                      ) : (
                        <span className="text-slate-400">Inactive</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => {
                          setEditingBu(bu);
                          setBuName(bu.name);
                          setBuCode(bu.code);
                          setBuColor(bu.color);
                          setIsBuModalOpen(true);
                        }}
                        className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* --- TAB 3: PROJECTS --- */}
      {activeTab === 'projects' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-800 text-sm">Projects Configuration</h3>
              <p className="text-xs text-slate-500">
                Only active projects with status Not Started, In Progress or On Hold appear in task logging.
              </p>
            </div>
            <button
              onClick={() => {
                clearAlerts();
                setEditingProject(null);
                setIsProjectModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>New Project</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Code & Project</th>
                  <th className="py-3 px-4">BU</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">% Complete</th>
                  <th className="py-3 px-4">Target End</th>
                  <th className="py-3 px-4">Budget</th>
                  <th className="py-3 px-4">Resources</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {projects.map(p => {
                  const bu = businessUnits.find(b => b.id === p.buId);
                  const resCount = p.resources?.length || 0;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{p.name}</div>
                        <div className="text-[11px] font-mono text-slate-400">{p.code}</div>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-700">{bu?.code || p.buId}</td>
                      <td className="py-3 px-4 font-semibold text-indigo-700">{p.status}</td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-800">
                        {p.percentComplete}%
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">{p.targetEndDate}</td>
                      <td className="py-3 px-4 font-mono">{p.budgetHours ? `${p.budgetHours}h` : '—'}</td>
                      <td className="py-3 px-4">
                        {resCount > 0 ? (
                          <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                            {resCount} assigned
                          </span>
                        ) : (
                          <span className="text-slate-400">None</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => {
                            clearAlerts();
                            setEditingProject(p);
                            setIsProjectModalOpen(true);
                          }}
                          className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* --- TAB 4: RATES --- */}
      {activeTab === 'rates' && (
        <div className="space-y-6">
          {/* USD / BDT Conversion Settings Card */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-5 text-white shadow-md border border-indigo-900/40">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-amber-400/20 text-amber-400 flex items-center justify-center font-bold">
                    <Coins className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-white">USD / BDT Currency Conversion Settings</h4>
                    <span className="text-[10px] text-amber-300 font-semibold tracking-wide uppercase">Admin / CEO Rate Controller</span>
                  </div>
                </div>
                <p className="text-xs text-slate-300 mt-2 max-w-xl">
                  Set the operational conversion rate. Hourly billing rates and project financials can be calculated and viewed in ৳ BDT or $ USD at any time.
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-400">Current Conversion:</span>
                  <span className="text-xs font-mono font-bold bg-white/10 px-2.5 py-1 rounded-lg text-amber-300 border border-white/10">
                    1 USD = {exchangeRate} BDT
                  </span>
                  <span className="text-xs text-slate-400 font-mono">
                    (Standard ৳1,800/hr = ~${(1800 / exchangeRate).toFixed(2)} USD)
                  </span>
                </div>
              </div>

              <form onSubmit={handleSaveExchangeRate} className="bg-white/10 backdrop-blur-md p-2 rounded-xl border border-white/15 flex items-center gap-2 self-start lg:self-auto">
                <div className="flex items-center px-2 py-1 bg-white/10 rounded-lg">
                  <span className="text-xs font-bold text-amber-300 mr-2">1 USD =</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={editExchangeRate}
                    onChange={e => setEditExchangeRate(e.target.value)}
                    className="w-20 px-2 py-1 text-xs bg-white text-slate-900 font-mono font-bold rounded focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  <span className="text-xs font-bold text-slate-200 ml-2">BDT</span>
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-bold text-slate-900 bg-amber-400 hover:bg-amber-300 active:bg-amber-500 rounded-lg shadow-xs transition-colors shrink-0"
                >
                  Save Rate
                </button>
              </form>
            </div>
          </div>

          {/* Rates Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-800 text-sm">Hourly Billing Rates by Designation & Project</h3>
                <p className="text-xs text-slate-500">
                  Billing rates can be set per designation and modified based on project. Historical dates ensure immutable charge accuracy.
                </p>
              </div>
              <button
                onClick={() => {
                  setEditingRate(null);
                  setRateAmount('1800');
                  setRateEffectiveFrom(toDhakaDateString());
                  setRateScope('default');
                  setRateDesignation('all');
                  setIsRateModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Add Rate</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Scope</th>
                    <th className="py-3 px-4">Designation</th>
                    <th className="py-3 px-4">Effective From</th>
                    <th className="py-3 px-4">Rate (BDT / hr)</th>
                    <th className="py-3 px-4">USD Equivalent</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {rates.map(r => {
                    const proj = projects.find(p => p.id === r.scope);
                    const usdEquiv = (r.amountPerHour / exchangeRate).toFixed(2);
                    return (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-sans font-medium text-slate-800">
                          {r.scope === 'default' ? (
                            <span className="font-bold text-indigo-700">Team Standard Default</span>
                          ) : (
                            <span className="font-semibold text-slate-900">Project: {proj ? proj.code : r.scope}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-sans">
                          {r.designation ? (
                            <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                              {r.designation}
                            </span>
                          ) : (
                            <span className="inline-block px-2 py-0.5 rounded-md text-[11px] text-slate-500 bg-slate-100">
                              All Designations (General)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-600">{r.effectiveFrom}</td>
                        <td className="py-3 px-4 font-bold text-slate-900 text-sm">
                          {formatCurrencyBDT(r.amountPerHour)}/hr
                        </td>
                        <td className="py-3 px-4 font-bold text-emerald-700 text-sm">
                          ${usdEquiv}/hr
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => {
                              setEditingRate(r);
                              setRateAmount(String(r.amountPerHour));
                              setRateEffectiveFrom(r.effectiveFrom);
                              setRateScope(r.scope);
                              setRateDesignation(r.designation || 'all');
                              setIsRateModalOpen(true);
                            }}
                            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* --- TAB 5: WORKING DAYS & HOLIDAYS --- */}
      {activeTab === 'holidays' && (
        <div className="space-y-6">
          {/* Weekly Working Days & Office Schedule Configuration Card */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-5 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-slate-50 border-b border-slate-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 text-sm">Weekly Working Days & Office Schedule</h3>
                      <p className="text-xs text-slate-500">
                        Configure working days, half office days, and weekend/non-working days.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      resetWorkSchedule();
                      setScheduleStartDay(DEFAULT_WORK_SCHEDULE.startDayIndex);
                      setScheduleFullHours(DEFAULT_WORK_SCHEDULE.defaultFullDayHours);
                      setScheduleHalfHours(DEFAULT_WORK_SCHEDULE.defaultHalfDayHours);
                      setSuccessMsg('Work schedule reset to standard Bangladesh defaults (Sat–Wed Full, Thu Half, Fri Off).');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors shadow-2xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                    <span>Reset to BD Default</span>
                  </button>
                </div>
              </div>

              {/* Summary pills */}
              <div className="mt-3.5 flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200/60">
                <span className="text-[11px] font-medium text-slate-500">Active Schedule:</span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                  <Calendar className="w-3 h-3" />
                  Weekday Starts: {DAY_NAMES[workSchedule.startDayIndex ?? 6]}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                  <Power className="w-3 h-3" />
                  Weekend: {Object.entries(workSchedule.days).filter(([_, t]) => t === 'non_working').map(([d]) => DAY_NAMES[Number(d)]).join(', ') || 'None'}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                  <Coffee className="w-3 h-3" />
                  Half Office: {Object.entries(workSchedule.days).filter(([_, t]) => t === 'half_day').map(([d]) => `${DAY_NAMES[Number(d)]} (${workSchedule.defaultHalfDayHours || 4}h)`).join(', ') || 'None'}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <CheckCircle2 className="w-3 h-3" />
                  Full Working Days: {Object.entries(workSchedule.days).filter(([_, t]) => t === 'working').map(([d]) => DAY_SHORTS[Number(d)]).join(', ')} ({workSchedule.defaultFullDayHours || 8}h)
                </span>
              </div>
            </div>

            {/* 7 Days Matrix Table */}
            <div className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Daily Schedule Configuration (Week runs {DAY_NAMES[workSchedule.startDayIndex ?? 6]} to {DAY_NAMES[(workSchedule.startDayIndex + 6) % 7]})
                </h4>
                <span className="text-xs text-slate-400">Click any button below to instantly toggle day status</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-3">Order</th>
                      <th className="py-2.5 px-3">Day of Week</th>
                      <th className="py-2.5 px-3">Classification</th>
                      <th className="py-2.5 px-3 text-center">Expected Hours</th>
                      <th className="py-2.5 px-3 text-right">Change Day Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[0, 1, 2, 3, 4, 5, 6].map(i => {
                      const start = workSchedule.startDayIndex !== undefined ? workSchedule.startDayIndex : 6;
                      const dayIdx = (start + i) % 7;
                      const dayName = DAY_NAMES[dayIdx];
                      const currentType: DayScheduleType = workSchedule.days[dayIdx] || (dayIdx === 5 ? 'non_working' : dayIdx === 4 ? 'half_day' : 'working');
                      const expHours = currentType === 'non_working' ? 0 : currentType === 'half_day' ? (workSchedule.defaultHalfDayHours || 4) : (workSchedule.defaultFullDayHours || 8);

                      return (
                        <tr key={dayIdx} className="hover:bg-slate-50/70">
                          <td className="py-3 px-3 text-slate-400 font-mono text-xs">
                            Day {i + 1}
                          </td>
                          <td className="py-3 px-3 font-bold text-slate-900 text-xs">
                            {dayName}
                          </td>
                          <td className="py-3 px-3">
                            {currentType === 'working' ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                                Full Working Day
                              </span>
                            ) : currentType === 'half_day' ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                <Coffee className="w-3 h-3 text-amber-600" />
                                Half Office
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                                Weekend / Non-Working
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-bold text-slate-700">
                            {expHours > 0 ? `${expHours} hrs` : <span className="text-slate-400 font-normal">Off (0 hrs)</span>}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-xl border border-slate-200">
                              <button
                                type="button"
                                onClick={() => {
                                  updateDayScheduleType(dayIdx, 'working');
                                  setSuccessMsg(`${dayName} set as Full Working Day.`);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                                  currentType === 'working'
                                    ? 'bg-white text-emerald-700 font-bold shadow-2xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Full Day
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  updateDayScheduleType(dayIdx, 'half_day');
                                  setSuccessMsg(`${dayName} set as Half Office.`);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                                  currentType === 'half_day'
                                    ? 'bg-amber-400 text-amber-950 font-bold shadow-2xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Half Office
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  updateDayScheduleType(dayIdx, 'non_working');
                                  setSuccessMsg(`${dayName} set as Weekend / Non-Working.`);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                                  currentType === 'non_working'
                                    ? 'bg-rose-500 text-white font-bold shadow-2xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Weekend (Off)
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Schedule Settings & Presets */}
              <div className="mt-5 p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">
                      Week Starts On
                    </label>
                    <select
                      value={scheduleStartDay}
                      onChange={e => {
                        const val = Number(e.target.value);
                        setScheduleStartDay(val);
                        updateWorkSchedule({ startDayIndex: val });
                        setSuccessMsg(`Week start day changed to ${DAY_NAMES[val]}.`);
                      }}
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-medium text-slate-800"
                    >
                      <option value={6}>Saturday (Standard Bangladesh)</option>
                      <option value={0}>Sunday</option>
                      <option value={1}>Monday</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">
                      Full Day Hours
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="24"
                      value={scheduleFullHours}
                      onChange={e => setScheduleFullHours(Number(e.target.value))}
                      className="w-20 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono font-medium text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">
                      Half Office Hours
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="12"
                      value={scheduleHalfHours}
                      onChange={e => setScheduleHalfHours(Number(e.target.value))}
                      className="w-20 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono font-medium text-slate-800"
                    />
                  </div>

                  <div className="pt-4">
                    <button
                      type="button"
                      onClick={() => {
                        updateWorkSchedule({
                          startDayIndex: scheduleStartDay,
                          defaultFullDayHours: scheduleFullHours,
                          defaultHalfDayHours: scheduleHalfHours
                        });
                        setSuccessMsg('Hours and start day saved successfully.');
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs"
                    >
                      Save Hours
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase">Presets:</span>
                  <button
                    type="button"
                    onClick={() => {
                      updateWorkSchedule({
                        startDayIndex: 6,
                        defaultFullDayHours: 8,
                        defaultHalfDayHours: 4,
                        days: {
                          6: 'working',
                          0: 'working',
                          1: 'working',
                          2: 'working',
                          3: 'working',
                          4: 'half_day',
                          5: 'non_working'
                        }
                      });
                      setScheduleStartDay(6);
                      setScheduleFullHours(8);
                      setScheduleHalfHours(4);
                      setSuccessMsg('Applied Bangladesh Standard Preset (Sat–Wed Full, Thu Half, Fri Off).');
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-slate-700"
                  >
                    BD Default (Thu Half, Fri Off)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateWorkSchedule({
                        startDayIndex: 0,
                        defaultFullDayHours: 8,
                        defaultHalfDayHours: 4,
                        days: {
                          0: 'working',
                          1: 'working',
                          2: 'working',
                          3: 'working',
                          4: 'working',
                          5: 'non_working',
                          6: 'non_working'
                        }
                      });
                      setScheduleStartDay(0);
                      setScheduleFullHours(8);
                      setScheduleHalfHours(4);
                      setSuccessMsg('Applied 5-Day Work Week (Sun–Thu Full, Fri–Sat Off).');
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-slate-700"
                  >
                    5-Day Week (Fri–Sat Off)
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Official Holidays List */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-800 text-sm">Official Holidays List</h3>
                <p className="text-xs text-slate-500">
                  Holidays and weekend days are marked in timesheets and calendars, and excluded from missing day penalties.
                </p>
              </div>
              <button
                onClick={() => {
                  setHolidayName('');
                  setHolidayDate(toDhakaDateString());
                  setIsHolidayModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Add Holiday</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Holiday Name</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {holidays.map(h => (
                    <tr key={h.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-medium text-slate-800">{h.date}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{h.name}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => deleteHoliday(h.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* --- TAB 6: DEMO DATA CONTROLS --- */}
      {activeTab === 'demo' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-6 space-y-6">
          <div>
            <h3 className="text-base font-bold text-slate-800">
              Demo Data & Database State Controls
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Test and demonstrate all features with realistic multi-week data, or reset to a clean state.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-5 bg-indigo-50/50 border border-indigo-100 rounded-2xl flex flex-col justify-between">
              <div>
                <h4 className="font-bold text-indigo-950 text-sm">
                  Reload Standard Demo Dataset
                </h4>
                <p className="text-xs text-indigo-800/80 mt-1">
                  Populates 3 Business Units, 8 projects across all statuses, 4 weeks of logged tasks for 7 members + boss, missing days, and audit trails.
                </p>
              </div>
              <button
                onClick={() => {
                  resetDemoData();
                  setSuccessMsg('Demo data successfully reloaded!');
                }}
                className="mt-4 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Reload Demo Data</span>
              </button>
            </div>

            <div className="p-5 bg-rose-50/50 border border-rose-100 rounded-2xl flex flex-col justify-between">
              <div>
                <h4 className="font-bold text-rose-950 text-sm">
                  Delete All Demo Data
                </h4>
                <p className="text-xs text-rose-800/80 mt-1">
                  Prompt requirement: &ldquo;Add an admin button to delete all demo data.&rdquo; Clears tasks, projects and audit logs so you can enter your genuine company data.
                </p>
              </div>
              <button
                onClick={() => {
                  if (confirm('Are you sure you want to delete all demo tasks, projects, and audit records?')) {
                    clearAllDemoData();
                    setSuccessMsg('All demo data has been cleared.');
                  }
                }}
                className="mt-4 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Clear / Delete All Demo Data</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- ADD USER MODAL --- */}
      {isAddUserOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-bold text-slate-800 text-base">Add New Team Member</h3>
            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={e => setNewUserName(e.target.value)}
                  placeholder="e.g. Mahfuz Rahman"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={newUserEmail}
                  onChange={e => setNewUserEmail(e.target.value)}
                  placeholder="e.g. mahfuz@company.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Role Assignment
                </label>
                <select
                  value={newUserRole}
                  onChange={e => setNewUserRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="member">Member (Own Workspace & Tasks only)</option>
                  <option value="boss">Boss (Executive: Rate modification, Off-days, Users, Projects)</option>
                </select>
                <p className="text-[11px] text-slate-400 mt-1">
                  Note: The Admin role is reserved for {SUPER_ADMIN_EMAIL}.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Designation / Title
                </label>
                <select
                  value={newUserDesignation}
                  onChange={e => setNewUserDesignation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                >
                  {DESIGNATIONS.map(d => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1">
                  Governs standard hourly billing rate and resource assignment defaults.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Phone Number (Optional)
                </label>
                <input
                  type="text"
                  value={newUserPhone}
                  onChange={e => setNewUserPhone(e.target.value)}
                  placeholder="+880 1..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Default Password Banner */}
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 leading-relaxed">
                <strong>Default Password:</strong> This account will be created with default password <code className="font-mono font-bold text-indigo-700 bg-white px-1.5 py-0.5 rounded border border-amber-200">{DEFAULT_USER_PASSWORD}</code>. The user can sign in immediately and update their password in Profile.
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddUserOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- BU MODAL --- */}
      {isBuModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-bold text-slate-800 text-base">
              {editingBu ? 'Edit Business Unit' : 'New Business Unit'}
            </h3>
            <form onSubmit={handleSaveBU} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  BU Code
                </label>
                <input
                  type="text"
                  required
                  value={buCode}
                  onChange={e => setBuCode(e.target.value)}
                  placeholder="e.g. BU-DIGITAL"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  BU Name
                </label>
                <input
                  type="text"
                  required
                  value={buName}
                  onChange={e => setBuName(e.target.value)}
                  placeholder="e.g. Digital Transformation & Cloud"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Color Tag
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={buColor}
                    onChange={e => setBuColor(e.target.value)}
                    className="w-10 h-10 rounded-lg cursor-pointer border border-slate-300"
                  />
                  <span className="font-mono text-xs">{buColor}</span>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsBuModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- PROJECT MODAL --- */}
      <ProjectFormModal
        isOpen={isProjectModalOpen}
        onClose={() => setIsProjectModalOpen(false)}
        editingProject={editingProject}
        onSuccess={msg => setSuccessMsg(msg)}
      />

      {/* --- RATE MODAL --- */}
      {isRateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-bold text-slate-800 text-base">
              {editingRate ? 'Edit Billing Rate' : 'New Billing Rate'}
            </h3>
            <form onSubmit={handleSaveRate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Scope
                </label>
                <select
                  value={rateScope}
                  onChange={e => setRateScope(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                >
                  <option value="default">Team Standard Default</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>
                      Project: {p.code} - {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Designation / Role
                </label>
                <select
                  value={rateDesignation}
                  onChange={e => setRateDesignation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                >
                  <option value="all">All Designations (General Standard Rate)</option>
                  {DESIGNATIONS.map(d => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1">
                  Optionally bind this rate specifically to a designation (e.g. Senior Project Manager, Lead Engineer).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Rate Amount (BDT per Hour)
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={rateAmount}
                  onChange={e => setRateAmount(e.target.value)}
                  placeholder="e.g. 1800"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-mono"
                />
                <div className="text-[11px] font-mono text-emerald-700 font-semibold mt-1">
                  USD Equivalent: ~${(parseFloat(rateAmount || '0') / exchangeRate).toFixed(2)}/hr (at 1 USD = {exchangeRate} BDT)
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Effective From (YYYY-MM-DD)
                </label>
                <input
                  type="date"
                  required
                  value={rateEffectiveFrom}
                  onChange={e => setRateEffectiveFrom(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsRateModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl"
                >
                  Save Rate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- HOLIDAY MODAL --- */}
      {isHolidayModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-bold text-slate-800 text-base">Add Company Holiday</h3>
            <form onSubmit={handleSaveHoliday} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Holiday Name
                </label>
                <input
                  type="text"
                  required
                  value={holidayName}
                  onChange={e => setHolidayName(e.target.value)}
                  placeholder="e.g. Eid-ul-Fitr"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={holidayDate}
                  onChange={e => setHolidayDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsHolidayModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl"
                >
                  Add Holiday
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
