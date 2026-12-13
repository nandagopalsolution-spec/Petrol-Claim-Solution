import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
} from 'recharts';
import {
  FileSpreadsheet,
  FileDown,
  Download,
  CalendarRange,
  Eye,
  AlertCircle,
  ArrowLeftRight,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ClaimMonth } from '../types';
import {
  calculateMonthlySummary,
  formatDateDDMMYYYY,
  formatINR,
  formatKm,
  formatMonthLabel,
  round2,
  sortEntriesChronologically,
} from '../utils/calculations';
import {
  exportPetrolClaimExcel,
  exportReportCSV,
  exportReportExcel,
} from '../utils/excelExport';
import { exportPetrolClaimPDF, exportReportPDF } from '../utils/pdfExport';
import { ClaimSheetPreview } from '../components/ClaimSheetPreview';
import { MonthlyOverviewCard } from '../components/MonthlyOverviewCard';
import { FUJITEC_LOGO_URL } from '../utils/reportLogo';

type PeriodMode = 'custom' | 'month' | 'year';

function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const ReportsPage: React.FC = () => {
  const {
    currentUser,
    entries,
    users,
    vehicles,
    locations,
    settings,
    selectedMonthKey,
    addToast,
  } = useApp();

  const scopedAllEntries = useMemo(() => {
    if (currentUser?.role === 'Employee') {
      return entries.filter((e) => e.ownerId === currentUser.uid);
    }
    return entries;
  }, [entries, currentUser]);

  const dateBounds = useMemo(() => {
    if (scopedAllEntries.length === 0) {
      const today = toIsoDate(new Date());
      const firstOfMonth = `${today.slice(0, 7)}-01`;
      return { min: firstOfMonth, max: today };
    }
    const sortedDates = scopedAllEntries.map((e) => e.date).sort();
    return {
      min: sortedDates[0],
      max: sortedDates[sortedDates.length - 1],
    };
  }, [scopedAllEntries]);

  const [periodMode, setPeriodMode] = useState<PeriodMode>('custom');
  const [fromDate, setFromDate] = useState<string>(dateBounds.min);
  const [toDate, setToDate] = useState<string>(dateBounds.max);
  const [selectedMonth, setSelectedMonth] = useState<string>(selectedMonthKey);
  const [selectedYear, setSelectedYear] = useState<string>('2026');
  const [employeeFilter, setEmployeeFilter] = useState<string>(
    currentUser?.role === 'Employee' ? currentUser.uid : 'all'
  );
  const [vehicleFilter, setVehicleFilter] = useState<string>('all');
  const [showClaimPreview, setShowClaimPreview] = useState<boolean>(false);

  const years = useMemo(() => {
    const set = new Set<string>(['2026']);
    entries.forEach((e) => {
      const yr = e.date.slice(0, 4);
      if (yr) set.add(yr);
    });
    return Array.from(set).sort().reverse();
  }, [entries]);

  const isDateRangeInvalid =
    periodMode === 'custom' && Boolean(fromDate && toDate && fromDate > toDate);

  const applyDatePreset = (preset: 'thisMonth' | 'last7' | 'last30' | 'quarter' | 'allRecorded') => {
    setPeriodMode('custom');
    if (preset === 'allRecorded') {
      setFromDate(dateBounds.min);
      setToDate(dateBounds.max);
      return;
    }
    const anchor = dateBounds.max ? new Date(`${dateBounds.max}T00:00:00`) : new Date();
    if (preset === 'thisMonth') {
      const start = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
      const end = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
      setFromDate(toIsoDate(start));
      setToDate(toIsoDate(end));
      return;
    }
    if (preset === 'last7') {
      const start = new Date(anchor);
      start.setDate(start.getDate() - 6);
      setFromDate(toIsoDate(start));
      setToDate(toIsoDate(anchor));
      return;
    }
    if (preset === 'last30') {
      const start = new Date(anchor);
      start.setDate(start.getDate() - 29);
      setFromDate(toIsoDate(start));
      setToDate(toIsoDate(anchor));
      return;
    }
    if (preset === 'quarter') {
      const qMonth = Math.floor(anchor.getMonth() / 3) * 3;
      const start = new Date(anchor.getFullYear(), qMonth, 1);
      setFromDate(toIsoDate(start));
      setToDate(toIsoDate(anchor));
    }
  };

  const filteredEntries = useMemo(() => {
    if (isDateRangeInvalid) return [];
    return sortEntriesChronologically(
      entries.filter((e) => {
        if (currentUser?.role === 'Employee' && e.ownerId !== currentUser.uid) return false;
        if (employeeFilter !== 'all' && e.ownerId !== employeeFilter) return false;
        if (vehicleFilter !== 'all' && e.vehicleReg !== vehicleFilter) return false;

        if (periodMode === 'custom') {
          if (fromDate && e.date < fromDate) return false;
          if (toDate && e.date > toDate) return false;
          return true;
        }
        if (periodMode === 'month') {
          const monthKey = e.claimMonthId.split('_').pop() || e.date.slice(0, 7);
          return monthKey === selectedMonth || e.date.startsWith(selectedMonth);
        }
        const monthKey = e.claimMonthId.split('_').pop() || e.date.slice(0, 7);
        if (selectedYear !== 'all' && !monthKey.startsWith(selectedYear) && !e.date.startsWith(selectedYear)) {
          return false;
        }
        return true;
      })
    );
  }, [
    entries,
    currentUser,
    employeeFilter,
    vehicleFilter,
    periodMode,
    fromDate,
    toDate,
    selectedMonth,
    selectedYear,
    isDateRangeInvalid,
  ]);

  const periodLabel = useMemo(() => {
    if (periodMode === 'custom') {
      if (fromDate && toDate) {
        return `${formatDateDDMMYYYY(fromDate)} to ${formatDateDDMMYYYY(toDate)}`;
      }
      if (fromDate) return `From ${formatDateDDMMYYYY(fromDate)}`;
      if (toDate) return `Up to ${formatDateDDMMYYYY(toDate)}`;
      return 'Custom Date Range';
    }
    if (periodMode === 'month') {
      return formatMonthLabel(selectedMonth);
    }
    return selectedYear === 'all' ? 'All Years' : `FY ${selectedYear}`;
  }, [periodMode, fromDate, toDate, selectedMonth, selectedYear]);

  const fileSuffix = useMemo(() => {
    if (periodMode === 'custom') {
      const f = fromDate ? formatDateDDMMYYYY(fromDate) : 'Start';
      const t = toDate ? formatDateDDMMYYYY(toDate) : 'End';
      return `${f}_to_${t}`;
    }
    if (periodMode === 'month') {
      return formatMonthLabel(selectedMonth).replace(/\s+/g, '_');
    }
    return selectedYear === 'all' ? 'All_Years' : `FY_${selectedYear}`;
  }, [periodMode, fromDate, toDate, selectedMonth, selectedYear]);

  // Decide whether trend chart should group by Day (<= 45 days) or Month
  const groupByDay = useMemo(() => {
    if (periodMode === 'month') return true;
    if (periodMode === 'custom' && fromDate && toDate && !isDateRangeInvalid) {
      const diffMs =
        new Date(`${toDate}T00:00:00`).getTime() - new Date(`${fromDate}T00:00:00`).getTime();
      const diffDays = diffMs / (1000 * 60 * 60 * 24);
      return diffDays <= 45;
    }
    return false;
  }, [periodMode, fromDate, toDate, isDateRangeInvalid]);

  const trendSeries = useMemo(() => {
    const map = new Map<string, { key: string; label: string; km: number; amount: number; trips: number }>();
    for (const e of filteredEntries) {
      const key = groupByDay ? e.date : e.claimMonthId.split('_').pop() || e.date.slice(0, 7);
      const label = groupByDay
        ? `${e.date.slice(8, 10)}-${e.date.slice(5, 7)}`
        : formatMonthLabel(key).split(' ')[0].slice(0, 3) + ' ' + key.slice(2, 4);
      const item = map.get(key) || { key, label, km: 0, amount: 0, trips: 0 };
      item.km = round2(item.km + e.netKm);
      item.amount = round2(item.amount + e.totalAmount);
      item.trips += 1;
      map.set(key, item);
    }
    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [filteredEntries, groupByDay]);

  const topRoutes = useMemo(() => {
    const map = new Map<string, { route: string; km: number; amount: number; trips: number }>();
    for (const e of filteredEntries) {
      const route = `${e.fromLocation} → ${e.toLocation}`;
      const item = map.get(route) || { route, km: 0, amount: 0, trips: 0 };
      item.km = round2(item.km + e.netKm);
      item.amount = round2(item.amount + e.totalAmount);
      item.trips += 1;
      map.set(route, item);
    }
    return Array.from(map.values())
      .sort((a, b) => b.km - a.km)
      .slice(0, 8);
  }, [filteredEntries]);

  const byEmployee = useMemo(() => {
    const map = new Map<
      string,
      { name: string; efNo: string; dept: string; trips: number; km: number; parking: number; others: number; total: number }
    >();
    for (const e of filteredEntries) {
      const u = users.find((x) => x.uid === e.ownerId);
      const rec = map.get(e.ownerId) || {
        name: u?.name || 'Employee',
        efNo: u?.efNo || '—',
        dept: u?.department || 'Service',
        trips: 0,
        km: 0,
        parking: 0,
        others: 0,
        total: 0,
      };
      rec.trips += 1;
      rec.km = round2(rec.km + e.netKm);
      rec.parking = round2(rec.parking + e.parking);
      rec.others = round2(rec.others + e.others + e.bus + e.train + e.taxiAuto);
      rec.total = round2(rec.total + e.totalAmount);
      map.set(e.ownerId, rec);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filteredEntries, users]);

  const byVehicle = useMemo(() => {
    const map = new Map<string, { reg: string; type: string; trips: number; km: number; total: number }>();
    for (const e of filteredEntries) {
      const rec = map.get(e.vehicleReg) || {
        reg: e.vehicleReg,
        type: e.vehicleType,
        trips: 0,
        km: 0,
        total: 0,
      };
      rec.trips += 1;
      rec.km = round2(rec.km + e.netKm);
      rec.total = round2(rec.total + e.totalAmount);
      map.set(e.vehicleReg, rec);
    }
    return Array.from(map.values()).sort((a, b) => b.km - a.km);
  }, [filteredEntries]);

  const summary = useMemo(
    () => calculateMonthlySummary(filteredEntries, settings.defaultCarRate),
    [filteredEntries, settings.defaultCarRate]
  );

  // Synthesize a ClaimMonth descriptor for Official Claim Sheet (Excel/PDF/Preview) generation
  const reportClaimSubject = useMemo<{ claimMonth: ClaimMonth; user: typeof currentUser }>(() => {
    const targetUid =
      employeeFilter !== 'all'
        ? employeeFilter
        : filteredEntries[0]?.ownerId || currentUser?.uid || '';
    const matchedUser = users.find((u) => u.uid === targetUid) || currentUser || null;
    const uniqueVehs = Array.from(new Set(filteredEntries.map((e) => e.vehicleReg).filter(Boolean)));
    const nowIso = new Date().toISOString();

    const synthetic: ClaimMonth = {
      id: `custom_${targetUid}_${fileSuffix}`,
      ownerId: matchedUser?.uid || targetUid || 'custom',
      monthKey: (filteredEntries[0]?.date || fromDate || selectedMonthKey).slice(0, 7),
      claimantName:
        employeeFilter === 'all' && byEmployee.length > 1
          ? `Multiple Staff (${byEmployee.length} employees)`
          : matchedUser?.name || 'Field Staff',
      claimantEfNo:
        employeeFilter === 'all' && byEmployee.length > 1 ? 'Various' : matchedUser?.efNo || '—',
      claimantDept: matchedUser?.department || 'Service',
      claimantClass: matchedUser?.employeeClass || 'Exe',
      residence: matchedUser?.residence || 'Natural City Birati',
      office: matchedUser?.office || 'Office',
      vehicleNo:
        uniqueVehs.length > 0
          ? uniqueVehs.join(', ')
          : vehicleFilter !== 'all'
          ? vehicleFilter
          : '—',
      status: 'Draft',
      remarks: '',
      checkedBy: null,
      approvedBy: null,
      issuedBy: null,
      totalKm: summary.totalKm,
      totalAmount: summary.grandTotal,
      entryCount: summary.entryCount,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    return { claimMonth: synthetic, user: matchedUser };
  }, [
    employeeFilter,
    filteredEntries,
    currentUser,
    users,
    fileSuffix,
    fromDate,
    selectedMonthKey,
    byEmployee.length,
    vehicleFilter,
    summary,
  ]);

  const reportHeaders = [
    'Employee',
    'E.F. No',
    'Department',
    'Trips',
    'Total Km',
    'Parking (Rs.)',
    'Other Exp (Rs.)',
    'Total Claim (Rs.)',
  ];
  const reportRows = byEmployee.map((r) => [
    r.name,
    r.efNo,
    r.dept,
    r.trips,
    r.km,
    r.parking,
    r.others,
    r.total,
  ]);

  const detailHeaders = [
    'Date',
    'From',
    'To',
    'Return From',
    'Return To',
    'Vehicle',
    'Net Km',
    'Parking (Rs.)',
    'Others (Rs.)',
    'Amount (Rs.)',
  ];
  const detailRows = filteredEntries.map((e) => [
    formatDateDDMMYYYY(e.date),
    e.fromLocation,
    e.toLocation,
    e.returnFrom || '',
    e.returnTo || '',
    e.vehicleReg,
    e.netKm,
    e.parking,
    round2((e.others || 0) + (e.bus || 0) + (e.train || 0) + (e.taxiAuto || 0)),
    e.totalAmount,
  ]);

  const handleExportClaimSheetExcel = async () => {
    if (filteredEntries.length === 0) {
      addToast({ title: 'No entries in selected period', type: 'warning' });
      return;
    }
    try {
      await exportPetrolClaimExcel({
        claimMonth: reportClaimSubject.claimMonth,
        entries: filteredEntries,
        locations,
        settings,
        user: reportClaimSubject.user,
        periodLabel,
        fileSuffix,
      });
      addToast({
        title: 'Custom date claim Excel exported',
        description: `Petrol_Claim_${fileSuffix}.xlsx`,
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

  const handleExportClaimSheetPDF = async () => {
    if (filteredEntries.length === 0) {
      addToast({ title: 'No entries in selected period', type: 'warning' });
      return;
    }
    try {
      await exportPetrolClaimPDF({
        claimMonth: reportClaimSubject.claimMonth,
        entries: filteredEntries,
        settings,
        user: reportClaimSubject.user,
        periodLabel,
        fileSuffix,
      });
      addToast({
        title: 'Custom date claim PDF exported',
        description: `Petrol_Claim_${fileSuffix}.pdf`,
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

  const otherExpensesTotal = round2(
    summary.parkingTotal +
      summary.othersTotal +
      summary.busTotal +
      summary.trainTotal +
      summary.taxiAutoTotal
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="rounded-lg bg-white border border-slate-200 dark:border-slate-700 px-3 py-2 shrink-0">
            <img
              src={FUJITEC_LOGO_URL}
              alt="Fujitec India Logo"
              referrerPolicy="no-referrer"
              className="h-6 sm:h-7 w-auto object-contain"
            />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#E4002B] mb-1">
              ANALYTICS &amp; CUSTOM DATE REPORTING
            </p>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
                Transport reports
              </h1>
              <span className="text-xs text-slate-400" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                {periodLabel} ({filteredEntries.length}{' '}
                {filteredEntries.length === 1 ? 'entry' : 'entries'})
              </span>
            </div>
          </div>
        </div>

        {/* Official Claim Sheet & Summary Export Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filteredEntries.length === 0}
            onClick={() => setShowClaimPreview(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E4002B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#C20024] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            Preview Claim Sheet
          </button>
          <button
            type="button"
            disabled={filteredEntries.length === 0}
            onClick={() => void handleExportClaimSheetExcel()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            Claim Excel
          </button>
          <button
            type="button"
            disabled={filteredEntries.length === 0}
            onClick={handleExportClaimSheetPDF}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5 text-[#E4002B]" />
            Claim PDF
          </button>
        </div>
      </div>

      {/* Logged-in User Monthly Overview Dashboard Card */}
      <MonthlyOverviewCard
        onSelectMonth={(monthKey) => {
          setPeriodMode('month');
          setSelectedMonth(monthKey);
          if (currentUser) {
            setEmployeeFilter(currentUser.uid);
          }
          addToast({
            title: `Filtered report to ${formatMonthLabel(monthKey)}`,
            type: 'info',
          });
        }}
      />

      {/* Custom Date Range & Filters Panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Period Mode Segmented Control */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(
                [
                  ['custom', 'Custom Date Range'],
                  ['month', 'Single Month'],
                  ['year', 'Financial Year'],
                ] as Array<[PeriodMode, string]>
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPeriodMode(mode)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    periodMode === mode
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {periodMode === 'custom' && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Presets:</span>
                {(
                  [
                    ['last7', 'Last 7d'],
                    ['last30', 'Last 30d'],
                    ['thisMonth', 'This Month'],
                    ['quarter', 'Quarter'],
                    ['allRecorded', 'All Dates'],
                  ] as Array<['last7' | 'last30' | 'thisMonth' | 'quarter' | 'allRecorded', string]>
                ).map(([preset, label]) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => applyDatePreset(preset)}
                    className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Analytics Summary Export Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Summary export:
            </span>
            <button
              type="button"
              disabled={filteredEntries.length === 0}
              onClick={() =>
                exportReportCSV(
                  detailHeaders,
                  detailRows,
                  `Fujitec_Journeys_${fileSuffix}.csv`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
            <button
              type="button"
              disabled={filteredEntries.length === 0}
              onClick={() =>
                exportReportExcel(
                  `Fujitec India Transport Claim Summary (${periodLabel})`,
                  reportHeaders,
                  reportRows,
                  `Fujitec_Claims_Report_${fileSuffix}.xlsx`,
                  [
                    {
                      sheetName: 'Journey Entries',
                      title: `Detailed Journey Entries (${periodLabel})`,
                      headers: detailHeaders,
                      rows: detailRows,
                    },
                  ]
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Excel
            </button>
            <button
              type="button"
              disabled={filteredEntries.length === 0}
              onClick={() =>
                void exportReportPDF(
                  `Transport Claim Summary Report (${periodLabel})`,
                  `Generated ${formatDateDDMMYYYY(new Date().toISOString().slice(0, 10))} · ${filteredEntries.length} trips · ${formatKm(summary.totalKm)} km · ${formatINR(summary.grandTotal)}`,
                  reportHeaders,
                  reportRows,
                  `Fujitec_Claims_Report_${fileSuffix}.pdf`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5 text-[#E4002B]" /> PDF
            </button>
          </div>
        </div>

        {/* Date / Month / Year + Staff + Vehicle Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
          {periodMode === 'custom' && (
            <>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>
            </>
          )}

          {periodMode === 'month' && (
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Claim Month
              </label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) setSelectedMonth(e.target.value);
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
              />
            </div>
          )}

          {periodMode === 'year' && (
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Financial Year
              </label>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                aria-label="Filter by year"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
              >
                <option value="all">All Years</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    FY {y}
                  </option>
                ))}
              </select>
            </div>
          )}

          {currentUser?.role !== 'Employee' && (
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Employee
              </label>
              <select
                value={employeeFilter}
                onChange={(e) => setEmployeeFilter(e.target.value)}
                aria-label="Filter by employee"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
              >
                <option value="all">All Employees</option>
                {users.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.name} (E.F. {u.efNo})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Vehicle
            </label>
            <select
              value={vehicleFilter}
              onChange={(e) => setVehicleFilter(e.target.value)}
              aria-label="Filter by vehicle"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
            >
              <option value="all">All Vehicles</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.registrationNumber}>
                  {v.registrationNumber} · {v.type}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Date Range Validation Warning */}
        {isDateRangeInvalid && (
          <div className="rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-red-800 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#E4002B]" />
              <span>
                From Date ({formatDateDDMMYYYY(fromDate)}) cannot be later than To Date (
                {formatDateDDMMYYYY(toDate)}).
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                const prevFrom = fromDate;
                setFromDate(toDate);
                setToDate(prevFrom);
              }}
              className="inline-flex items-center gap-1 font-semibold text-[#E4002B] hover:underline whitespace-nowrap cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Swap dates
            </button>
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total reimbursement</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatINR(summary.grandTotal)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Mileage {formatINR(summary.mileageAmount)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total distance covered</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatKm(summary.totalKm)} km
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.entryCount} {summary.entryCount === 1 ? 'journey' : 'journeys'} recorded
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Parking &amp; other expenses</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatINR(otherExpensesTotal)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Parking {formatINR(summary.parkingTotal)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Average per journey</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {summary.entryCount > 0
              ? formatINR(round2(summary.grandTotal / summary.entryCount))
              : formatINR(0)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {summary.entryCount > 0
              ? `${formatKm(round2(summary.totalKm / summary.entryCount))} km avg`
              : '0 km avg'}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-4">
            {groupByDay ? 'Kilometres by date' : 'Kilometres per month'}
          </h2>
          {trendSeries.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-xs text-slate-500">
              <CalendarRange className="w-6 h-6 text-slate-400 mb-2" />
              No journeys found in {periodLabel}.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.5} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="km" name="Kilometres" fill="#0D1B2A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-4">
            {groupByDay ? 'Claim amount by date (₹)' : 'Claim amount per month (₹)'}
          </h2>
          {trendSeries.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-xs text-slate-500">
              <CalendarRange className="w-6 h-6 text-slate-400 mb-2" />
              Adjust dates to view reimbursement trends.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.5} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatINR(Number(val ?? 0))} />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    name="Amount (₹)"
                    stroke="#E4002B"
                    fill="#E4002B"
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Top Routes Horizontal Chart */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-4">
          Top routes by total distance (km)
        </h2>
        {topRoutes.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">No route data in selected range.</p>
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topRoutes} layout="vertical" margin={{ left: 40, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.5} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="route" width={180} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="km" name="Total km" fill="#E4002B" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Breakdown Tables: By Employee & By Vehicle */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
            Summary by employee
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase">
                  <th className="px-4 py-2.5">Employee</th>
                  <th className="px-3 py-2.5 text-right">Trips</th>
                  <th className="px-3 py-2.5 text-right">Km</th>
                  <th className="px-4 py-2.5 text-right">Claim</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {byEmployee.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                      No records in selected date range.
                    </td>
                  </tr>
                ) : (
                  byEmployee.map((r) => (
                    <tr key={r.efNo + r.name}>
                      <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                        {r.name}{' '}
                        <span className="text-slate-400 font-mono">({r.efNo})</span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{r.trips}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatKm(r.km)}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                        {formatINR(r.total)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
            Summary by vehicle
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase">
                  <th className="px-4 py-2.5">Vehicle</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5 text-right">Km</th>
                  <th className="px-4 py-2.5 text-right">Claim</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {byVehicle.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                      No vehicle activity in selected date range.
                    </td>
                  </tr>
                ) : (
                  byVehicle.map((v) => (
                    <tr key={v.reg}>
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {v.reg}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">{v.type}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatKm(v.km)}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                        {formatINR(v.total)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Matching Journey Entries Table for Selected Custom Date Period */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
              Journeys in report ({periodLabel})
            </span>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {filteredEntries.length} {filteredEntries.length === 1 ? 'record' : 'records'} ·{' '}
            {formatKm(summary.totalKm)} km · {formatINR(summary.grandTotal)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase">
                <th className="px-4 py-2.5 whitespace-nowrap">Date</th>
                <th className="px-3 py-2.5">Destination From</th>
                <th className="px-3 py-2.5">Destination To</th>
                <th className="px-3 py-2.5 hidden md:table-cell">Return Journey</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Vehicle</th>
                <th className="px-3 py-2.5 text-right">Km</th>
                <th className="px-3 py-2.5 text-right">Parking</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No journeys match the selected date range and filters.
                  </td>
                </tr>
              ) : (
                filteredEntries.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {formatDateDDMMYYYY(e.date)}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                      {e.fromLocation}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">{e.toLocation}</td>
                    <td className="px-3 py-2.5 hidden md:table-cell text-slate-500 dark:text-slate-400">
                      {e.returnFrom || e.returnTo
                        ? `${e.returnFrom || '—'} → ${e.returnTo || '—'}`
                        : '—'}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {e.vehicleReg}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {formatKm(e.netKm)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {formatINR(e.parking)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatINR(e.totalAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Official Corporate Claim Sheet Preview for Custom Date Range */}
      {showClaimPreview && (
        <ClaimSheetPreview
          claimMonth={reportClaimSubject.claimMonth}
          entries={filteredEntries}
          locations={locations}
          settings={settings}
          user={reportClaimSubject.user}
          periodLabel={periodLabel}
          fileSuffix={fileSuffix}
          onClose={() => setShowClaimPreview(false)}
        />
      )}
    </div>
  );
};
