import {
  ClaimEntry,
  MonthlySummary,
  PaginatedClaimPage,
  RouteDistance,
} from '../types';

export const PAGE_1_MAX_ROWS = 25;
export const PAGE_N_MAX_ROWS = 38;

/**
 * Formats an amount in Indian Rupee format (e.g., ₹5,264.00)
 */
export function formatINR(amount: number, includeSymbol = true): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
  return includeSymbol ? `₹${formatted}` : formatted;
}

/**
 * Formats km using Indian grouping (e.g., 1,076)
 */
export function formatKm(km: number): string {
  const safe = Number.isFinite(km) ? km : 0;
  const hasFraction = Math.abs(safe - Math.round(safe)) > 0.001;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: hasFraction ? 1 : 0,
    maximumFractionDigits: 2,
  }).format(safe);
}

/**
 * Converts YYYY-MM-DD to DD-MM-YYYY for corporate display and exports
 */
export function formatDateDDMMYYYY(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

/**
 * Converts DD-MM-YYYY or Excel date string to YYYY-MM-DD
 */
export function parseDDMMYYYYToISO(dateStr: string): string | null {
  const trimmed = dateStr.trim();
  const dmy = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    const yyyy = dmy[3];
    return `${yyyy}-${mm}-${dd}`;
  }
  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return trimmed;
  return null;
}

/**
 * Formats YYYY-MM to "October 2026"
 */
export function formatMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!year || !month || month < 1 || month > 12) return monthKey;
  const date = new Date(year, month - 1, 1);
  return date.toLocaleString('en-US', { month: 'long', year: 'numeric' });
}

/**
 * Formats YYYY-MM to "October_2026" for file names
 */
export function formatMonthFileSuffix(monthKey: string): string {
  return formatMonthLabel(monthKey).replace(/\s+/g, '_');
}

/**
 * Normalizes a vehicle registration number for strict uniqueness enforcement
 * e.g. "wb 24ak-8174" -> "WB24AK8174"
 */
export function normalizeVehicleReg(reg: string): string {
  return reg.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Normalizes a location name for case-insensitive deduplication
 */
export function normalizeLocationName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Builds a canonical bidirectional route key between two locations
 */
export function buildBidirectionalRouteKey(from: string, to: string): string {
  const a = normalizeLocationName(from);
  const b = normalizeLocationName(to);
  return a <= b ? `${a}::${b}` : `${b}::${a}`;
}

/**
 * Looks up learned km from Route Distance Master (both directions)
 */
export function lookupRouteDistance(
  from: string,
  to: string,
  routes: RouteDistance[]
): number | null {
  if (!from.trim() || !to.trim()) return null;
  const key = buildBidirectionalRouteKey(from, to);
  const match = routes.find((r) => r.routeKey === key);
  return match ? match.distanceKm : null;
}

/**
 * Calculates net km for an entry:
 * 1. If both odometerFrom and odometerTo are valid numbers and To >= From -> To - From
 * 2. Else if manualNetKm is provided (> 0) -> manualNetKm
 * 3. Else routeMasterKm (outbound + return leg if return journey entered)
 */
export function calculateNetKm(params: {
  odometerFrom?: number | null;
  odometerTo?: number | null;
  manualNetKm?: number | null;
  routeMasterOutboundKm?: number | null;
  routeMasterReturnKm?: number | null;
  hasReturnJourney?: boolean;
}): number {
  const {
    odometerFrom,
    odometerTo,
    manualNetKm,
    routeMasterOutboundKm,
    routeMasterReturnKm,
    hasReturnJourney,
  } = params;

  if (
    typeof odometerFrom === 'number' &&
    typeof odometerTo === 'number' &&
    Number.isFinite(odometerFrom) &&
    Number.isFinite(odometerTo) &&
    odometerTo >= odometerFrom
  ) {
    return round2(odometerTo - odometerFrom);
  }

  if (typeof manualNetKm === 'number' && Number.isFinite(manualNetKm) && manualNetKm >= 0) {
    return round2(manualNetKm);
  }

  const outbound = routeMasterOutboundKm && routeMasterOutboundKm > 0 ? routeMasterOutboundKm : 0;
  const ret =
    hasReturnJourney && routeMasterReturnKm && routeMasterReturnKm > 0
      ? routeMasterReturnKm
      : 0;
  return round2(outbound + ret);
}

/**
 * Calculates mileage amount and total amount for a single entry
 */
export function calculateEntryTotals(entry: {
  netKm: number;
  ratePerKm: number;
  parking?: number;
  others?: number;
  bus?: number;
  train?: number;
  taxiAuto?: number;
}): { mileageAmount: number; totalAmount: number } {
  const netKm = Math.max(0, Number(entry.netKm) || 0);
  const rate = Math.max(0, Number(entry.ratePerKm) || 0);
  const parking = Math.max(0, Number(entry.parking) || 0);
  const others = Math.max(0, Number(entry.others) || 0);
  const bus = Math.max(0, Number(entry.bus) || 0);
  const train = Math.max(0, Number(entry.train) || 0);
  const taxiAuto = Math.max(0, Number(entry.taxiAuto) || 0);

  const mileageAmount = round2(netKm * rate);
  const totalAmount = round2(mileageAmount + parking + others + bus + train + taxiAuto);
  return { mileageAmount, totalAmount };
}

/**
 * Sorts entries chronologically by date, then time of entry (ascending)
 */
export function sortEntriesChronologically(entries: ClaimEntry[]): ClaimEntry[] {
  return [...entries].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.entryTime !== b.entryTime) return a.entryTime.localeCompare(b.entryTime);
    return a.createdAt.localeCompare(b.createdAt);
  });
}

