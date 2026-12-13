export type UserRole = 'Employee' | 'Checker' | 'Approver' | 'Admin';
export type EmployeeClass = 'Exe' | 'Gen';
export type VehicleType = 'Car' | 'Motor Cycle';
export type ClaimStatus = 'Draft' | 'Submitted' | 'Checked' | 'Approved' | 'Issued' | 'Rejected';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  efNo: string;
  department: string;
  designation: string;
  employeeClass: EmployeeClass;
  reportingManager: string;
  residence: string;
  office: string;
  role: UserRole;
  canEditRate: boolean;
  isActive: boolean;
  signatureDataUrl?: string;
  monthlyTargetLimit?: number | null;
  passwordHash?: string; // Stored only in localStorage fallback mode, never in Firestore
  createdAt: string;
  updatedAt: string;
}

export interface VehicleRateHistory {
  ratePerKm: number;
  effectiveFrom: string; // YYYY-MM-DD
  updatedBy: string;
  updatedAt: string;
}

export interface Vehicle {
  id: string;
  ownerId: string;
  registrationNumber: string;
  normalizedReg: string;
  type: VehicleType;
  ratePerKm: number;
  effectiveFrom: string; // YYYY-MM-DD
  rateHistory: VehicleRateHistory[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LocationItem {
  id: string;
  name: string;
  normalizedName: string;
  address?: string;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface RouteDistance {
  id: string;
  ownerId: string;
  fromLocation: string;
  toLocation: string;
  routeKey: string; // Canonical sorted pair key for bidirectional matching
  distanceKm: number;
  usageCount: number;
  updatedAt: string;
}

export interface SignOffRecord {
  uid: string;
  name: string;
  role: UserRole;
  signedAt: string;
  remarks?: string;
}

export interface ClaimMonth {
  id: string; // {ownerId}_{YYYY-MM}
  ownerId: string;
  monthKey: string; // YYYY-MM
  claimantName: string;
  claimantEfNo: string;
  claimantDept: string;
  claimantClass: EmployeeClass;
  residence: string;
  office: string;
  vehicleNo: string;
  status: ClaimStatus;
  remarks?: string;
  checkedBy?: SignOffRecord | null;
  approvedBy?: SignOffRecord | null;
  issuedBy?: SignOffRecord | null;
  totalKm: number;
  totalAmount: number;
  entryCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ClaimEntry {
  id: string;
  claimMonthId: string;
  ownerId: string;
  date: string; // YYYY-MM-DD
  entryTime: string; // HH:mm:ss for tie-breaking sort on same date
  vehicleId: string;
  vehicleReg: string;
  vehicleType: VehicleType;
  ratePerKm: number; // Snapshot of rate used at entry time
  fromLocation: string;
  toLocation: string;
  returnFrom?: string;
  returnTo?: string;
  odometerFrom?: number | null;
  odometerTo?: number | null;
  netKm: number;
  parking: number;
  others: number;
  bus: number;
  train: number;
  taxiAuto: number;
  mileageAmount: number;
  totalAmount: number;
  remarks?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GlobalSettings {
  defaultCarRate: number;
  defaultBikeRate: number;
  dailyKmLimit: number;
  sessionTimeoutMinutes: number;
  companyName: string;
  allowBillingCycleOverlapDays: number;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType: 'ClaimMonth' | 'ClaimEntry' | 'Vehicle' | 'Location' | 'RouteDistance' | 'User' | 'Settings' | 'Auth';
  entityId: string;
  details: string;
  createdAt: string;
}

export type NotificationCategory =
  | 'approved'
  | 'rejected'
  | 'returned'
  | 'checked'
  | 'issued'
  | 'submitted'
  | 'system';

export interface AppNotification {
  id: string;
  recipientUid: string;
  recipientRole?: UserRole;
  category: NotificationCategory;
  title: string;
  message: string;
  remarks?: string;
  claimMonthId?: string;
  monthKey?: string;
  claimAmount?: number;
  actorName?: string;
  type: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
  createdAt: string;
}

export interface MonthlySummary {
  totalKm: number;
  mileageAmount: number;
  busTotal: number;
  trainTotal: number;
  taxiAutoTotal: number;
  parkingTotal: number;
  othersTotal: number;
  grandTotal: number;
  entryCount: number;
  effectiveRate: number;
}

export interface PaginatedClaimPage {
  pageNumber: number;
  rows: ClaimEntry[];
  maxRows: number;
  subTotalKm: number;
  subTotalParking: number;
  subTotalOthers: number;
  subTotalMileage: number;
}

export interface WorkspaceBackup {
  version: string;
  exportedAt: string;
  users: UserProfile[];
  vehicles: Vehicle[];
  locations: LocationItem[];
  routeDistances: RouteDistance[];
  claimMonths: ClaimMonth[];
  entries: ClaimEntry[];
  settings: GlobalSettings;
  auditLogs: AuditLog[];
}
