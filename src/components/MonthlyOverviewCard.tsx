import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { BarChart3, Plus, Target, Pencil, Check, X, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  aggregateUserMonthlyOverview,
  calculateMonthlyTargetProgress,
  formatINR,
  formatKm,
  formatMonthLabel,
  MonthlyOverviewPoint,
  round2,
} from '../utils/calculations';

type MetricView = 'both' | 'km' | 'amount';

interface MonthlyOverviewCardProps {
  onSelectMonth?: (monthKey: string) => void;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: MonthlyOverviewPoint;
  }>;
  targetLimit?: number | null;
}

const TARGET_PRESETS = [5000, 7500, 10000, 15000];

const formatCompactKm = (value: number): string => {
  if (value === 0) return '0';
  if (value >= 1000) return `${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
  return String(Math.round(value));
};

const formatCompactINR = (value: number): string => {
  if (value === 0) return '₹0';
  if (value >= 100000) return `₹${(value / 100000).toFixed(1)}L`;
  if (value >= 1000) return `₹${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
  return `₹${Math.round(value)}`;
};

const MonthlyOverviewTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  targetLimit,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const targetProgress =
    targetLimit && targetLimit > 0
      ? calculateMonthlyTargetProgress(point.totalAmount, targetLimit)
      : null;

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 shadow-lg text-xs min-w-[215px]">
      <div className="flex items-baseline justify-between gap-4 pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
        <span className="font-semibold text-slate-900 dark:text-slate-100">{point.fullLabel}</span>
        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          {point.trips} {point.trips === 1 ? 'trip' : 'trips'}
        </span>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#0D1B2A] dark:bg-slate-400 shrink-0" />
            Distance
          </span>
          <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatKm(point.totalKm)} km
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#E4002B] shrink-0" />
            Reimbursement
          </span>
          <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatINR(point.totalAmount)}
          </span>
        </div>
        {point.trips > 0 && (
          <div className="pt-1.5 mt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            <span>Mileage {formatINR(point.mileageAmount)}</span>
            <span>Other {formatINR(point.otherExpenses)}</span>
          </div>
        )}
        {targetProgress && targetProgress.target !== null && (
          <div className="pt-1.5 mt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-[11px] font-mono tabular-nums">
            <span className="text-slate-500 dark:text-slate-400">
              vs {formatINR(targetProgress.target)} target
            </span>
            <span
              className={
                targetProgress.status === 'exceeded'
                  ? 'font-semibold text-[#E4002B] dark:text-rose-400'
                  : targetProgress.status === 'approaching'
                  ? 'font-semibold text-amber-700 dark:text-amber-400'
                  : 'font-semibold text-emerald-700 dark:text-emerald-400'
              }
            >
              {targetProgress.percentUsed.toFixed(0)}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export const MonthlyOverviewCard: React.FC<MonthlyOverviewCardProps> = ({ onSelectMonth }) => {
  const { currentUser, entries, selectedMonthKey, theme, updateMonthlyTargetLimit } = useApp();
  const navigate = useNavigate();

  const allUserOverview = useMemo(() => {
    if (!currentUser) {
      return {
        points: [],
        availableYears: [],
        totalKm: 0,
        totalAmount: 0,
        totalTrips: 0,
        activeMonths: 0,
        peakMonth: null,
      };
    }
    return aggregateUserMonthlyOverview({
      entries,
      userId: currentUser.uid,
      year: 'all',
    });
  }, [entries, currentUser]);

  const userEntriesCount = allUserOverview.totalTrips;

  const initialYear = useMemo(() => {
    if (allUserOverview.availableYears.length > 0) {
      return allUserOverview.availableYears[0];
    }
    return selectedMonthKey.slice(0, 4) || String(new Date().getFullYear());
  }, [allUserOverview.availableYears, selectedMonthKey]);

  const [selectedYear, setSelectedYear] = useState<string>(initialYear);
  const [metricView, setMetricView] = useState<MetricView>('both');

  // Target spending limit state
  const [trackedMonthKey, setTrackedMonthKey] = useState<string>(selectedMonthKey);
  const [isEditingTarget, setIsEditingTarget] = useState<boolean>(false);
  const [targetInput, setTargetInput] = useState<string>('');
  const [targetError, setTargetError] = useState<string>('');
  const [isSavingTarget, setIsSavingTarget] = useState<boolean>(false);

  const savedTargetLimit =
    typeof currentUser?.monthlyTargetLimit === 'number' &&
    Number.isFinite(currentUser.monthlyTargetLimit) &&
    currentUser.monthlyTargetLimit > 0
      ? currentUser.monthlyTargetLimit
      : null;

  // Keep selectedYear valid if user switches accounts or adds data in a new year
  const overview = useMemo(() => {
    if (!currentUser) {
      return {
        points: [],
        availableYears: [],
        totalKm: 0,
        totalAmount: 0,
        totalTrips: 0,
        activeMonths: 0,
        peakMonth: null,
      };
    }
    const base = aggregateUserMonthlyOverview({
      entries,
      userId: currentUser.uid,
      year: selectedYear,
    });
    if (
      selectedYear !== 'all' &&
      base.activeMonths === 0 &&
      base.availableYears.length > 0 &&
      !base.availableYears.includes(selectedYear)
    ) {
      return aggregateUserMonthlyOverview({
        entries,
        userId: currentUser.uid,
        year: base.availableYears[0],
      });
    }
    return base;
  }, [entries, currentUser, selectedYear]);

  const effectiveYear =
    selectedYear !== 'all' &&
    overview.availableYears.length > 0 &&
    !overview.availableYears.includes(selectedYear)
      ? overview.availableYears[0]
      : selectedYear;

  const yearOptions = useMemo(() => {
    const set = new Set<string>(overview.availableYears);
    if (effectiveYear !== 'all' && /^\d{4}$/.test(effectiveYear)) {
      set.add(effectiveYear);
    }
    return Array.from(set).sort().reverse();
  }, [overview.availableYears, effectiveYear]);

  // Available months to compare against the monthly spending limit
  const trackedMonthOptions = useMemo(() => {
    const set = new Set<string>([selectedMonthKey]);
    allUserOverview.points.forEach((p) => {
      if (p.monthKey) set.add(p.monthKey);
    });
    return Array.from(set).sort().reverse();
  }, [allUserOverview.points, selectedMonthKey]);

  const effectiveTrackedMonthKey = trackedMonthOptions.includes(trackedMonthKey)
    ? trackedMonthKey
    : selectedMonthKey;

  const trackedMonthData = useMemo(() => {
    const match = allUserOverview.points.find((p) => p.monthKey === effectiveTrackedMonthKey);
    if (match) return match;
    return {
      monthKey: effectiveTrackedMonthKey,
      shortLabel: formatMonthLabel(effectiveTrackedMonthKey).slice(0, 3),
      fullLabel: formatMonthLabel(effectiveTrackedMonthKey),
      totalKm: 0,
      totalAmount: 0,
      mileageAmount: 0,
      otherExpenses: 0,
      trips: 0,
    };
  }, [allUserOverview.points, effectiveTrackedMonthKey]);

  const targetProgress = useMemo(
    () => calculateMonthlyTargetProgress(trackedMonthData.totalAmount, savedTargetLimit),
    [trackedMonthData.totalAmount, savedTargetLimit]
  );

  if (!currentUser) return null;

  const isDark = theme === 'dark';
  const distanceBarColor = isDark ? '#94A3B8' : '#0D1B2A';
  const amountBarColor = isDark ? '#F43F5E' : '#E4002B';
  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const axisTickColor = isDark ? '#94A3B8' : '#64748B';
  const cursorFill = isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.04)';

  const avgMonthlyAmount =
    overview.activeMonths > 0 ? round2(overview.totalAmount / overview.activeMonths) : 0;
  const effectivePerKm =
    overview.totalKm > 0 ? round2(overview.totalAmount / overview.totalKm) : 0;

  const openTargetEditor = () => {
    setTargetInput(savedTargetLimit !== null ? String(savedTargetLimit) : '');
    setTargetError('');
    setIsEditingTarget(true);
  };

  const handleSaveTarget = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = targetInput.replace(/,/g, '').trim();
    if (!cleaned) {
      setTargetError('Enter a target amount in rupees or click Clear to remove.');
      return;
    }
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setTargetError('Target spending limit must be greater than ₹0.');
      return;
    }
    if (parsed > 10000000) {
      setTargetError('Target spending limit cannot exceed ₹1,00,00,000.');
      return;
    }
    setTargetError('');
    setIsSavingTarget(true);
    try {
      await updateMonthlyTargetLimit(round2(parsed));
      setIsEditingTarget(false);
    } finally {
      setIsSavingTarget(false);
    }
  };

  const handleClearTarget = async () => {
    setIsSavingTarget(true);
    try {
      await updateMonthlyTargetLimit(null);
      setTargetInput('');
      setTargetError('');
      setIsEditingTarget(false);
    } finally {
      setIsSavingTarget(false);
    }
  };

  const handleBarClick = (data: unknown) => {
    if (!data || typeof data !== 'object') return;
    const candidate =
      'payload' in data && data.payload && typeof data.payload === 'object'
        ? (data.payload as Partial<MonthlyOverviewPoint>)
        : (data as Partial<MonthlyOverviewPoint>);
    if (candidate.monthKey) {
      if ((candidate.trips ?? 0) > 0) {
        setTrackedMonthKey(candidate.monthKey);
        if (onSelectMonth) {
          onSelectMonth(candidate.monthKey);
        }
      }
    }
  };

  const progressBarFillClass =
    targetProgress.status === 'exceeded'
      ? 'bg-[#E4002B] dark:bg-rose-500'
      : targetProgress.status === 'approaching'
      ? 'bg-amber-500 dark:bg-amber-400'
      : 'bg-emerald-600 dark:bg-emerald-500';

  const statusTextClass =
    targetProgress.status === 'exceeded'
      ? 'text-[#E4002B] dark:text-rose-400'
      : targetProgress.status === 'approaching'
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-emerald-700 dark:text-emerald-400';

  const statusLabel =
    targetProgress.status === 'exceeded'
      ? `Over target by ${formatINR(targetProgress.overBy)}`
      : targetProgress.status === 'approaching'
      ? 'Approaching limit'
      : 'On track';

  return (
    <section
      aria-labelledby="monthly-overview-heading"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2
            id="monthly-overview-heading"
            className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight"
          >
            Monthly Overview
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {currentUser.name}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">E.F. {currentUser.efNo}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {overview.activeMonths} active {overview.activeMonths === 1 ? 'month' : 'months'}
            </span>
          </div>
        </div>

        {/* Interactive Controls */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div
            role="group"
            aria-label="Metric view"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800"
          >
            {(
              [
                ['both', 'Both'],
                ['km', 'Distance'],
                ['amount', 'Reimbursement'],
              ] as Array<[MetricView, string]>
            ).map(([view, label]) => (
              <button
                key={view}
                type="button"
                onClick={() => setMetricView(view)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  metricView === view
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={effectiveYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            aria-label="Monthly overview year"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none whitespace-nowrap shrink-0 cursor-pointer"
          >
            {yearOptions.map((yr) => (
              <option key={yr} value={yr}>
                {yr} (Jan–Dec)
              </option>
            ))}
            <option value="all">All recorded months</option>
          </select>
        </div>
      </div>

      {/* Monthly Target Spending Limit & Progress Tracker */}
      <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
        {isEditingTarget ? (
          <form onSubmit={(e) => void handleSaveTarget(e)} className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-[#E4002B] shrink-0" />
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Set monthly target spending limit
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Quick set:</span>
                {TARGET_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setTargetInput(String(preset));
                      setTargetError('');
                    }}
                    className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {formatINR(preset).replace('.00', '')}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative flex-1 max-w-xs">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  ₹
                </span>
                <input
                  type="number"
                  min="1"
                  max="10000000"
                  step="any"
                  value={targetInput}
                  onChange={(e) => {
                    setTargetInput(e.target.value);
                    if (targetError) setTargetError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setIsEditingTarget(false);
                      setTargetError('');
                    }
                  }}
                  placeholder="e.g. 6000"
                  aria-label="Monthly target spending limit in rupees"
                  autoFocus
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-7 pr-3 py-2 text-xs font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={isSavingTarget}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#E4002B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#C20024] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Save target
                </button>
                <button
                  type="button"
                  disabled={isSavingTarget}
                  onClick={() => {
                    setIsEditingTarget(false);
                    setTargetError('');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel
                </button>
                {savedTargetLimit !== null && (
                  <button
                    type="button"
                    disabled={isSavingTarget}
                    onClick={() => void handleClearTarget()}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#E4002B] dark:hover:text-rose-400 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear limit
                  </button>
                )}
              </div>
            </div>

            {targetError && (
              <p className="text-xs text-[#E4002B] dark:text-rose-400">{targetError}</p>
            )}
          </form>
        ) : savedTargetLimit === null ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <Target className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5 sm:mt-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Monthly target spending limit
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Set a monthly reimbursement budget to track your{' '}
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {trackedMonthData.fullLabel}
                  </span>{' '}
                  claims ({formatINR(trackedMonthData.totalAmount)}) and overlay a benchmark line on
                  the chart.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={openTargetEditor}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Target className="w-3.5 h-3.5 text-[#E4002B]" />
              Set monthly target
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                  <Target className="w-3.5 h-3.5 text-[#E4002B] shrink-0" />
                  Monthly target progress
                </span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                {trackedMonthOptions.length > 1 ? (
                  <select
                    value={effectiveTrackedMonthKey}
                    onChange={(e) => setTrackedMonthKey(e.target.value)}
                    aria-label="Month compared against spending target"
                    className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-800 dark:text-slate-200 focus:border-[#E4002B] focus:outline-none cursor-pointer"
                  >
                    {trackedMonthOptions.map((mk) => (
                      <option key={mk} value={mk}>
                        {formatMonthLabel(mk)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    {trackedMonthData.fullLabel}
                  </span>
                )}
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className={`font-semibold tabular-nums ${statusTextClass}`}>
                  {statusLabel}
                </span>
              </div>

              <button
                type="button"
                onClick={openTargetEditor}
                className="inline-flex items-center gap-1.5 self-start sm:self-auto text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit target ({formatINR(savedTargetLimit)})
              </button>
            </div>

            {/* Progress Bar */}
            <div
              role="progressbar"
              aria-label={`Monthly target spending progress for ${trackedMonthData.fullLabel}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(targetProgress.percentUsed)}
              className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
            >
              <div
                className={`h-full rounded-full transition-all duration-200 ${progressBarFillClass}`}
                style={{ width: `${targetProgress.clampedPercent}%` }}
              />
            </div>

            {/* Quantitative Breakdown */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatINR(targetProgress.spent)}
                </span>{' '}
                of{' '}
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatINR(savedTargetLimit)}
                </span>{' '}
                <span className={`font-semibold ${statusTextClass}`}>
                  ({targetProgress.percentUsed.toFixed(1)}%)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {targetProgress.status === 'exceeded' ? (
                  <span className="font-semibold text-[#E4002B] dark:text-rose-400">
                    Exceeded by {formatINR(targetProgress.overBy)}
                  </span>
                ) : (
                  <span>{formatINR(targetProgress.remaining)} remaining</span>
                )}
                <span aria-hidden="true">·</span>
                <span>{formatKm(trackedMonthData.totalKm)} km</span>
                <span aria-hidden="true">·</span>
                <span>
                  {trackedMonthData.trips} {trackedMonthData.trips === 1 ? 'trip' : 'trips'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {userEntriesCount === 0 ? (
        <div className="border-t border-slate-100 dark:border-slate-800 pt-8 pb-6 flex flex-col items-center justify-center text-center">
          <BarChart3 className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-3" />
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            No monthly claims recorded yet
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Your monthly distance covered and reimbursement totals will appear in this bar chart as
            soon as you record a journey under your account.
          </p>
          <button
            type="button"
            onClick={() => navigate('/claims/new')}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#E4002B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C20024] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Log First Entry
          </button>
        </div>
      ) : (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-slate-100 dark:border-slate-800 divide-y lg:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800">
            <div className="py-3 pr-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total distance</p>
              <p className="mt-1 text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatKm(overview.totalKm)} km
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {overview.totalTrips} {overview.totalTrips === 1 ? 'journey' : 'journeys'} logged
              </p>
            </div>
            <div className="py-3 sm:px-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total reimbursement</p>
              <p className="mt-1 text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatINR(overview.totalAmount)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Avg {formatINR(avgMonthlyAmount)} / active mo
              </p>
            </div>
            <div className="py-3 pr-4 lg:px-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Highest month</p>
              <p className="mt-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 truncate">
                {overview.peakMonth ? overview.peakMonth.fullLabel : '—'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {overview.peakMonth
                  ? `${formatINR(overview.peakMonth.totalAmount)} · ${formatKm(overview.peakMonth.totalKm)} km`
                  : 'No activity'}
              </p>
            </div>
            <div className="py-3 sm:pl-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Effective claim / km</p>
              <p className="mt-1 text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatINR(effectivePerKm)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Includes parking &amp; transit
              </p>
            </div>
          </div>

          {/* Legend & Interaction Hint */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-300">
              {(metricView === 'both' || metricView === 'km') && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                    style={{ backgroundColor: distanceBarColor }}
                  />
                  Total Distance (km)
                </span>
              )}
              {(metricView === 'both' || metricView === 'amount') && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                    style={{ backgroundColor: amountBarColor }}
                  />
                  Reimbursement Amount (₹)
                </span>
              )}
              {savedTargetLimit !== null && (metricView === 'both' || metricView === 'amount') && (
                <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span
                    className="w-4 border-t-2 border-dashed shrink-0"
                    style={{ borderColor: amountBarColor }}
                  />
                  Target ({formatINR(savedTargetLimit).replace('.00', '')})
                </span>
              )}
            </div>
            {onSelectMonth && (
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Click any active month bar to inspect that month below
              </span>
            )}
          </div>

          {/* Dual-Axis Grouped Bar Chart */}
          <div className="h-72 sm:h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={overview.points}
                margin={{ top: 10, right: 8, left: 0, bottom: 4 }}
                barGap={4}
                barCategoryGap="24%"
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                <XAxis
                  dataKey="shortLabel"
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: axisTickColor }}
                  dy={6}
                />
                {(metricView === 'both' || metricView === 'km') && (
                  <YAxis
                    yAxisId="km"
                    orientation="left"
                    axisLine={false}
                    tickLine={false}
                    width={52}
                    tick={{ fontSize: 11, fill: axisTickColor }}
                    tickFormatter={(v) => `${formatCompactKm(Number(v))} km`}
                  />
                )}
                {(metricView === 'both' || metricView === 'amount') && (
                  <YAxis
                    yAxisId="amount"
                    orientation={metricView === 'both' ? 'right' : 'left'}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                    domain={[
                      0,
                      (dataMax: number) =>
                        Math.ceil(Math.max(dataMax, savedTargetLimit || 0) * 1.12) || 1000,
                    ]}
                    tick={{ fontSize: 11, fill: amountBarColor }}
                    tickFormatter={(v) => formatCompactINR(Number(v))}
                  />
                )}
                <Tooltip
                  content={<MonthlyOverviewTooltip targetLimit={savedTargetLimit} />}
                  cursor={{ fill: cursorFill }}
                />
                {savedTargetLimit !== null &&
                  (metricView === 'both' || metricView === 'amount') && (
                    <ReferenceLine
                      yAxisId="amount"
                      y={savedTargetLimit}
                      stroke={amountBarColor}
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      strokeOpacity={0.8}
                    />
                  )}
                {(metricView === 'both' || metricView === 'km') && (
                  <Bar
                    yAxisId="km"
                    dataKey="totalKm"
                    name="Total Distance (km)"
                    fill={distanceBarColor}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                    onClick={handleBarClick}
                    className={onSelectMonth ? 'cursor-pointer' : undefined}
                  />
                )}
                {(metricView === 'both' || metricView === 'amount') && (
                  <Bar
                    yAxisId="amount"
                    dataKey="totalAmount"
                    name="Reimbursement (₹)"
                    fill={amountBarColor}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                    onClick={handleBarClick}
                    className={onSelectMonth ? 'cursor-pointer' : undefined}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </section>
  );
};
