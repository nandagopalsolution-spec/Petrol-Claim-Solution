import { describe, it, expect } from 'vitest';
import {
  aggregateUserMonthlyOverview,
  buildBidirectionalRouteKey,
  calculateEntryTotals,
  calculateMonthlySummary,
  calculateMonthlyTargetProgress,
  calculateNetKm,
  formatDateDDMMYYYY,
  formatINR,
  lookupRouteDistance,
  normalizeLocationName,
  normalizeVehicleReg,
  paginateEntriesForPrint,
  sortEntriesChronologically,
  validateClaimEntry,
} from './calculations';
import {
  buildEntriesFromRows,
  createSeedLocations,
  createSeedVehicles,
  FULL_OCTOBER_2026_ROWS,
  OCT_2026_MONTH_KEY,
  SEED_USER_ID,
} from './seedData';

describe('Fujitec Petrol Claim — Calculation & Acceptance Test Suite', () => {
  it('ACCEPTANCE TEST: Full October 2026 demo equals exactly 1,076 km × ₹4 = ₹4,304 + ₹960 parking = ₹5,264', () => {
    const vehicle = createSeedVehicles()[0];
    expect(vehicle.registrationNumber).toBe('WB 24AK 8174');
    expect(vehicle.type).toBe('Car');
    expect(vehicle.ratePerKm).toBe(4);

    const entries = buildEntriesFromRows(
      FULL_OCTOBER_2026_ROWS,
      SEED_USER_ID,
      OCT_2026_MONTH_KEY,
      vehicle
    );

    const summary = calculateMonthlySummary(entries, vehicle.ratePerKm);
    expect(summary.totalKm).toBe(1076);
    expect(summary.mileageAmount).toBe(4304);
    expect(summary.parkingTotal).toBe(960);
    expect(summary.busTotal).toBe(0);
    expect(summary.trainTotal).toBe(0);
    expect(summary.taxiAutoTotal).toBe(0);
    expect(summary.othersTotal).toBe(0);
    expect(summary.grandTotal).toBe(5264);
    expect(formatINR(summary.grandTotal)).toBe('₹5,264.00');
  });

  it('Paginates October 2026 demo into Page 1 (25 rows) and Page 2 (5 rows) with exact Sub Totals', () => {
    const vehicle = createSeedVehicles()[0];
    const entries = buildEntriesFromRows(
      FULL_OCTOBER_2026_ROWS,
      SEED_USER_ID,
      OCT_2026_MONTH_KEY,
      vehicle
    );
    const pages = paginateEntriesForPrint(entries);
    expect(pages.length).toBe(2);
    expect(pages[0].rows.length).toBe(25);
    expect(pages[0].maxRows).toBe(25);
    expect(pages[1].rows.length).toBe(5);
    expect(pages[1].maxRows).toBe(38);
    expect(pages[0].subTotalKm + pages[1].subTotalKm).toBe(1076);
    expect(pages[0].subTotalParking + pages[1].subTotalParking).toBe(960);
  });

  it('Calculates Net Km with priority: Odometer diff -> Manual -> Route Master', () => {
    expect(
      calculateNetKm({
        odometerFrom: 12400,
        odometerTo: 12455,
        manualNetKm: 10,
        routeMasterOutboundKm: 20,
      })
    ).toBe(55);

    expect(
      calculateNetKm({
        odometerFrom: null,
        odometerTo: null,
        manualNetKm: 42,
        routeMasterOutboundKm: 20,
      })
    ).toBe(42);

    expect(
      calculateNetKm({
        odometerFrom: null,
        odometerTo: null,
        manualNetKm: null,
        routeMasterOutboundKm: 18,
        routeMasterReturnKm: 18,
        hasReturnJourney: true,
      })
    ).toBe(36);
  });

  it('Computes single entry totals including Bus, Train, Taxi/Auto, Parking, and Others', () => {
    const result = calculateEntryTotals({
      netKm: 50,
      ratePerKm: 4,
      parking: 60,
      others: 25,
      bus: 40,
      train: 30,
      taxiAuto: 110,
    });
    expect(result.mileageAmount).toBe(200);
    expect(result.totalAmount).toBe(465);
  });

  it('Matches Route Distance Master bidirectionally regardless of case or extra spaces', () => {
    const keyAB = buildBidirectionalRouteKey('Natural City Birati', 'Office');
    const keyBA = buildBidirectionalRouteKey('  office ', 'natural   city birati');
    expect(keyAB).toBe(keyBA);

    const km = lookupRouteDistance('OFFICE', 'Natural City Birati', [
      {
        id: 'rt_1',
        ownerId: SEED_USER_ID,
        fromLocation: 'Natural City Birati',
        toLocation: 'Office',
        routeKey: keyAB,
        distanceKm: 12.5,
        usageCount: 3,
        updatedAt: '2026-10-01T00:00:00Z',
      },
    ]);
    expect(km).toBe(12.5);
  });

  it('Enforces validations: odometer To >= From, no future date, claim month bounds, duplicate & daily km warnings', () => {
    const vehicle = createSeedVehicles()[0];
    const existing = buildEntriesFromRows(
      FULL_OCTOBER_2026_ROWS.slice(0, 4),
      SEED_USER_ID,
      OCT_2026_MONTH_KEY,
      vehicle
    );

    // Invalid odometer + future date
    const invalid = validateClaimEntry({
      date: '2026-11-30',
      claimMonthKey: '2026-10',
      vehicleId: vehicle.id,
      fromLocation: 'Office',
      toLocation: 'The Fourth',
      odometerFrom: 500,
      odometerTo: 450,
      netKm: 10,
      ratePerKm: 4,
      parking: -5,
      others: 0,
      bus: 0,
      train: 0,
      taxiAuto: 0,
      existingEntries: existing,
      dailyKmLimit: 120,
      todayIso: '2026-10-31',
    });
    expect(invalid.errors.length).toBeGreaterThanOrEqual(3);

    // Duplicate + daily km limit warning
    const warned = validateClaimEntry({
      date: '2026-10-02',
      claimMonthKey: '2026-10',
      vehicleId: vehicle.id,
      fromLocation: 'Natural City Birati',
      toLocation: 'Office',
      netKm: 30,
      ratePerKm: 4,
      parking: 60,
      others: 0,
      bus: 0,
      train: 0,
      taxiAuto: 0,
      existingEntries: existing,
      dailyKmLimit: 50,
      todayIso: '2026-10-31',
    });
    expect(warned.errors.length).toBe(0);
    expect(warned.warnings.some((w) => w.includes('duplicate'))).toBe(true);
    expect(warned.warnings.some((w) => w.includes('daily limit'))).toBe(true);
  });

  it('Formats dates as DD-MM-YYYY and normalizes unique registrations & locations', () => {
    expect(formatDateDDMMYYYY('2026-10-06')).toBe('06-10-2026');
    expect(normalizeVehicleReg(' wb 24ak-8174 ')).toBe('WB24AK8174');
    expect(normalizeLocationName('  Natural   City  ')).toBe('natural city');
    const locs = createSeedLocations();
    expect(locs.length).toBeGreaterThanOrEqual(50);
    const uniqueNames = new Set(locs.map((l) => l.normalizedName));
    expect(uniqueNames.size).toBe(locs.length);
  });

  it('Sorts multiple entries on the same date chronologically by date then entryTime', () => {
    const vehicle = createSeedVehicles()[0];
    const entries = buildEntriesFromRows(
      [FULL_OCTOBER_2026_ROWS[3], FULL_OCTOBER_2026_ROWS[2], FULL_OCTOBER_2026_ROWS[0]],
      SEED_USER_ID,
      OCT_2026_MONTH_KEY,
      vehicle
    );
    const sorted = sortEntriesChronologically(entries);
    expect(sorted[0].date).toBe('2026-09-28');
    expect(sorted[1].entryTime).toBe('09:20:00');
    expect(sorted[2].entryTime).toBe('17:45:00');
  });

  it('Aggregates Monthly Overview strictly for the logged-in user across 12 months and all recorded months', () => {
    const vehicle = createSeedVehicles()[0];
    const octEntries = buildEntriesFromRows(
      FULL_OCTOBER_2026_ROWS,
      SEED_USER_ID,
      OCT_2026_MONTH_KEY,
      vehicle
    );
    const otherUserEntry = {
      ...octEntries[0],
      id: 'entry_other_user',
      ownerId: 'uid_someone_else',
      claimMonthId: 'uid_someone_else_2026-10',
      netKm: 999,
      totalAmount: 9999,
    };
    const novEntry = {
      ...octEntries[0],
      id: 'entry_nov_user',
      ownerId: SEED_USER_ID,
      claimMonthId: `${SEED_USER_ID}_2026-11`,
      date: '2026-11-05',
      netKm: 40,
      mileageAmount: 160,
      parking: 20,
      others: 0,
      bus: 0,
      train: 0,
      taxiAuto: 0,
      totalAmount: 180,
    };

    const yearResult = aggregateUserMonthlyOverview({
      entries: [...octEntries, otherUserEntry, novEntry],
      userId: SEED_USER_ID,
      year: '2026',
    });

    expect(yearResult.points.length).toBe(12);
    expect(yearResult.activeMonths).toBe(2);
    // October 2026 includes the 28-09-2026 overlap entry via claimMonthId
    const octPoint = yearResult.points.find((p) => p.monthKey === '2026-10');
    const novPoint = yearResult.points.find((p) => p.monthKey === '2026-11');
    expect(octPoint?.totalKm).toBe(1076);
    expect(octPoint?.totalAmount).toBe(5264);
    expect(novPoint?.totalKm).toBe(40);
    expect(novPoint?.totalAmount).toBe(180);
    expect(yearResult.totalKm).toBe(1116);
    expect(yearResult.totalAmount).toBe(5444);
    expect(yearResult.peakMonth?.monthKey).toBe('2026-10');

    const allResult = aggregateUserMonthlyOverview({
      entries: [...octEntries, otherUserEntry, novEntry],
      userId: SEED_USER_ID,
      year: 'all',
    });
    expect(allResult.points.length).toBe(2);
    expect(allResult.points.map((p) => p.monthKey)).toEqual(['2026-10', '2026-11']);
  });

  it('Computes monthly target spending progress states accurately (unset, on_track, approaching, exceeded)', () => {
    const unset = calculateMonthlyTargetProgress(5264, null);
    expect(unset.status).toBe('unset');
    expect(unset.target).toBeNull();

    const onTrack = calculateMonthlyTargetProgress(5264, 8000);
    expect(onTrack.status).toBe('on_track');
    expect(onTrack.percentUsed).toBe(65.8);
    expect(onTrack.remaining).toBe(2736);
    expect(onTrack.overBy).toBe(0);

    const approaching = calculateMonthlyTargetProgress(5264, 6000);
    expect(approaching.status).toBe('approaching');
    expect(approaching.percentUsed).toBe(87.73);
    expect(approaching.remaining).toBe(736);

    const exceeded = calculateMonthlyTargetProgress(5264, 5000);
    expect(exceeded.status).toBe('exceeded');
    expect(exceeded.percentUsed).toBe(105.28);
    expect(exceeded.clampedPercent).toBe(100);
    expect(exceeded.remaining).toBe(0);
    expect(exceeded.overBy).toBe(264);
  });
});