/**
 * Computes complete monthly summary matching Fujitec Excel SUMMARY OF CLAIM logic
 */
export function calculateMonthlySummary(
  entries: ClaimEntry[],
  fallbackRate = 4
): MonthlySummary {
  let totalKm = 0;
  let mileageAmount = 0;
  let busTotal = 0;
  let trainTotal = 0;
  let taxiAutoTotal = 0;
  let parkingTotal = 0;
  let othersTotal = 0;

  for (const e of entries) {
    const km = Math.max(0, Number(e.netKm) || 0);
    const rate = Math.max(0, Number(e.ratePerKm) || 0);
    totalKm += km;
    mileageAmount += round2(km * rate);
    busTotal += Math.max(0, Number(e.bus) || 0);
    trainTotal += Math.max(0, Number(e.train) || 0);
    taxiAutoTotal += Math.max(0, Number(e.taxiAuto) || 0);
    parkingTotal += Math.max(0, Number(e.parking) || 0);
    othersTotal += Math.max(0, Number(e.others) || 0);
  }

  totalKm = round2(totalKm);
  mileageAmount = round2(mileageAmount);
  busTotal = round2(busTotal);
  trainTotal = round2(trainTotal);
  taxiAutoTotal = round2(taxiAutoTotal);
  parkingTotal = round2(parkingTotal);
  othersTotal = round2(othersTotal);

  const grandTotal = round2(
    mileageAmount + busTotal + trainTotal + taxiAutoTotal + parkingTotal + othersTotal
  );

  const effectiveRate =
    entries.length > 0 ? entries[entries.length - 1].ratePerKm : fallbackRate;

  return {
    totalKm,
    mileageAmount,
    busTotal,
    trainTotal,
    taxiAutoTotal,
    parkingTotal,
    othersTotal,
    grandTotal,
    entryCount: entries.length,
    effectiveRate,
  };
}

/**
 * Paginates entries exactly according to the Fujitec corporate Excel/PDF spec:
 * - Page 1: 25 rows + Sub Total
 * - Page 2+: 38 rows per page + Sub Total
 */
export function paginateEntriesForPrint(entries: ClaimEntry[]): PaginatedClaimPage[] {
  const sorted = sortEntriesChronologically(entries);
  const pages: PaginatedClaimPage[] = [];

  if (sorted.length === 0) {
    pages.push({
      pageNumber: 1,
      rows: [],
      maxRows: PAGE_1_MAX_ROWS,
      subTotalKm: 0,
      subTotalParking: 0,
      subTotalOthers: 0,
      subTotalMileage: 0,
    });
    return pages;
  }

  let cursor = 0;
  let pageNumber = 1;
  while (cursor < sorted.length) {
    const maxRows = pageNumber === 1 ? PAGE_1_MAX_ROWS : PAGE_N_MAX_ROWS;
    const slice = sorted.slice(cursor, cursor + maxRows);
    const subTotalKm = round2(slice.reduce((acc, r) => acc + (Number(r.netKm) || 0), 0));
    const subTotalParking = round2(slice.reduce((acc, r) => acc + (Number(r.parking) || 0), 0));
    const subTotalOthers = round2(slice.reduce((acc, r) => acc + (Number(r.others) || 0), 0));
    const subTotalMileage = round2(
      slice.reduce((acc, r) => acc + round2((Number(r.netKm) || 0) * (Number(r.ratePerKm) || 0)), 0)
    );

    pages.push({
      pageNumber,
      rows: slice,
      maxRows,
      subTotalKm,
      subTotalParking,
      subTotalOthers,
      subTotalMileage,
    });

    cursor += maxRows;
    pageNumber += 1;
  }

  return pages;
}

