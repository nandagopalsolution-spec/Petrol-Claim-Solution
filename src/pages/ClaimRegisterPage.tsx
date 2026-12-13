import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  FileSpreadsheet,
  FileDown,
  Upload,
  Eye,
  Search,
  Pencil,
  Copy,
  Trash2,
  Send,
  Database,
  ArrowUpDown,
  Lock,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  CalendarRange,
  CheckCircle2,
  RotateCcw,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ClaimStatus } from '../types';
import {
  calculateMonthlySummary,
  formatDateDDMMYYYY,
  formatINR,
  formatKm,
  formatMonthLabel,
  sortEntriesChronologically,
} from '../utils/calculations';
import { exportPetrolClaimExcel, importPetrolClaimExcel } from '../utils/excelExport';
import { exportPetrolClaimPDF } from '../utils/pdfExport';
import { ClaimSheetPreview } from '../components/ClaimSheetPreview';

type SortField = 'date' | 'fromLocation' | 'netKm' | 'parking' | 'totalAmount';

const STATUS_STYLE: Record<ClaimStatus, string> = {
  Draft: 'text-slate-600 dark:text-slate-300',
  Submitted: 'text-amber-700 dark:text-amber-400',
  Checked: 'text-sky-700 dark:text-sky-400',
  Approved: 'text-emerald-700 dark:text-emerald-400',
  Issued: 'text-emerald-800 dark:text-emerald-300 font-semibold',
  Rejected: 'text-[#E4002B] font-semibold',
};

const PAGE_SIZE = 15;

