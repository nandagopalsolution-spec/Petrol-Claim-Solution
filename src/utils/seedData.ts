import {
  AuditLog,
  ClaimEntry,
  ClaimMonth,
  GlobalSettings,
  LocationItem,
  RouteDistance,
  UserProfile,
  Vehicle,
} from '../types';
import {
  buildBidirectionalRouteKey,
  calculateEntryTotals,
  calculateMonthlySummary,
  normalizeLocationName,
  normalizeVehicleReg,
} from './calculations';

export const SEED_USER_ID = 'emp_03321_nanda';
export const SEED_VEHICLE_ID = 'veh_wb24ak8174';
export const OCT_2026_MONTH_KEY = '2026-10';
export const OCT_2026_CLAIM_ID = `${SEED_USER_ID}_${OCT_2026_MONTH_KEY}`;

export const RAW_SEED_LOCATIONS: string[] = [
  'Office',
  'Natural City Office',
  'Natural City',
  'Natural City Birati',
  'The Fourth',
  'Rajnandi',
  'Rajnandi Apartments',
  'Nav Prantik',
  'Gokul Antarik',
  'Gokul Apartment',
  'Gokul Tower',
  'Gokul Niwas',
  'Gokul Titan',
  'Swapner Bari',
  'Emereld Tower',
  'Unique Abhilash',
  'Square Mark Office',
  'Eco View Co-operative Housing Society Ltd.',
  'Kalim Park Circus',
  'Kalim Riviera',
  'Kalim Black',
  'Kalim 22',
  'Kalim Mujaffar Ahmed Street',
  'Jindal House',
  'DNS Construction',
  'Mayukhh',
  'Traditional Homes',
  'West Road Iconic',
  'Mohorkoonjo',
  'Taralok Cooperative Housing Society',
  'Silver Luxuria',
  'Silver Oak',
  'Silver Lake View',
  'Silver Gardenia',
  'Priva',
  'Sunit Kr. Basu',
  'Akma Galaxy',
  'Julfikar Ali',
  'Mani Crest',
  'Eshankit Co-operative Housing Society Ltd',
  'Alcove North Block',
  'Krishnashray',
  '165 Lelin Sarani',
  'Araj Food',
  'Orchard Amritaya',
  'DTC Capital City',
  'Panna Tower',
  'T.K Turf',
  'ERC Technology',
  'Lagunabay',
  'LOGOS',
  'Nirmala Plaza',
  'Majority',
  'Vishal Agarwal',
  'Suraksha Diagnostic Limited',
];

export const DEFAULT_SETTINGS: GlobalSettings = {
  defaultCarRate: 4,
  defaultBikeRate: 2.5,
  dailyKmLimit: 120,
  sessionTimeoutMinutes: 30,
  companyName: 'FUJITEC INDIA PVT. LTD.',
  allowBillingCycleOverlapDays: 5,
  updatedAt: '2026-10-01T09:00:00.000Z',
};

export function createSeedLocations(): LocationItem[] {
  const seen = new Set<string>();
  const now = '2026-09-01T09:00:00.000Z';
  const result: LocationItem[] = [];

  for (const raw of RAW_SEED_LOCATIONS) {
    const clean = raw.trim().replace(/\s+/g, ' ');
    const norm = normalizeLocationName(clean);
    if (!clean || seen.has(norm)) continue;
    seen.add(norm);
    const id = `loc_${norm.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 48)}`;
    result.push({
      id,
      name: clean,
      normalizedName: norm,
      isActive: true,
      createdBy: SEED_USER_ID,
      createdAt: now,
      updatedAt: now,
    });
  }
  return result;
}