export interface EntryValidationResult {
  errors: string[];
  warnings: string[];
}

/**
 * Validates a claim entry before save:
 * - Required fields (date, vehicle, from, to)
 * - Odometer To >= From
 * - No future dates
 * - Date within selected claim month (with optional billing-cycle overlap days at end of previous month)
 * - Amounts >= 0
 * - Duplicate entry warning (same date + route + km)
 * - Daily km limit warning
 */
export function validateClaimEntry(params: {
  date: string;
  claimMonthKey: string; // YYYY-MM
  vehicleId: string;
  fromLocation: string;
  toLocation: string;
  odometerFrom?: number | null;
  odometerTo?: number | null;
  netKm: number;
  ratePerKm: number;
  parking: number;
  others: number;
  bus: number;
  train: number;
  taxiAuto: number;
  existingEntries: ClaimEntry[];
  editingEntryId?: string;
  dailyKmLimit: number;
  allowBillingCycleOverlapDays?: number;
  todayIso?: string;
  isMonthLocked?: boolean;
}): EntryValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (params.isMonthLocked) {
    errors.push('This claim month is submitted/locked and cannot be edited.');
  }

  if (!params.date || !/^\d{4}-\d{2}-\d{2}$/.test(params.date)) {
    errors.push('Please enter a valid journey date.');
  } else {
    const today = params.todayIso || new Date().toISOString().slice(0, 10);
    if (params.date > today) {
      errors.push('Future journey dates are not allowed.');
    }

    // Check claim month window (exact month OR optional overlap from last N days of previous month)
    const [cy, cm] = params.claimMonthKey.split('-').map(Number);
    if (cy && cm) {
      const monthStart = new Date(cy, cm - 1, 1);
      const monthEnd = new Date(cy, cm, 0); // last day of claim month
      const overlap = params.allowBillingCycleOverlapDays ?? 5;
      const earliestAllowed = new Date(monthStart);
      earliestAllowed.setDate(earliestAllowed.getDate() - overlap);

      const entryDateObj = new Date(`${params.date}T00:00:00`);
      const startIso = toLocalIso(monthStart);
      const endIso = toLocalIso(monthEnd);
      const earliestIso = toLocalIso(earliestAllowed);

      if (params.date < earliestIso || params.date > endIso) {
        errors.push(
          `Date must fall within the selected claim month (${formatMonthLabel(params.claimMonthKey)}).`
        );
      } else if (params.date < startIso && entryDateObj >= earliestAllowed) {
        warnings.push(
          `Date ${formatDateDDMMYYYY(params.date)} falls in the previous month's billing-cycle overlap window for ${formatMonthLabel(params.claimMonthKey)}.`
        );
      }
    }
  }

  if (!params.vehicleId) {
    errors.push('Please select a vehicle.');
  }
  if (!params.fromLocation.trim()) {
    errors.push('Destination From is required.');
  }
  if (!params.toLocation.trim()) {
    errors.push('Destination To is required.');
  }

  if (
    params.odometerFrom != null &&
    params.odometerTo != null &&
    Number.isFinite(params.odometerFrom) &&
    Number.isFinite(params.odometerTo) &&
    params.odometerTo < params.odometerFrom
  ) {
    errors.push('Odometer To must be greater than or equal to Odometer From.');
  }

  const numericChecks: Array<[string, number]> = [
    ['Net kilometres', params.netKm],
    ['Rate per km', params.ratePerKm],
    ['Parking', params.parking],
    ['Other expenses', params.others],
    ['Bus', params.bus],
    ['Train', params.train],
    ['Taxi/Auto', params.taxiAuto],
  ];
  for (const [label, val] of numericChecks) {
    if (!Number.isFinite(val) || val < 0) {
      errors.push(`${label} cannot be negative.`);
    }
  }

  // Must have either km > 0 or some transport expense > 0
  const hasExpense =
    params.netKm > 0 ||
    params.parking > 0 ||
    params.others > 0 ||
    params.bus > 0 ||
    params.train > 0 ||
    params.taxiAuto > 0;
  if (!hasExpense) {
    errors.push('Enter Net kilometres or at least one transport expense amount.');
  }

  // Duplicate entry check (same date + route + km)
  const peers = params.existingEntries.filter((e) => e.id !== params.editingEntryId);
  const normFrom = normalizeLocationName(params.fromLocation);
  const normTo = normalizeLocationName(params.toLocation);
  const isDuplicate = peers.some(
    (e) =>
      e.date === params.date &&
      normalizeLocationName(e.fromLocation) === normFrom &&
      normalizeLocationName(e.toLocation) === normTo &&
      Math.abs(e.netKm - params.netKm) < 0.01
  );
  if (isDuplicate) {
    warnings.push(
      `Possible duplicate entry: an identical journey (${params.fromLocation} → ${params.toLocation}, ${params.netKm} km) already exists on ${formatDateDDMMYYYY(params.date)}.`
    );
  }

  // Daily km limit check
  if (params.dailyKmLimit > 0 && params.date) {
    const sameDayKm = peers
      .filter((e) => e.date === params.date)
      .reduce((sum, e) => sum + (Number(e.netKm) || 0), 0);
    const totalDayKm = round2(sameDayKm + (Number(params.netKm) || 0));
    if (totalDayKm > params.dailyKmLimit) {
      warnings.push(
        `Daily total (${formatKm(totalDayKm)} km) exceeds the configured daily limit of ${formatKm(params.dailyKmLimit)} km.`
      );
    }
  }

  return { errors, warnings };
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function toLocalIso(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function sanitizeInput(text: string, maxLen = 500): string {
  return text.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export interface MonthlyOverviewPoint {
  monthKey: string; // YYYY-MM
  shortLabel: string; // e.g. "Oct" or "Oct 26"
  fullLabel: string; // e.g. "October 2026"
  totalKm: number;
  totalAmount: number;
  mileageAmount: number;
  otherExpenses: number;
  trips: number;
}

export interface MonthlyOverviewResult {
  points: MonthlyOverviewPoint[];
  availableYears: string[];
  totalKm: number;
  totalAmount: number;
  totalTrips: number;
  activeMonths: number;
  peakMonth: MonthlyOverviewPoint | null;
}

/**
 * Extracts the canonical YYYY-MM claim month key for an entry,
 * preferring the claimMonthId suffix so billing-cycle overlap entries
 * stay attributed to their claim month.
 */
export function extractEntryMonthKey(entry: Pick<ClaimEntry, 'claimMonthId' | 'date'>): string {
  const suffix = entry.claimMonthId ? entry.claimMonthId.split('_').pop() || '' : '';
  if (/^\d{4}-\d{2}$/.test(suffix)) {
    return suffix;
  }
  if (entry.date && /^\d{4}-\d{2}/.test(entry.date)) {
    return entry.date.slice(0, 7);
  }
  return '';
}

/**
 * Aggregates total distance (km) and reimbursement amount (₹) per month
 * strictly for a single logged-in user.
 */
export function aggregateUserMonthlyOverview(params: {
  entries: ClaimEntry[];
  userId: string;
  year: string; // 4-digit year (e.g. "2026") or "all"
}): MonthlyOverviewResult {
  const { entries, userId, year } = params;
  const userEntries = entries.filter((e) => e.ownerId === userId);

  const yearSet = new Set<string>();
  const buckets = new Map<
    string,
    {
      totalKm: number;
      totalAmount: number;
      mileageAmount: number;
      otherExpenses: number;
      trips: number;
    }
  >();

  for (const e of userEntries) {
    const monthKey = extractEntryMonthKey(e);
    if (!monthKey) continue;
    const entryYear = monthKey.slice(0, 4);
    yearSet.add(entryYear);

    if (year !== 'all' && entryYear !== year) continue;

    const existing = buckets.get(monthKey) || {
      totalKm: 0,
      totalAmount: 0,
      mileageAmount: 0,
      otherExpenses: 0,
      trips: 0,
    };

    const km = Math.max(0, Number(e.netKm) || 0);
    const amount = Math.max(0, Number(e.totalAmount) || 0);
    const mileage =
      Number.isFinite(Number(e.mileageAmount)) && Number(e.mileageAmount) >= 0
        ? Number(e.mileageAmount)
        : round2(km * (Number(e.ratePerKm) || 0));
    const others =
      Math.max(0, Number(e.parking) || 0) +
      Math.max(0, Number(e.others) || 0) +
      Math.max(0, Number(e.bus) || 0) +
      Math.max(0, Number(e.train) || 0) +
      Math.max(0, Number(e.taxiAuto) || 0);

    existing.totalKm = round2(existing.totalKm + km);
    existing.totalAmount = round2(existing.totalAmount + amount);
    existing.mileageAmount = round2(existing.mileageAmount + mileage);
    existing.otherExpenses = round2(existing.otherExpenses + others);
    existing.trips += 1;

    buckets.set(monthKey, existing);
  }

  const availableYears = Array.from(yearSet).sort().reverse();

  let points: MonthlyOverviewPoint[] = [];
  if (year !== 'all' && /^\d{4}$/.test(year)) {
    points = Array.from({ length: 12 }, (_, idx) => {
      const mm = String(idx + 1).padStart(2, '0');
      const monthKey = `${year}-${mm}`;
      const b = buckets.get(monthKey);
      return {
        monthKey,
        shortLabel: MONTH_SHORT_NAMES[idx],
        fullLabel: formatMonthLabel(monthKey),
        totalKm: b ? b.totalKm : 0,
        totalAmount: b ? b.totalAmount : 0,
        mileageAmount: b ? b.mileageAmount : 0,
        otherExpenses: b ? b.otherExpenses : 0,
        trips: b ? b.trips : 0,
      };
    });
  } else {
    points = Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([monthKey, b]) => {
        const monthIdx = Math.max(0, Math.min(11, Number(monthKey.slice(5, 7)) - 1));
        return {
          monthKey,
          shortLabel: `${MONTH_SHORT_NAMES[monthIdx]} ${monthKey.slice(2, 4)}`,
          fullLabel: formatMonthLabel(monthKey),
          totalKm: b.totalKm,
          totalAmount: b.totalAmount,
          mileageAmount: b.mileageAmount,
          otherExpenses: b.otherExpenses,
          trips: b.trips,
        };
      });
  }

  let totalKm = 0;
  let totalAmount = 0;
  let totalTrips = 0;
  let activeMonths = 0;
  let peakMonth: MonthlyOverviewPoint | null = null;

  for (const p of points) {
    totalKm = round2(totalKm + p.totalKm);
    totalAmount = round2(totalAmount + p.totalAmount);
    totalTrips += p.trips;
    if (p.trips > 0) {
      activeMonths += 1;
      if (
        !peakMonth ||
        p.totalAmount > peakMonth.totalAmount ||
        (p.totalAmount === peakMonth.totalAmount && p.totalKm > peakMonth.totalKm)
      ) {
        peakMonth = p;
      }
    }
  }

  return {
    points,
    availableYears,
    totalKm,
    totalAmount,
    totalTrips,
    activeMonths,
    peakMonth,
  };
}

export type MonthlyTargetStatus = 'unset' | 'on_track' | 'approaching' | 'exceeded';

export interface MonthlyTargetProgress {
  status: MonthlyTargetStatus;
  spent: number;
  target: number | null;
  percentUsed: number;
  clampedPercent: number;
  remaining: number;
  overBy: number;
}

/**
 * Computes progress metrics against a user's optional monthly target spending limit.
 * - < 80% used  -> 'on_track'
 * - 80%..100%   -> 'approaching'
 * - > 100%      -> 'exceeded'
 */
export function calculateMonthlyTargetProgress(
  spentAmount: number,
  targetLimit: number | null | undefined
): MonthlyTargetProgress {
  const spent = round2(Math.max(0, Number(spentAmount) || 0));
  const validTarget =
    typeof targetLimit === 'number' && Number.isFinite(targetLimit) && targetLimit > 0
      ? round2(targetLimit)
      : null;

  if (validTarget === null) {
    return {
      status: 'unset',
      spent,
      target: null,
      percentUsed: 0,
      clampedPercent: 0,
      remaining: 0,
      overBy: 0,
    };
  }

  const percentUsed = round2((spent / validTarget) * 100);
  const clampedPercent = Math.min(100, Math.max(0, percentUsed));
  const diff = round2(validTarget - spent);
  const remaining = diff >= 0 ? diff : 0;
  const overBy = diff < 0 ? round2(Math.abs(diff)) : 0;

  let status: MonthlyTargetStatus = 'on_track';
  if (spent > validTarget) {
    status = 'exceeded';
  } else if (percentUsed >= 80) {
    status = 'approaching';
  }

  return {
    status,
    spent,
    target: validTarget,
    percentUsed,
    clampedPercent,
    remaining,
    overBy,
  };
}


