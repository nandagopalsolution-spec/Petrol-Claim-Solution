import React, { useRef, useState } from 'react';
import {
  Users,
  Sliders,
  Lock,
  Unlock,
  History,
  Download,
  Upload,
  Plus,
  KeyRound,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { EmployeeClass, UserRole, WorkspaceBackup } from '../types';
import { formatDateDDMMYYYY, formatINR, formatKm, formatMonthLabel } from '../utils/calculations';
import { triggerBlobDownload } from '../utils/excelExport';

type AdminTab = 'users' | 'rates' | 'locks' | 'audit' | 'backup';

export const AdminPage: React.FC = () => {
  const {
    users,
    claimMonths,
    settings,
    auditLogs,
    adminUpsertUser,
    adminToggleUserActive,
    adminResetUserPassword,
    adminSetMonthStatus,
    updateGlobalSettings,
    exportBackupData,
    importBackupData,
    addToast,
  } = useApp();

  const [tab, setTab] = useState<AdminTab>('users');
  const backupInputRef = useRef<HTMLInputElement>(null);

  // User Form State
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uEfNo, setUEfNo] = useState('');
  const [uDept, setUDept] = useState('Service');
  const [uDesig, setUDesig] = useState('Service Engineer');
  const [uClass, setUClass] = useState<EmployeeClass>('Exe');
  const [uRole, setURole] = useState<UserRole>('Employee');
  const [uCanEditRate, setUCanEditRate] = useState(false);
  const [uPassword, setUPassword] = useState('');

  // Settings State
  const [carRate, setCarRate] = useState(String(settings.defaultCarRate));
  const [bikeRate, setBikeRate] = useState(String(settings.defaultBikeRate));
  const [dailyLimit, setDailyLimit] = useState(String(settings.dailyKmLimit));
  const [sessionMin, setSessionMin] = useState(String(settings.sessionTimeoutMinutes));
  const [overlapDays, setOverlapDays] = useState(String(settings.allowBillingCycleOverlapDays));
  const [companyName, setCompanyName] = useState(settings.companyName);

  // Audit Filter
  const [auditSearch, setAuditSearch] = useState('');

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminUpsertUser(
      {
        uid: editingUid || undefined,
        name: uName,
        email: uEmail,
        efNo: uEfNo,
        department: uDept,
        designation: uDesig,
        employeeClass: uClass,
        role: uRole,
        canEditRate: uCanEditRate,
      },
      uPassword || undefined
    );
    if (!res.ok) {
      addToast({ title: 'Could not save user', description: res.error, type: 'error' });
    } else {
      addToast({
        title: editingUid ? 'Employee updated' : 'Employee created',
        description: `${uName} (${uRole})`,
        type: 'success',
      });
      setEditingUid(null);
      setUName('');
      setUEmail('');
      setUEfNo('');
      setUPassword('');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateGlobalSettings({
      defaultCarRate: Math.max(0, Number(carRate) || 4),
      defaultBikeRate: Math.max(0, Number(bikeRate) || 2.5),
      dailyKmLimit: Math.max(10, Number(dailyLimit) || 120),
      sessionTimeoutMinutes: Math.max(5, Number(sessionMin) || 30),
      allowBillingCycleOverlapDays: Math.max(0, Number(overlapDays) || 5),
      companyName: companyName.trim() || 'FUJITEC INDIA PVT. LTD.',
    });
  };

  const handleDownloadBackup = () => {
    const data = exportBackupData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerBlobDownload(blob, `Fujitec_Petrol_Claim_Backup_${stamp}.json`);
    addToast({ title: 'JSON backup downloaded', type: 'success' });
  };

  const handleUploadBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as WorkspaceBackup;
      const res = await importBackupData(parsed);
      if (!res.ok) {
        addToast({ title: 'Restore failed', description: res.error, type: 'error' });
      }
    } catch {
      addToast({ title: 'Invalid JSON file', type: 'error' });
    } finally {
      if (backupInputRef.current) backupInputRef.current.value = '';
    }
  };

  const filteredLogs = auditLogs.filter((l) => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      l.actorName.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#E4002B] mb-1">
            ADMINISTRATION
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            Admin control panel
          </h1>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
          {(
            [
              ['users', 'Users & Employees', Users],
              ['rates', 'Global Rates', Sliders],
              ['locks', 'Month Locks', Lock],
              ['audit', 'Audit Log', History],
              ['backup', 'Backup & Restore', Download],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                tab === key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: USERS & EMPLOYEE MASTER */}
      {tab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveUser}
            className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {editingUid ? 'Edit employee' : 'Create employee'}
            </h2>

            <div>
              <label className="block text-xs font-medium mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={uName}
                onChange={(e) => setUName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Email *</label>
              <input
                type="email"
                required
                value={uEmail}
                onChange={(e) => setUEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">E.F. No *</label>
                <input
                  type="text"
                  required
                  value={uEfNo}
                  onChange={(e) => setUEfNo(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Class</label>
                <select
                  value={uClass}
                  onChange={(e) => setUClass(e.target.value as EmployeeClass)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                >
                  <option value="Exe">Exe</option>
                  <option value="Gen">Gen</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Department</label>
                <input
                  type="text"
                  value={uDept}
                  onChange={(e) => setUDept(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Role</label>
                <select
                  value={uRole}
                  onChange={(e) => setURole(e.target.value as UserRole)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                >
                  <option value="Employee">Employee</option>
                  <option value="Checker">Checker</option>
                  <option value="Approver">Approver</option>
                  <option value="Admin">Admin</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                {editingUid ? 'New Password (leave blank to keep)' : 'Initial Password'}
              </label>
              <input
                type="password"
                value={uPassword}
                onChange={(e) => setUPassword(e.target.value)}
                placeholder="Default: Fujitec@2026"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={uCanEditRate}
                onChange={(e) => setUCanEditRate(e.target.checked)}
                className="rounded border-slate-300"
              />
              Allow user to override per-km rate on claims
            </label>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#E4002B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C20024]"
              >
                <Plus className="w-4 h-4" />
                {editingUid ? 'Update Employee' : 'Add Employee'}
              </button>
              {editingUid && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingUid(null);
                    setUName('');
                    setUEmail('');
                    setUEfNo('');
                    setUPassword('');
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 font-bold text-sm">
              Employee master ({users.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase">
                    <th className="px-4 py-3">Name &amp; Email</th>
                    <th className="px-3 py-3">E.F. / Dept</th>
                    <th className="px-3 py-3">Class</th>
                    <th className="px-3 py-3">Role</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u) => (
                    <tr key={u.uid}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{u.name}</div>
                        <div className="text-slate-500">{u.email}</div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-mono">{u.efNo}</div>
                        <div className="text-slate-500">{u.department}</div>
                      </td>
                      <td className="px-3 py-3 font-medium">{u.employeeClass}</td>
                      <td className="px-3 py-3 font-semibold">{u.role}</td>
                      <td className="px-3 py-3">
                        <span className={u.isActive ? 'text-emerald-600 font-medium' : 'text-slate-400'}>
                          {u.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingUid(u.uid);
                            setUName(u.name);
                            setUEmail(u.email);
                            setUEfNo(u.efNo);
                            setUDept(u.department);
                            setUDesig(u.designation);
                            setUClass(u.employeeClass);
                            setURole(u.role);
                            setUCanEditRate(u.canEditRate);
                            setUPassword('');
                          }}
                          className="font-medium text-slate-600 dark:text-slate-300 hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => adminResetUserPassword(u.uid, 'Fujitec@2026')}
                          title="Reset password to Fujitec@2026"
                          className="inline-flex items-center gap-0.5 font-medium text-sky-700 dark:text-sky-400 hover:underline"
                        >
                          <KeyRound className="w-3 h-3" /> Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => adminToggleUserActive(u.uid)}
                          className="font-medium text-[#E4002B] hover:underline"
                        >
                          {u.isActive ? 'Disable' : 'Enable'}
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

      {/* TAB 2: GLOBAL RATES & POLICY */}
      {tab === 'rates' && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Global mileage rates &amp; claim policy
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Company Legal Name</label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Daily Km Warning Limit</label>
              <input
                type="number"
                value={dailyLimit}
                onChange={(e) => setDailyLimit(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Default Car Rate (₹/km)</label>
              <input
                type="number"
                step="0.25"
                value={carRate}
                onChange={(e) => setCarRate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Default Motor Cycle Rate (₹/km)</label>
              <input
                type="number"
                step="0.25"
                value={bikeRate}
                onChange={(e) => setBikeRate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Session Timeout (minutes)</label>
              <input
                type="number"
                min="5"
                value={sessionMin}
                onChange={(e) => setSessionMin(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Billing Cycle Overlap (days)</label>
              <input
                type="number"
                min="0"
                max="15"
                value={overlapDays}
                onChange={(e) => setOverlapDays(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            className="rounded-lg bg-[#E4002B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#C20024]"
          >
            Save Policy Settings
          </button>
        </form>
      )}

      {/* TAB 3: MONTH LOCK / UNLOCK */}
      {tab === 'locks' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 font-bold text-sm">
            Monthly claim lock control ({claimMonths.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase">
                  <th className="px-4 py-3">Claimant</th>
                  <th className="px-3 py-3">Month</th>
                  <th className="px-3 py-3 text-right">Km</th>
                  <th className="px-3 py-3 text-right">Amount</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Admin Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {claimMonths.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      {m.claimantName} <span className="font-mono text-slate-400">({m.claimantEfNo})</span>
                    </td>
                    <td className="px-3 py-3">{formatMonthLabel(m.monthKey)}</td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">{formatKm(m.totalKm)}</td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold">
                      {formatINR(m.totalAmount)}
                    </td>
                    <td className="px-3 py-3 font-semibold">{m.status}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      {m.status !== 'Draft' ? (
                        <button
                          type="button"
                          onClick={() => adminSetMonthStatus(m.id, 'Draft', 'Unlocked by Admin')}
                          className="inline-flex items-center gap-1 font-medium text-[#E4002B] hover:underline"
                        >
                          <Unlock className="w-3.5 h-3.5" /> Unlock to Draft
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => adminSetMonthStatus(m.id, 'Submitted', 'Locked by Admin')}
                          className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300 hover:underline"
                        >
                          <Lock className="w-3.5 h-3.5" /> Lock / Submit
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: AUDIT LOG */}
      {tab === 'audit' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-sm font-bold">Audit trail ({filteredLogs.length})</span>
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Search actor, action, details..."
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs sm:w-64"
            />
          </div>
          <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-3 py-2.5">Actor</th>
                  <th className="px-3 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                      {formatDateDDMMYYYY(log.createdAt.slice(0, 10))} {log.createdAt.slice(11, 19)}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap font-medium">
                      {log.actorName}{' '}
                      <span className="text-slate-400">({log.actorRole})</span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: BACKUP & RESTORE */}
      {tab === 'backup' && (
        <div className="max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Workspace JSON Backup &amp; Restore
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Export all claim months, journey entries, vehicles, locations, route distances, users,
              and audit logs to a portable JSON file for offline archival or device transfer.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0D1B2A] dark:bg-slate-100 px-4 py-2.5 text-xs font-semibold text-white dark:text-slate-900 hover:bg-[#16283D]"
            >
              <Download className="w-4 h-4" />
              Download Full JSON Backup
            </button>

            <input
              ref={backupInputRef}
              type="file"
              accept=".json"
              onChange={handleUploadBackup}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Upload className="w-4 h-4" />
              Restore from JSON File
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