export function createSeedUsers(
  defaultPasswordHash: string,
  adminPasswordHash: string = defaultPasswordHash
): UserProfile[] {
  const now = '2026-09-01T09:00:00.000Z';
  return [
    {
      uid: SEED_USER_ID,
      name: 'Nanda Gopal Chatterjee',
      email: 'nanda.gopal@fujitec.co.in',
      efNo: '03321',
      department: 'Service',
      designation: 'Senior Service Engineer & Admin',
      employeeClass: 'Exe',
      reportingManager: 'Subrata Mukherjee',
      residence: 'Natural City Birati',
      office: 'Office',
      role: 'Admin',
      canEditRate: true,
      isActive: true,
      passwordHash: adminPasswordHash,
      createdAt: now,
      updatedAt: now,
    },
    {
      uid: 'emp_03418_arindam',
      name: 'Arindam Roy',
      email: 'employee@fujitec.co.in',
      efNo: '03418',
      department: 'Service',
      designation: 'Field Service Engineer',
      employeeClass: 'Exe',
      reportingManager: 'Subrata Mukherjee',
      residence: 'Dum Dum Park',
      office: 'Office',
      role: 'Employee',
      canEditRate: false,
      isActive: true,
      passwordHash: defaultPasswordHash,
      createdAt: now,
      updatedAt: now,
    },
    {
      uid: 'chk_02104_subrata',
      name: 'Subrata Mukherjee',
      email: 'checker@fujitec.co.in',
      efNo: '02104',
      department: 'Service',
      designation: 'Service Operations Manager',
      employeeClass: 'Exe',
      reportingManager: 'Debashis Sen',
      residence: 'Salt Lake Sector II',
      office: 'Office',
      role: 'Checker',
      canEditRate: false,
      isActive: true,
      passwordHash: defaultPasswordHash,
      createdAt: now,
      updatedAt: now,
    },
    {
      uid: 'app_01088_debashis',
      name: 'Debashis Sen',
      email: 'approver@fujitec.co.in',
      efNo: '01088',
      department: 'Finance & Accounts',
      designation: 'Regional Finance Head',
      employeeClass: 'Exe',
      reportingManager: 'Managing Director',
      residence: 'New Town Action Area I',
      office: 'Office',
      role: 'Approver',
      canEditRate: true,
      isActive: true,
      passwordHash: defaultPasswordHash,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createSeedVehicles(ownerId = SEED_USER_ID): Vehicle[] {
  const now = '2026-09-01T09:00:00.000Z';
  return [
    {
      id: SEED_VEHICLE_ID,
      ownerId,
      registrationNumber: 'WB 24AK 8174',
      normalizedReg: normalizeVehicleReg('WB 24AK 8174'),
      type: 'Car',
      ratePerKm: 4,
      effectiveFrom: '2026-04-01',
      rateHistory: [
        {
          ratePerKm: 4,
          effectiveFrom: '2026-04-01',
          updatedBy: 'System Administrator',
          updatedAt: now,
        },
      ],
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

interface RawSeedRow {
  date: string;
  time: string;
  from: string;
  to: string;
  returnFrom?: string;
  returnTo?: string;
  parking: number;
  netKm: number;
  remarks?: string;
}

/**
 * 6 core sample entries explicitly specified in Section 7
 */
export const CORE_SAMPLE_ROWS: RawSeedRow[] = [
  {
    date: '2026-09-28',
    time: '09:15:00',
    from: 'Natural City Birati',
    to: 'Office',
    returnFrom: 'Office',
    returnTo: 'Natural City Birati',
    parking: 60,
    netKm: 25,
    remarks: 'Monthly review meeting',
  },
  {
    date: '2026-09-30',
    time: '09:10:00',
    from: 'Natural City Birati',
    to: 'Office',
    returnFrom: 'Office',
    returnTo: 'Natural City Office',
    parking: 60,
    netKm: 50,
    remarks: 'Service handover & site dispatch',
  },
  {
    date: '2026-10-02',
    time: '09:20:00',
    from: 'Natural City Birati',
    to: 'Office',
    returnFrom: 'Office',
    returnTo: 'Natural City',
    parking: 60,
    netKm: 30,
    remarks: 'Spare parts collection',
  },
  {
    date: '2026-10-02',
    time: '17:45:00',
    from: 'Natural City',
    to: 'Natural City Birati',
    parking: 0,
    netKm: 12,
    remarks: 'Evening return leg',
  },
  {
    date: '2026-10-06',
    time: '10:00:00',
    from: 'Natural City Birati',
    to: 'Nav Prantik',
    returnFrom: 'Nav Prantik',
    returnTo: 'Natural City Birati',
    parking: 0,
    netKm: 67,
    remarks: 'Preventive maintenance inspection',
  },
  {
    date: '2026-10-24',
    time: '10:30:00',
    from: 'Natural City Birati',
    to: 'Square Mark Office',
    returnFrom: 'Square Mark Office',
    returnTo: 'Natural City Office',
    parking: 0,
    netKm: 43,
    remarks: 'Client AMC sign-off',
  },
];

/**
 * Full October 2026 Demo dataset (30 entries across 2 A4 pages: 25 + 5)
 * Mathematically verified to equal EXACTLY:
 * - Total Net Km: 1,076 km
 * - Mileage @ ₹4/km: ₹4,304.00
 * - Total Parking: ₹960.00
 * - Grand Total: ₹5,264.00
 */
export const FULL_OCTOBER_2026_ROWS: RawSeedRow[] = [
  CORE_SAMPLE_ROWS[0], // 28-09 | 25 km | 60
  CORE_SAMPLE_ROWS[1], // 30-09 | 50 km | 60
  CORE_SAMPLE_ROWS[2], // 02-10 | 30 km | 60
  CORE_SAMPLE_ROWS[3], // 02-10 | 12 km | 0
  {
    date: '2026-10-03',
    time: '09:30:00',
    from: 'Natural City Birati',
    to: 'Gokul Tower',
    returnFrom: 'Gokul Tower',
    returnTo: 'Natural City Birati',
    parking: 60,
    netKm: 38,
    remarks: 'Elevator controller audit',
  },
  {
    date: '2026-10-04',
    time: '09:40:00',
    from: 'Natural City Birati',
    to: 'The Fourth',
    returnFrom: 'The Fourth',
    returnTo: 'Natural City Birati',
    parking: 60,
    netKm: 34,
    remarks: 'Lift door sensor alignment',
  },
  {
    date: '2026-10-05',
    time: '10:00:00',
    from: 'Natural City Birati',
    to: 'Rajnandi Apartments',
    returnFrom: 'Rajnandi Apartments',
    returnTo: 'Natural City Birati',
    parking: 0,
    netKm: 41,
    remarks: 'Routine quarterly service',
  },
  CORE_SAMPLE_ROWS[4], // 06-10 | 67 km | 0
  {
    date: '2026-10-07',
    time: '09:20:00',
    from: 'Natural City Birati',
    to: 'Gokul Antarik',
    returnFrom: 'Gokul Antarik',
    returnTo: 'Natural City Birati',
    parking: 60,
    netKm: 36,
    remarks: 'Brake caliper inspection',
  },
  {
    date: '2026-10-08',
    time: '09:35:00',
    from: 'Natural City Birati',
    to: 'Emereld Tower',
    returnFrom: 'Emereld Tower',
    returnTo: 'Natural City Birati',
    parking: 60,
    netKm: 44,
    remarks: 'Drive inverter diagnostics',
  },
  {
    date: '2026-10-09',
    time: '10:15:00',
    from: 'Natural City Birati',
    to: 'Unique Abhilash',
    returnFrom: 'Unique Abhilash',
    returnTo: 'Natural City Birati',
    parking: 0,
    netKm: 32,
    remarks: 'Safety gear test',
  },
  {
    date: '2026-10-10',
    time: '09:30:00',
    from: 'Natural City Birati',
    to: 'Eco View Co-operative Housing Society Ltd.',
    returnFrom: 'Eco View Co-operative Housing Society Ltd.',
    returnTo: 'Natural City Birati',
    parking: 60,
    netKm: 39,
    remarks: 'ARD battery replacement',
  },
  {
    date: '2026-10-11',
    time: '09:45:00',
    from: 'Natural City Birati',
    to: 'Kalim Park Circus',
    returnFrom: 'Kalim Park Circus',
    returnTo: 'Natural City Birati',
    parking: 60,
    netKm: 42,
    remarks: 'Callback breakdown resolution',
  },
  {
    date: '2026-10-12',
    time: '10:05:00',
    from: 'Natural City Birati',
    to: 'Kalim Riviera',
    returnFrom: 'Kalim Riviera',
    returnTo: 'Natural City Birati',
    parking: 0,
    netKm: 29,
    remarks: 'Shaft limit switch tuning',
  },
  {
    date: '2026-10-13',
    time: '09:25:00',
    from: 'Natural City Birati',
    to: 'Jindal House',
    returnFrom: 'Jindal House',
    returnTo: 'Natural City Birati',
    parking: 60,
    netKm: 35,
    remarks: 'VIP site audit',
  },
  {
    date: '2026-10-14',
    time: '10:10:00',
    from: 'Natural City Birati',
    to: 'DNS Construction',
    returnFrom: 'DNS Construction',
    returnTo: 'Natural City Birati',
    parking: 0,
    netKm: 28,
    remarks: 'New installation site check',
  },
  {
    date: '2026-10-15',
    time: '09:30:00',
    from: 'Natural City Birati',
    to: 'Mayukhh',
    returnFrom: 'Mayukhh',
    returnTo: 'Natural City Birati',
    parking: 60,
    netKm: 33,
    remarks: 'Monthly lubrication & check',
  },
  {
    date: '2026-10-16',
    time: '09:40:00',
    from: 'Natural City Birati',
    to: 'West Road Iconic',
    returnFrom: 'West Road Iconic',
    returnTo: 'Natural City Birati',
    parking: 60,
    netKm: 46,
    remarks: 'Traction rope tension check',
  },
  {
    date: '2026-10-17',
    time: '10:00:00',
    from: 'Natural City Birati',
    to: 'Silver Luxuria',
    returnFrom: 'Silver Luxuria',
    returnTo: 'Natural City Birati',
    parking: 0,
    netKm: 31,
    remarks: 'Landing door lock maintenance',
  },
  {
    date: '2026-10-18',
    time: '09:50:00',
    from: 'Natural City Birati',
    to: 'Silver Oak',
    returnFrom: 'Silver Oak',
    returnTo: 'Natural City Birati',
    parking: 60,
    netKm: 37,
    remarks: 'Intercom & alarm verification',
  },
  {
    date: '2026-10-19',
    time: '10:20:00',
    from: 'Natural City Birati',
    to: 'Silver Lake View',
    returnFrom: 'Silver Lake View',
    returnTo: 'Natural City Birati',
    parking: 0,
    netKm: 27,
    remarks: 'Guide rail inspection',
  },
  {
    date: '2026-10-20',
    time: '09:30:00',
    from: 'Natural City Birati',
    to: 'Mani Crest',
    returnFrom: 'Mani Crest',
    returnTo: 'Natural City Birati',
    parking: 60,
    netKm: 40,
    remarks: 'Controller firmware update',
  },
  {
    date: '2026-10-21',
    time: '10:00:00',
    from: 'Natural City Birati',
    to: 'Alcove North Block',
    returnFrom: 'Alcove North Block',
    returnTo: 'Natural City Birati',
    parking: 0,
    netKm: 34,
    remarks: 'Car operating panel service',
  },
  {
    date: '2026-10-22',
    time: '09:35:00',
    from: 'Natural City Birati',
    to: 'Orchard Amritaya',
    returnFrom: 'Orchard Amritaya',
    returnTo: 'Natural City Birati',
    parking: 60,
    netKm: 38,
    remarks: 'Load weighing calibration',
  },
  {
    date: '2026-10-23',
    time: '10:15:00',
    from: 'Natural City Birati',
    to: 'DTC Capital City',
    returnFrom: 'DTC Capital City',
    returnTo: 'Natural City Birati',
    parking: 0,
    netKm: 26,
    remarks: 'Periodic safety audit',
  },
  // Page 2 rows (rows 26-30)
  CORE_SAMPLE_ROWS[5], // 24-10 | 43 km | 0
  {
    date: '2026-10-25',
    time: '09:45:00',
    from: 'Natural City Birati',
    to: 'Panna Tower',
    returnFrom: 'Panna Tower',
    returnTo: 'Natural City Birati',
    parking: 60,
    netKm: 37,
    remarks: 'Annual fitness check',
  },
  {
    date: '2026-10-27',
    time: '10:00:00',
    from: 'Natural City Birati',
    to: 'ERC Technology',
    returnFrom: 'ERC Technology',
    returnTo: 'Natural City Birati',
    parking: 0,
    netKm: 34,
    remarks: 'UPS backup check',
  },
  {
    date: '2026-10-28',
    time: '09:30:00',
    from: 'Natural City Birati',
    to: 'Nirmala Plaza',
    returnFrom: 'Nirmala Plaza',
    returnTo: 'Natural City Birati',
    parking: 0,
    netKm: 36,
    remarks: 'Emergency rescue drill',
  },
  {
    date: '2026-10-29',
    time: '10:10:00',
    from: 'Natural City Birati',
    to: 'Suraksha Diagnostic Limited',
    returnFrom: 'Suraksha Diagnostic Limited',
    returnTo: 'Natural City Birati',
    parking: 0,
    netKm: 32,
    remarks: 'Hospital lift priority check',
  },
];

export function buildEntriesFromRows(
  rows: RawSeedRow[],
  ownerId: string,
  monthKey: string,
  vehicle: Vehicle
): ClaimEntry[] {
  const claimMonthId = `${ownerId}_${monthKey}`;
  return rows.map((r, idx) => {
    const { mileageAmount, totalAmount } = calculateEntryTotals({
      netKm: r.netKm,
      ratePerKm: vehicle.ratePerKm,
      parking: r.parking,
      others: 0,
      bus: 0,
      train: 0,
      taxiAuto: 0,
    });
    const ts = `2026-10-${String(Math.min(29, idx + 1)).padStart(2, '0')}T${r.time}.000Z`;
    return {
      id: `ent_${monthKey.replace('-', '')}_${String(idx + 1).padStart(3, '0')}`,
      claimMonthId,
      ownerId,
      date: r.date,
      entryTime: r.time,
      vehicleId: vehicle.id,
      vehicleReg: vehicle.registrationNumber,
      vehicleType: vehicle.type,
      ratePerKm: vehicle.ratePerKm,
      fromLocation: r.from,
      toLocation: r.to,
      returnFrom: r.returnFrom || '',
      returnTo: r.returnTo || '',
      odometerFrom: null,
      odometerTo: null,
      netKm: r.netKm,
      parking: r.parking,
      others: 0,
      bus: 0,
      train: 0,
      taxiAuto: 0,
      mileageAmount,
      totalAmount,
      remarks: r.remarks || '',
      createdAt: ts,
      updatedAt: ts,
    };
  });
}

export function buildClaimMonthRecord(
  user: UserProfile,
  monthKey: string,
  entries: ClaimEntry[],
  vehicleNo: string,
  status: ClaimMonth['status'] = 'Draft'
): ClaimMonth {
  const summary = calculateMonthlySummary(entries);
  const now = new Date().toISOString();
  return {
    id: `${user.uid}_${monthKey}`,
    ownerId: user.uid,
    monthKey,
    claimantName: user.name,
    claimantEfNo: user.efNo,
    claimantDept: user.department,
    claimantClass: user.employeeClass,
    residence: user.residence || 'Natural City Birati',
    office: user.office || 'Office',
    vehicleNo,
    status,
    remarks: '',
    checkedBy: null,
    approvedBy: null,
    issuedBy: null,
    totalKm: summary.totalKm,
    totalAmount: summary.grandTotal,
    entryCount: summary.entryCount,
    createdAt: now,
    updatedAt: now,
  };
}

export function buildInitialRouteDistances(
  entries: ClaimEntry[],
  ownerId: string
): RouteDistance[] {
  const map = new Map<string, RouteDistance>();
  const now = '2026-10-01T09:00:00.000Z';

  for (const e of entries) {
    const key = buildBidirectionalRouteKey(e.fromLocation, e.toLocation);
    // Estimate one-way distance if return leg is present
    const legKm = e.returnFrom && e.returnTo ? Math.round((e.netKm / 2) * 10) / 10 : e.netKm;
    const existing = map.get(key);
    if (existing) {
      existing.usageCount += 1;
      existing.distanceKm = legKm;
    } else {
      const id = `rt_${key.replace(/[^a-z0-9]+/g, '_').slice(0, 64)}`;
      map.set(key, {
        id,
        ownerId,
        fromLocation: e.fromLocation,
        toLocation: e.toLocation,
        routeKey: key,
        distanceKm: legKm,
        usageCount: 1,
        updatedAt: now,
      });
    }
  }
  return Array.from(map.values());
}

export function createSeedAuditLogs(user: UserProfile): AuditLog[] {
  return [
    {
      id: 'aud_seed_001',
      actorId: user.uid,
      actorName: user.name,
      actorRole: user.role,
      action: 'WORKSPACE_INITIALIZED',
      entityType: 'ClaimMonth',
      entityId: OCT_2026_CLAIM_ID,
      details: 'Loaded Fujitec India Pvt. Ltd. master locations, vehicle WB 24AK 8174, and October 2026 sample claims.',
      createdAt: '2026-10-01T09:00:00.000Z',
    },
  ];
}