export const ClaimRegisterPage: React.FC = () => {
  const {
    currentUser,
    selectedMonthKey,
    setSelectedMonthKey,
    vehicles,
    locations,
    claimMonths,
    entries,
    settings,
    userNotifications,
    markNotificationRead,
    getOrCreateClaimMonth,
    getEntriesForMonth,
    deleteClaimEntry,
    duplicateClaimEntry,
    loadFullOctoberDemo,
    importExcelEntries,
    submitClaimMonth,
    addToast,
  } = useApp();

  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState('all');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [showPreview, setShowPreview] = useState(false);
  const [showCustomReportModal, setShowCustomReportModal] = useState(false);
  const [customFromDate, setCustomFromDate] = useState('');
  const [customToDate, setCustomToDate] = useState('');
  const [showCustomPreview, setShowCustomPreview] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitRemarks, setSubmitRemarks] = useState('');
  const [importing, setImporting] = useState(false);

  const activeClaimMonth = useMemo(
    () => getOrCreateClaimMonth(selectedMonthKey),
    [getOrCreateClaimMonth, selectedMonthKey]
  );

  const monthEntries = useMemo(
    () => getEntriesForMonth(selectedMonthKey),
    [getEntriesForMonth, selectedMonthKey]
  );

  const summary = useMemo(
    () => calculateMonthlySummary(monthEntries, settings.defaultCarRate),
    [monthEntries, settings.defaultCarRate]
  );

  const isLocked =
    activeClaimMonth.status !== 'Draft' && activeClaimMonth.status !== 'Rejected';

  // Unread decision alerts for this selected claim month
  const unreadMonthAlerts = useMemo(() => {
    return userNotifications.filter(
      (n) =>
        !n.read &&
        n.monthKey === selectedMonthKey &&
        (n.category === 'returned' ||
          n.category === 'rejected' ||
          n.category === 'approved' ||
          n.category === 'issued' ||
          n.category === 'checked')
    );
  }, [userNotifications, selectedMonthKey]);

  const openCustomDateModal = () => {
    if (monthEntries.length > 0) {
      setCustomFromDate(monthEntries[0].date);
      setCustomToDate(monthEntries[monthEntries.length - 1].date);
    } else {
      const [y, m] = selectedMonthKey.split('-').map(Number);
      const lastDay = y && m ? new Date(y, m, 0).getDate() : 30;
      setCustomFromDate(`${selectedMonthKey}-01`);
      setCustomToDate(`${selectedMonthKey}-${String(lastDay).padStart(2, '0')}`);
    }
    setShowCustomReportModal(true);
  };

  const customDateEntries = useMemo(() => {
    if (!customFromDate || !customToDate || customFromDate > customToDate) return [];
    const uid = currentUser?.uid;
    return sortEntriesChronologically(
      entries.filter(
        (e) =>
          (!uid || e.ownerId === uid) &&
          e.date >= customFromDate &&
          e.date <= customToDate
      )
    );
  }, [entries, currentUser, customFromDate, customToDate]);

  const customDateSummary = useMemo(
    () => calculateMonthlySummary(customDateEntries, settings.defaultCarRate),
    [customDateEntries, settings.defaultCarRate]
  );

  const customPeriodLabel =
    customFromDate && customToDate
      ? `${formatDateDDMMYYYY(customFromDate)} to ${formatDateDDMMYYYY(customToDate)}`
      : formatMonthLabel(selectedMonthKey);

  const customFileSuffix =
    customFromDate && customToDate
      ? `${formatDateDDMMYYYY(customFromDate)}_to_${formatDateDDMMYYYY(customToDate)}`
      : formatMonthLabel(selectedMonthKey).replace(/\s+/g, '_');

  // Count claims awaiting review (for current user or across company if reviewer)
  const awaitingReviewStats = useMemo(() => {
    const relevant =
      currentUser?.role === 'Employee'
        ? claimMonths.filter(
            (m) =>
              m.ownerId === currentUser.uid &&
              ['Submitted', 'Checked', 'Approved'].includes(m.status)
          )
        : claimMonths.filter((m) => ['Submitted', 'Checked', 'Approved'].includes(m.status));
    return {
      count: relevant.length,
      amount: relevant.reduce((sum, m) => sum + (m.totalAmount || 0), 0),
    };
  }, [claimMonths, currentUser]);

  // Filtered & sorted rows
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = monthEntries.filter((e) => {
      if (vehicleFilter !== 'all' && e.vehicleReg !== vehicleFilter) return false;
      if (!q) return true;
      return (
        e.fromLocation.toLowerCase().includes(q) ||
        e.toLocation.toLowerCase().includes(q) ||
        (e.returnFrom || '').toLowerCase().includes(q) ||
        (e.returnTo || '').toLowerCase().includes(q) ||
        e.vehicleReg.toLowerCase().includes(q) ||
        formatDateDDMMYYYY(e.date).includes(q) ||
        (e.remarks || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'date') {
        cmp = a.date.localeCompare(b.date) || a.entryTime.localeCompare(b.entryTime);
      } else if (sortField === 'fromLocation') {
        cmp = a.fromLocation.localeCompare(b.fromLocation);
      } else {
        cmp = (Number(a[sortField]) || 0) - (Number(b[sortField]) || 0);
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [monthEntries, searchQuery, vehicleFilter, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedEntries = filteredEntries.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const uniqueVehiclesInMonth = useMemo(
    () => Array.from(new Set(monthEntries.map((e) => e.vehicleReg))),
    [monthEntries]
  );

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const handleExportExcel = async () => {
    try {
      await exportPetrolClaimExcel({
        claimMonth: activeClaimMonth,
        entries: monthEntries,
        locations,
        settings,
        user: currentUser,
      });
      addToast({
        title: 'Excel exported',
        description: `Petrol_Claim_${formatMonthLabel(selectedMonthKey).replace(/\s+/g, '_')}.xlsx`,
        type: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Excel export failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        type: 'error',
      });
    }
  };

  const handleExportPDF = async () => {
    try {
      await exportPetrolClaimPDF({
        claimMonth: activeClaimMonth,
        entries: monthEntries,
        settings,
        user: currentUser,
      });
      addToast({
        title: 'PDF exported',
        description: `Petrol_Claim_${formatMonthLabel(selectedMonthKey).replace(/\s+/g, '_')}.pdf`,
        type: 'success',
      });
    } catch (err) {
      addToast({
        title: 'PDF export failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        type: 'error',
      });
    }
  };

  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (isLocked) {
      addToast({
        title: 'Month is locked',
        description: 'Unlock or select a Draft month before importing Excel entries.',
        type: 'error',
      });
      return;
    }

    setImporting(true);
    try {
      const { rows, skippedRows } = await importPetrolClaimExcel(file);
      if (rows.length === 0) {
        addToast({
          title: 'No journey rows detected',
          description: 'Ensure the file matches the Fujitec Petrol Claim Excel format.',
          type: 'warning',
        });
      } else {
        const defaultVehicle =
          vehicles.find((v) => v.ownerId === currentUser?.uid && v.isActive) ||
          vehicles.find((v) => v.isActive);
        if (!defaultVehicle) {
          addToast({ title: 'Add an active vehicle first', type: 'error' });
        } else {
          const imported = await importExcelEntries(rows, selectedMonthKey, defaultVehicle.id);
          addToast({
            title: `Imported ${imported} entries`,
            description:
              skippedRows > 0
                ? `${skippedRows} non-data rows were skipped automatically.`
                : `Added to ${formatMonthLabel(selectedMonthKey)}.`,
            type: 'success',
          });
        }
      }
    } catch (err) {
      addToast({
        title: 'Excel import error',
        description: err instanceof Error ? err.message : 'Could not read Excel file.',
        type: 'error',
      });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#E4002B] mb-1">
            MY TRANSPORT CLAIMS
          </p>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
              Claim register
            </h1>
            <span className="text-xs text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className={`text-sm font-medium ${STATUS_STYLE[activeClaimMonth.status]}`}>
              Status: {activeClaimMonth.status}
              {isLocked ? ' (Read-only)' : ''}
            </span>
          </div>
        </div>

        {/* Primary Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            aria-label="Claim month"
            value={selectedMonthKey}
            onChange={(e) => {
              if (e.target.value) {
                setSelectedMonthKey(e.target.value);
                setPage(1);
              }
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
          />

          <button
            type="button"
            onClick={() => navigate('/claims/new')}
            disabled={isLocked}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E4002B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C20024] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New claim
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Excel
          </button>

          <button
            type="button"
            onClick={handleExportPDF}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-4 h-4 text-[#E4002B]" />
            PDF
          </button>

          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            Preview
          </button>

          <button
            type="button"
            onClick={openCustomDateModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CalendarRange className="w-4 h-4 text-[#E4002B]" />
            Custom Date Report
          </button>
        </div>
      </div>

      {/* Contextual Unread Notification Alert for Selected Month */}
      {unreadMonthAlerts.length > 0 && (
        <div
          className={`rounded-xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
            unreadMonthAlerts[0].category === 'rejected'
              ? 'border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30'
              : unreadMonthAlerts[0].category === 'returned'
              ? 'border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/30'
              : 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50 dark:bg-emerald-950/30'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            {unreadMonthAlerts[0].category === 'returned' ? (
              <RotateCcw className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            ) : unreadMonthAlerts[0].category === 'rejected' ? (
              <AlertCircle className="w-5 h-5 text-[#E4002B] shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            )}
            <div className="text-sm min-w-0">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                {unreadMonthAlerts[0].title}
                {unreadMonthAlerts[0].actorName ? ` · By ${unreadMonthAlerts[0].actorName}` : ''}
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">
                {unreadMonthAlerts[0].message}
              </p>
              {unreadMonthAlerts[0].remarks && (
                <p className="text-xs font-medium text-slate-800 dark:text-slate-200 mt-1">
                  Remarks: &ldquo;{unreadMonthAlerts[0].remarks}&rdquo;
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void markNotificationRead(unreadMonthAlerts[0].id)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              Mark as read
            </button>
            <button
              type="button"
              onClick={() => navigate('/notifications')}
              className="rounded-lg bg-[#0D1B2A] dark:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-900 hover:bg-[#16283D] dark:hover:bg-white whitespace-nowrap cursor-pointer"
            >
              Notification Center
            </button>
          </div>
        </div>
      )}

      {/* Returned/Rejected Remarks Banner (fallback when notification was already read) */}
      {unreadMonthAlerts.length === 0 &&
        activeClaimMonth.status === 'Rejected' &&
        activeClaimMonth.remarks && (
          <div className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 px-4 py-3 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#E4002B] shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-red-900 dark:text-red-200">
                Claim returned for revision
              </p>
              <p className="text-red-700 dark:text-red-300 mt-0.5">{activeClaimMonth.remarks}</p>
            </div>
          </div>
        )}

      {/* Three KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total claim ({formatMonthLabel(selectedMonthKey)})
          </p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatINR(summary.grandTotal)}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Mileage {formatINR(summary.mileageAmount)} · Parking {formatINR(summary.parkingTotal)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total kilometres
          </p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatKm(summary.totalKm)}{' '}
            <span className="text-base font-sans font-medium text-slate-500">km</span>
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Rate {formatINR(summary.effectiveRate)}/km · {summary.entryCount}{' '}
            {summary.entryCount === 1 ? 'journey' : 'journeys'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Awaiting review
          </p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {awaitingReviewStats.count}{' '}
            <span className="text-base font-sans font-medium text-slate-500">
              {awaitingReviewStats.count === 1 ? 'month' : 'months'}
            </span>
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Pending value {formatINR(awaitingReviewStats.amount)}
          </p>
        </div>
      </div>

      {/* Summary of Claim Breakdown + Workflow Action Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-6 gap-y-2 text-xs">
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">1. Bus</span>
            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {formatINR(summary.busTotal)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">2. Train</span>
            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {formatINR(summary.trainTotal)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">3. Taxi / Auto</span>
            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {formatINR(summary.taxiAutoTotal)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">4. Parking</span>
            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {formatINR(summary.parkingTotal)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">Others</span>
            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {formatINR(summary.othersTotal)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">Mileage</span>
            <span className="font-mono font-semibold tabular-nums text-[#E4002B]">
              {formatINR(summary.mileageAmount)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx"
            onChange={handleExcelImport}
            className="hidden"
          />
          <button
            type="button"
            disabled={isLocked || importing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            {importing ? 'Importing...' : 'Import Excel'}
          </button>

          <button
            type="button"
            onClick={loadFullOctoberDemo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-[#E4002B]" />
            Load full October 2026 demo
          </button>

          {!isLocked ? (
            <button
              type="button"
              disabled={monthEntries.length === 0}
              onClick={() => setConfirmSubmit(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D1B2A] dark:bg-slate-100 px-3.5 py-1.5 text-xs font-semibold text-white dark:text-slate-900 hover:bg-[#16283D] dark:hover:bg-white disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Submit Month
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 px-2">
              <Lock className="w-3.5 h-3.5" />
              Locked ({activeClaimMonth.status})
            </span>
          )}
        </div>
      </div>

      {/* Entries Table Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {/* Table Toolbar */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Entries</h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {filteredEntries.length} {filteredEntries.length === 1 ? 'record' : 'records'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search route, date, remarks..."
                className="w-full sm:w-64 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
              />
            </div>

            {uniqueVehiclesInMonth.length > 1 && (
              <select
                value={vehicleFilter}
                onChange={(e) => {
                  setVehicleFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by vehicle"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm text-slate-700 dark:text-slate-200 focus:border-[#E4002B] focus:outline-none"
              >
                <option value="all">All vehicles</option>
                {uniqueVehiclesInMonth.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Entries Table */}
        {filteredEntries.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No transport entries for {formatMonthLabel(selectedMonthKey)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Log your first field journey, import an existing Fujitec Excel sheet, or load the full
              October 2026 acceptance test demo (1,076 km · ₹5,264.00).
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {!isLocked && (
                <button
                  type="button"
                  onClick={() => navigate('/claims/new')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#E4002B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C20024]"
                >
                  <Plus className="w-4 h-4" />
                  Log First Journey
                </button>
              )}
              <button
                type="button"
                onClick={loadFullOctoberDemo}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Database className="w-3.5 h-3.5 text-[#E4002B]" />
                Load Full October 2026 Demo
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  <th className="px-4 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('date')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                    >
                      Date <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => handleSort('fromLocation')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                    >
                      From <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3">To</th>
                  <th className="px-3 py-3 hidden xl:table-cell">Return From</th>
                  <th className="px-3 py-3 hidden xl:table-cell">Return To</th>
                  <th className="px-3 py-3 whitespace-nowrap">Vehicle</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('netKm')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                    >
                      Km <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('parking')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                    >
                      Parking <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">Others</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('totalAmount')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                    >
                      Amount <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3 whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {pagedEntries.map((entry) => {
                  const combinedOthers =
                    (entry.others || 0) +
                    (entry.bus || 0) +
                    (entry.train || 0) +
                    (entry.taxiAuto || 0);
                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-4 py-2.5 font-mono text-xs tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {formatDateDDMMYYYY(entry.date)}
                      </td>
                      <td className="px-3 py-2.5 text-slate-900 dark:text-slate-100 font-medium max-w-[170px] truncate" title={entry.fromLocation}>
                        {entry.fromLocation}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300 max-w-[170px] truncate" title={entry.toLocation}>
                        {entry.toLocation}
                      </td>
                      <td className="px-3 py-2.5 hidden xl:table-cell text-slate-500 dark:text-slate-400 max-w-[150px] truncate" title={entry.returnFrom || ''}>
                        {entry.returnFrom || '—'}
                      </td>
                      <td className="px-3 py-2.5 hidden xl:table-cell text-slate-500 dark:text-slate-400 max-w-[150px] truncate" title={entry.returnTo || ''}>
                        {entry.returnTo || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {entry.vehicleReg}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatKm(entry.netKm)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatINR(entry.parking)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatINR(combinedOthers)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatINR(entry.totalAmount)}
                      </td>
                      <td className={`px-3 py-2.5 text-xs whitespace-nowrap ${STATUS_STYLE[activeClaimMonth.status]}`}>
                        {activeClaimMonth.status}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => navigate(`/claims/${entry.id}/edit`)}
                            title="Edit entry"
                            aria-label="Edit entry"
                            className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => duplicateClaimEntry(entry.id)}
                            title="Duplicate entry"
                            aria-label="Duplicate entry"
                            className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => setConfirmDeleteId(entry.id)}
                            title="Delete entry"
                            aria-label="Delete entry"
                            className="p-1.5 rounded text-slate-500 hover:text-[#E4002B] hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span className="tabular-nums">
              Showing {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filteredEntries.length)} of {filteredEntries.length}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 font-mono tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-w-sm w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Delete journey entry?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              This will remove the entry and recalculate your {formatMonthLabel(selectedMonthKey)}{' '}
              claim totals immediately.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteClaimEntry(confirmDeleteId);
                  setConfirmDeleteId(null);
                }}
                className="px-3.5 py-2 rounded-lg bg-[#E4002B] text-xs font-semibold text-white hover:bg-[#C20024]"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submit Month Confirmation Modal */}
      {confirmSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-w-md w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#E4002B] mb-1">
              Submit Monthly Claim
            </p>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {formatMonthLabel(selectedMonthKey)} — {formatINR(summary.grandTotal)}
            </h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Once submitted, this month ({summary.entryCount} entries, {formatKm(summary.totalKm)}{' '}
              km) becomes read-only and routes to Checker → Approver → Issuer. Only an Admin can
              unlock a submitted month.
            </p>
            <div className="mt-4">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Submission remarks (optional)
              </label>
              <textarea
                rows={2}
                value={submitRemarks}
                onChange={(e) => setSubmitRemarks(e.target.value)}
                placeholder="Any notes for the Checker..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmSubmit(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await submitClaimMonth(selectedMonthKey, submitRemarks);
                  setSubmitRemarks('');
                  setConfirmSubmit(false);
                }}
                className="px-4 py-2 rounded-lg bg-[#E4002B] text-xs font-semibold text-white hover:bg-[#C20024]"
              >
                Confirm &amp; Submit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Date Report Generator Modal */}
      {showCustomReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-w-md w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#E4002B] mb-1">
                  Custom Date Report
                </p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Generate claim by date range
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomReportModal(false)}
                aria-label="Close custom date report modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
              Select any start and end date across your recorded journeys to preview or export an
              official Fujitec transport reimbursement report.
            </p>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  value={customFromDate}
                  onChange={(e) => setCustomFromDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  value={customToDate}
                  onChange={(e) => setCustomToDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>
            </div>

            {customFromDate && customToDate && customFromDate > customToDate ? (
              <p className="mt-3 text-xs text-[#E4002B] font-medium">
                From Date must be on or before To Date.
              </p>
            ) : (
              <div className="mt-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Selected period</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                    {customPeriodLabel}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Matching entries</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {customDateEntries.length} · {formatKm(customDateSummary.totalKm)} km
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Total claim amount</span>
                  <span className="font-mono font-bold tabular-nums text-[#E4002B]">
                    {formatINR(customDateSummary.grandTotal)}
                  </span>
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={customDateEntries.length === 0}
                onClick={() => {
                  setShowCustomReportModal(false);
                  setShowCustomPreview(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                Preview A4
              </button>
              <button
                type="button"
                disabled={customDateEntries.length === 0}
                onClick={async () => {
                  await exportPetrolClaimExcel({
                    claimMonth: activeClaimMonth,
                    entries: customDateEntries,
                    locations,
                    settings,
                    user: currentUser,
                    periodLabel: customPeriodLabel,
                    fileSuffix: customFileSuffix,
                  });
                  addToast({
                    title: 'Custom date Excel exported',
                    description: `Petrol_Claim_${customFileSuffix}.xlsx`,
                    type: 'success',
                  });
                  setShowCustomReportModal(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                Excel
              </button>
              <button
                type="button"
                disabled={customDateEntries.length === 0}
                onClick={async () => {
                  await exportPetrolClaimPDF({
                    claimMonth: activeClaimMonth,
                    entries: customDateEntries,
                    settings,
                    user: currentUser,
                    periodLabel: customPeriodLabel,
                    fileSuffix: customFileSuffix,
                  });
                  addToast({
                    title: 'Custom date PDF exported',
                    description: `Petrol_Claim_${customFileSuffix}.pdf`,
                    type: 'success',
                  });
                  setShowCustomReportModal(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E4002B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#C20024] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Official Corporate Preview Modal (Full Month) */}
      {showPreview && (
        <ClaimSheetPreview
          claimMonth={activeClaimMonth}
          entries={monthEntries}
          locations={locations}
          settings={settings}
          user={currentUser}
          onClose={() => setShowPreview(false)}
        />
      )}

      {/* Official Corporate Preview Modal (Custom Date Range) */}
      {showCustomPreview && (
        <ClaimSheetPreview
          claimMonth={activeClaimMonth}
          entries={customDateEntries}
          locations={locations}
          settings={settings}
          user={currentUser}
          periodLabel={customPeriodLabel}
          fileSuffix={customFileSuffix}
          onClose={() => setShowCustomPreview(false)}
        />
      )}
    </div>
  );
};
