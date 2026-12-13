import React, { useState } from 'react';
import { Save, KeyRound, Upload, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { EmployeeClass } from '../types';

export const ProfilePage: React.FC = () => {
  const { currentUser, updateProfile, changePassword, addToast } = useApp();

  const [name, setName] = useState(currentUser?.name || '');
  const [efNo, setEfNo] = useState(currentUser?.efNo || '');
  const [department, setDepartment] = useState(currentUser?.department || '');
  const [designation, setDesignation] = useState(currentUser?.designation || '');
  const [employeeClass, setEmployeeClass] = useState<EmployeeClass>(
    currentUser?.employeeClass || 'Exe'
  );
  const [reportingManager, setReportingManager] = useState(currentUser?.reportingManager || '');
  const [residence, setResidence] = useState(currentUser?.residence || '');
  const [office, setOffice] = useState(currentUser?.office || '');
  const [signatureDataUrl, setSignatureDataUrl] = useState(currentUser?.signatureDataUrl || '');

  // Password Change State
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdError, setPwdError] = useState('');

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile({
      name,
      efNo,
      department,
      designation,
      employeeClass,
      reportingManager,
      residence,
      office,
      signatureDataUrl,
    });
  };

  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 120 * 1024) {
      addToast({
        title: 'Signature file too large',
        description: 'Please upload a PNG or JPEG image under 120 KB.',
        type: 'error',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSignatureDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError('');
    if (newPwd !== confirmPwd) {
      setPwdError('New password and confirmation do not match.');
      return;
    }
    const res = await changePassword(currentPwd, newPwd);
    if (!res.ok) {
      setPwdError(res.error || 'Could not update password.');
    } else {
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#E4002B] mb-1">
          ACCOUNT SETTINGS
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
          Profile &amp; Security
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Employee Profile Card */}
        <form
          onSubmit={handleProfileSave}
          className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Claimant profile
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Printed directly in the header of your official monthly Excel and PDF claims.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">E.F. No.</label>
              <input
                type="text"
                required
                value={efNo}
                onChange={(e) => setEfNo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Designation</label>
              <input
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Claim Class</label>
              <select
                value={employeeClass}
                onChange={(e) => setEmployeeClass(e.target.value as EmployeeClass)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              >
                <option value="Exe">Exe (Executive)</option>
                <option value="Gen">Gen (General)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Reporting Manager</label>
              <input
                type="text"
                value={reportingManager}
                onChange={(e) => setReportingManager(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Default Residence Location</label>
              <input
                type="text"
                value={residence}
                onChange={(e) => setResidence(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Default Office Location</label>
              <input
                type="text"
                value={office}
                onChange={(e) => setOffice(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Optional E-Signature Upload */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <label className="block text-xs font-medium mb-2">
              Claimant E-Signature (optional — printed above signature line on Excel &amp; PDF)
            </label>
            <div className="flex flex-wrap items-center gap-4">
              {signatureDataUrl ? (
                <div className="flex items-center gap-3 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white">
                  <img
                    src={signatureDataUrl}
                    alt="Uploaded E-Signature"
                    className="h-12 max-w-[180px] object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setSignatureDataUrl('')}
                    className="p-1.5 text-slate-400 hover:text-[#E4002B]"
                    title="Remove signature"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  Upload PNG / JPEG Signature
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={handleSignatureUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-[#E4002B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#C20024] cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Save Profile
          </button>
        </form>

        {/* Change Password Card */}
        <form
          onSubmit={handlePasswordSubmit}
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#E4002B]" />
              Change password
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Minimum 8 characters. Stored using salted SHA-256 hashing.
            </p>
          </div>

          {pwdError && (
            <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
              {pwdError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPwd}
              onChange={(e) => setCurrentPwd(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Confirm New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-[#0D1B2A] dark:bg-slate-100 px-4 py-2.5 text-sm font-semibold text-white dark:text-slate-900 hover:bg-[#16283D] dark:hover:bg-white cursor-pointer"
          >
            Update Password
          </button>
        </form>
      </div>
    </div>
  );
};
