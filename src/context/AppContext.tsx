import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AppNotification,
  AuditLog,
  ClaimEntry,
  ClaimMonth,
  ClaimStatus,
  GlobalSettings,
  LocationItem,
  NotificationCategory,
  RouteDistance,
  SignOffRecord,
  UserProfile,
  UserRole,
  Vehicle,
  VehicleType,
  WorkspaceBackup,
} from '../types';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from '../services/firebase';
import {
  buildBidirectionalRouteKey,
  calculateEntryTotals,
  calculateMonthlySummary,
  formatMonthLabel,
  normalizeLocationName,
  normalizeVehicleReg,
  round2,
  sanitizeInput,
  sortEntriesChronologically,
} from '../utils/calculations';
import {
  buildClaimMonthRecord,
  buildEntriesFromRows,
  buildInitialRouteDistances,
  CORE_SAMPLE_ROWS,
  createSeedAuditLogs,
  createSeedLocations,
  createSeedUsers,
  createSeedVehicles,
  DEFAULT_SETTINGS,
  FULL_OCTOBER_2026_ROWS,
  OCT_2026_MONTH_KEY,
  SEED_USER_ID,
} from '../utils/seedData';
import { hashPassword, verifyPassword } from '../utils/crypto';
import { ImportedExcelRow } from '../utils/excelExport';
import { useSessionTimeout } from '../hooks/useSessionTimeout';

const STORAGE_KEY = 'fujitec_petrol_claim_workspace_v1';
const SESSION_KEY = 'fujitec_petrol_claim_session_uid';
const THEME_KEY = 'fujitec_petrol_claim_theme';
const ADMIN_MIGRATION_KEY = 'fujitec_admin_nanda_migrated_v1';
const DEFAULT_DEMO_PASSWORD = 'Fujitec@2026';
const ADMIN_DEFAULT_EMAIL = 'nanda.gopal@fujitec.co.in';
const ADMIN_DEFAULT_PASSWORD = 'Admin@123';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  type: 'success' | 'error' | 'warning' | 'info';
}

interface WorkspaceState {
  users: UserProfile[];
  vehicles: Vehicle[];
  locations: LocationItem[];
  routeDistances: RouteDistance[];
  claimMonths: ClaimMonth[];
  entries: ClaimEntry[];
  settings: GlobalSettings;
  auditLogs: AuditLog[];
  notifications: AppNotification[];
}

interface AppContextValue {
  isReady: boolean;
  isCloudMode: boolean;
  currentUser: UserProfile | null;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  selectedMonthKey: string;
  setSelectedMonthKey: (monthKey: string) => void;
  users: UserProfile[];
  vehicles: Vehicle[];
  locations: LocationItem[];
  routeDistances: RouteDistance[];
  claimMonths: ClaimMonth[];
  entries: ClaimEntry[];
  settings: GlobalSettings;
  auditLogs: AuditLog[];
  notifications: AppNotification[];
  userNotifications: AppNotification[];
  unreadNotificationCount: number;
  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  markNotificationRead: (id: string) => Promise<void>;
  toggleNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  clearReadNotifications: () => Promise<void>;

  // Auth
  loginWithEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  loginWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; message: string }>;

  // Claims
  getOrCreateClaimMonth: (monthKey: string, ownerId?: string) => ClaimMonth;
  getEntriesForMonth: (monthKey: string, ownerId?: string) => ClaimEntry[];
  saveClaimEntry: (
    entry: Omit<ClaimEntry, 'id' | 'claimMonthId' | 'ownerId' | 'mileageAmount' | 'totalAmount' | 'createdAt' | 'updatedAt'> & { id?: string },
    monthKey: string
  ) => Promise<ClaimEntry>;
  deleteClaimEntry: (entryId: string) => Promise<void>;
  duplicateClaimEntry: (entryId: string) => Promise<ClaimEntry | null>;
  loadFullOctoberDemo: () => Promise<void>;
  importExcelEntries: (rows: ImportedExcelRow[], monthKey: string, vehicleId: string) => Promise<number>;
  submitClaimMonth: (monthKey: string, remarks?: string) => Promise<void>;
  reviewClaimMonth: (
    claimMonthId: string,
    targetStatus: ClaimStatus,
    remarks: string,
    decisionKind?: 'returned' | 'rejected'
  ) => Promise<void>;
  adminSetMonthStatus: (claimMonthId: string, status: ClaimStatus, remarks?: string) => Promise<void>;

  // Vehicles
  addVehicle: (data: {
    registrationNumber: string;
    type: VehicleType;
    ratePerKm: number;
    effectiveFrom: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateVehicle: (
    id: string,
    data: {
      registrationNumber: string;
      type: VehicleType;
      ratePerKm: number;
      effectiveFrom: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  toggleVehicleActive: (id: string) => Promise<void>;

  // Locations
  addLocation: (name: string, address?: string) => Promise<{ ok: boolean; location?: LocationItem; error?: string }>;
  updateLocation: (id: string, name: string, address?: string) => Promise<{ ok: boolean; error?: string }>;
  toggleLocationActive: (id: string) => Promise<void>;
  mergeLocations: (sourceId: string, targetId: string) => Promise<{ ok: boolean; updatedCount: number; error?: string }>;
  bulkImportLocations: (rawLines: string) => Promise<{ added: number; skipped: number }>;

  // Route Distances
  upsertRouteDistance: (from: string, to: string, distanceKm: number) => Promise<void>;
  deleteRouteDistance: (id: string) => Promise<void>;

  // Profile & Admin
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  updateMonthlyTargetLimit: (limit: number | null) => Promise<void>;
  changePassword: (currentPwd: string, newPwd: string) => Promise<{ ok: boolean; error?: string }>;
  adminUpsertUser: (
    user: Partial<UserProfile> & { email: string; name: string; efNo: string; role: UserRole },
    newPassword?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  adminToggleUserActive: (uid: string) => Promise<void>;
  adminResetUserPassword: (uid: string, newPwd: string) => Promise<void>;
  updateGlobalSettings: (updates: Partial<GlobalSettings>) => Promise<void>;
  exportBackupData: () => WorkspaceBackup;
  importBackupData: (backup: WorkspaceBackup) => Promise<{ ok: boolean; error?: string }>;
}

const AppContext = createContext<AppContextValue | null>(null);

function genId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function tsToIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

async function createDefaultWorkspace(): Promise<WorkspaceState> {
  const defaultHash = await hashPassword(DEFAULT_DEMO_PASSWORD);
  const adminHash = await hashPassword(ADMIN_DEFAULT_PASSWORD);
  const users = createSeedUsers(defaultHash, adminHash);
  const nanda = users[0];
  const vehicles = createSeedVehicles(nanda.uid);
  const locations = createSeedLocations();
  const sampleEntries = buildEntriesFromRows(CORE_SAMPLE_ROWS, nanda.uid, OCT_2026_MONTH_KEY, vehicles[0]);
  const octMonth = buildClaimMonthRecord(
    nanda,
    OCT_2026_MONTH_KEY,
    sampleEntries,
    vehicles[0].registrationNumber,
    'Draft'
  );
  const routeDistances = buildInitialRouteDistances(sampleEntries, nanda.uid);
  const auditLogs = createSeedAuditLogs(nanda);

  return {
    users,
    vehicles,
    locations,
    routeDistances,
    claimMonths: [octMonth],
    entries: sampleEntries,
    settings: DEFAULT_SETTINGS,
    auditLogs,
    notifications: [
      {
        id: 'notif_sep_approved',
        recipientUid: nanda.uid,
        category: 'approved',
        title: 'September 2026 Claim Approved',
        message: 'Your September 2026 transport reimbursement claim (₹4,820.00) was approved by Debashis Sen.',
        remarks: 'Verified against odometer logs and site visit schedule. Approved for accounts payout.',
        claimMonthId: `${nanda.uid}_2026-09`,
        monthKey: '2026-09',
        claimAmount: 4820,
        actorName: 'Debashis Sen',
        type: 'success',
        read: false,
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString(),
      },
      {
        id: 'notif_welcome',
        recipientUid: nanda.uid,
        category: 'system',
        title: 'October 2026 Claim Ready',
        message: 'Sample records for WB 24AK 8174 are preloaded. Load the full 1,076 km demo anytime from My Claims.',
        claimMonthId: octMonth.id,
        monthKey: OCT_2026_MONTH_KEY,
        claimAmount: octMonth.totalAmount,
        actorName: 'Fujitec Claims',
        type: 'info',
        read: false,
        createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
      },
    ],
  };
}

function normalizeStoredNotifications(raw: unknown): AppNotification[] {
  if (!Array.isArray(raw)) return [];
  const validCategories: NotificationCategory[] = [
    'approved',
    'rejected',
    'returned',
    'checked',
    'issued',
    'submitted',
    'system',
  ];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const cat =
        typeof item.category === 'string' &&
        validCategories.includes(item.category as NotificationCategory)
          ? (item.category as NotificationCategory)
          : item.type === 'error'
          ? 'rejected'
          : item.type === 'warning'
          ? 'returned'
          : item.type === 'success'
          ? 'approved'
          : 'system';
      return {
        id: typeof item.id === 'string' && item.id ? item.id : `ntf_migrated_${idx}`,
        recipientUid:
          typeof item.recipientUid === 'string' && item.recipientUid
            ? item.recipientUid
            : SEED_USER_ID,
        recipientRole:
          item.recipientRole === 'Employee' ||
          item.recipientRole === 'Checker' ||
          item.recipientRole === 'Approver' ||
          item.recipientRole === 'Admin'
            ? item.recipientRole
            : undefined,
        category: cat,
        title: typeof item.title === 'string' ? item.title : 'Claim Update',
        message: typeof item.message === 'string' ? item.message : '',
        remarks: typeof item.remarks === 'string' ? item.remarks : undefined,
        claimMonthId: typeof item.claimMonthId === 'string' ? item.claimMonthId : undefined,
        monthKey: typeof item.monthKey === 'string' ? item.monthKey : undefined,
        claimAmount: typeof item.claimAmount === 'number' ? item.claimAmount : undefined,
        actorName: typeof item.actorName === 'string' ? item.actorName : undefined,
        type:
          item.type === 'success' ||
          item.type === 'warning' ||
          item.type === 'error' ||
          item.type === 'info'
            ? item.type
            : 'info',
        read: Boolean(item.read),
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
      };
    });
}

function loadLocalWorkspace(): WorkspaceState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspaceState;
    if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.locations)) {
      return null;
    }
    return {
      ...parsed,
      notifications: normalizeStoredNotifications(parsed.notifications),
    };
  } catch {
    return null;
  }
}

function saveLocalWorkspace(state: WorkspaceState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors cleanly
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isReady, setIsReady] = useState(false);
  const [isCloudMode, setIsCloudMode] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceState>({
    users: [],
    vehicles: [],
    locations: [],
    routeDistances: [],
    claimMonths: [],
    entries: [],
    settings: DEFAULT_SETTINGS,
    auditLogs: [],
    notifications: [],
  });
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(OCT_2026_MONTH_KEY);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  });

  // Sync Tailwind v4 dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const addToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = genId('toast');
    setToasts((prev) => [...prev, { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Initialize local workspace on mount
  useEffect(() => {
    let active = true;
    (async () => {
      let local = loadLocalWorkspace();
      if (!local) {
        local = await createDefaultWorkspace();
        saveLocalWorkspace(local);
        localStorage.setItem(ADMIN_MIGRATION_KEY, '1');
      } else if (localStorage.getItem(ADMIN_MIGRATION_KEY) !== '1') {
        // One-time migration: promote nanda.gopal@fujitec.co.in to Admin with Admin@123 and retire legacy admin@fujitec.co.in
        const adminHash = await hashPassword(ADMIN_DEFAULT_PASSWORD);
        const defaultHash = await hashPassword(DEFAULT_DEMO_PASSWORD);
        const nowIso = new Date().toISOString();
        let hasNanda = false;
        const migratedUsers: UserProfile[] = local.users
          .filter((u) => u.email.toLowerCase() !== 'admin@fujitec.co.in')
          .map((u) => {
            if (u.email.toLowerCase() === ADMIN_DEFAULT_EMAIL || u.uid === SEED_USER_ID) {
              hasNanda = true;
              return {
                ...u,
                email: ADMIN_DEFAULT_EMAIL,
                role: 'Admin' as UserRole,
                canEditRate: true,
                isActive: true,
                passwordHash: adminHash,
                updatedAt: nowIso,
              };
            }
            return u;
          });
        if (!hasNanda) {
          const seeded = createSeedUsers(defaultHash, adminHash);
          migratedUsers.unshift(seeded[0]);
        }
        if (!migratedUsers.some((u) => u.role === 'Employee')) {
          const seeded = createSeedUsers(defaultHash, adminHash);
          const empSeed = seeded.find((u) => u.role === 'Employee');
          if (empSeed) migratedUsers.push(empSeed);
        }
        local = { ...local, users: migratedUsers };
        saveLocalWorkspace(local);
        if (localStorage.getItem(SESSION_KEY) === 'adm_00012_admin') {
          localStorage.setItem(SESSION_KEY, SEED_USER_ID);
        }
        localStorage.setItem(ADMIN_MIGRATION_KEY, '1');
      }
      if (!active) return;
      setWorkspace(local);

      const savedUid = localStorage.getItem(SESSION_KEY);
      if (savedUid && local.users.some((u) => u.uid === savedUid && u.isActive)) {
        setCurrentUserId(savedUid);
      }
      setIsReady(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persist local workspace on change
  useEffect(() => {
    if (isReady && workspace.users.length > 0) {
      saveLocalWorkspace(workspace);
    }
  }, [workspace, isReady]);

  // Listen to Firebase Auth state for Cloud Sync mode
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser || !db) {
        setIsCloudMode(false);
        return;
      }
      setIsCloudMode(true);
      const uid = fbUser.uid;
      const isBootstrapAdmin =
        fbUser.emailVerified &&
        (fbUser.email?.toLowerCase() === 'nanda.emee@gmail.com' ||
          fbUser.email?.toLowerCase() === ADMIN_DEFAULT_EMAIL);

      try {
        // Ensure UserProfile doc exists in Firestore
        const userRef = doc(db, 'users', uid);
        const snap = await getDoc(userRef);
        const nowIso = new Date().toISOString();

        let profile: UserProfile;
        if (snap.exists()) {
          const d = snap.data();
          profile = {
            uid,
            name: String(d.name || fbUser.displayName || 'Fujitec Staff'),
            email: String(d.email || fbUser.email || ''),
            efNo: String(d.efNo || '03321'),
            department: String(d.department || 'Service'),
            designation: String(d.designation || 'Field Engineer'),
            employeeClass: d.employeeClass === 'Gen' ? 'Gen' : 'Exe',
            reportingManager: String(d.reportingManager || 'Subrata Mukherjee'),
            residence: String(d.residence || 'Natural City Birati'),
            office: String(d.office || 'Office'),
            role: (isBootstrapAdmin ? 'Admin' : d.role || 'Employee') as UserRole,
            canEditRate: Boolean(isBootstrapAdmin || d.canEditRate),
            isActive: d.isActive !== false,
            signatureDataUrl: typeof d.signatureDataUrl === 'string' ? d.signatureDataUrl : undefined,
            monthlyTargetLimit:
              typeof d.monthlyTargetLimit === 'number' && Number.isFinite(d.monthlyTargetLimit) && d.monthlyTargetLimit > 0
                ? d.monthlyTargetLimit
                : null,
            createdAt: tsToIso(d.createdAt),
            updatedAt: tsToIso(d.updatedAt),
          };
        } else {
          profile = {
            uid,
            name: sanitizeInput(fbUser.displayName || 'Nanda Gopal Chatterjee', 120),
            email: fbUser.email || '',
            efNo: '03321',
            department: 'Service',
            designation: 'Senior Service Engineer',
            employeeClass: 'Exe',
            reportingManager: 'Subrata Mukherjee',
            residence: 'Natural City Birati',
            office: 'Office',
            role: isBootstrapAdmin ? 'Admin' : 'Employee',
            canEditRate: isBootstrapAdmin,
            isActive: true,
            createdAt: nowIso,
            updatedAt: nowIso,
          };

          if (fbUser.emailVerified) {
            try {
              await setDoc(userRef, {
                uid: profile.uid,
                name: profile.name,
                email: profile.email,
                efNo: profile.efNo,
                department: profile.department,
                designation: profile.designation,
                employeeClass: profile.employeeClass,
                reportingManager: profile.reportingManager,
                residence: profile.residence,
                office: profile.office,
                role: isBootstrapAdmin ? 'Admin' : 'Employee',
                canEditRate: isBootstrapAdmin,
                isActive: true,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } catch (writeErr) {
              console.warn('Firestore profile bootstrap deferred:', writeErr);
            }
          }
        }

        // Ensure default vehicle exists for cloud user
        setWorkspace((prev) => {
          const existsUser = prev.users.some((u) => u.uid === uid);
          const users = existsUser
            ? prev.users.map((u) => (u.uid === uid ? { ...u, ...profile } : u))
            : [profile, ...prev.users];

          const hasVehicle = prev.vehicles.some((v) => v.ownerId === uid);
          const vehicles = hasVehicle
            ? prev.vehicles
            : [
                ...prev.vehicles,
                {
                  ...createSeedVehicles(uid)[0],
                  id: `veh_${uid.slice(0, 12)}_wb24ak8174`,
                },
              ];
          return { ...prev, users, vehicles };
        });

        setCurrentUserId(uid);
        localStorage.setItem(SESSION_KEY, uid);
      } catch (err) {
        console.warn('Cloud profile sync warning, using cached local state:', err);
      }
    });
    return () => unsub();
  }, []);

  // Live Firestore subscriptions when signed into Firebase Cloud Mode
  useEffect(() => {
    if (!isCloudMode || !firebaseUser || !db) return;
    const uid = firebaseUser.uid;
    const isBootstrapAdmin =
      firebaseUser.emailVerified && firebaseUser.email?.toLowerCase() === 'nanda.emee@gmail.com';

    const unsubs: Array<() => void> = [];

    // Subscribe to ClaimMonths owned by user (or all for bootstrapped admin)
    const monthsQuery = isBootstrapAdmin
      ? collection(db, 'claimMonths')
      : query(collection(db, 'claimMonths'), where('ownerId', '==', uid));

    unsubs.push(
      onSnapshot(
        monthsQuery,
        (snapshot) => {
          if (snapshot.empty) return;
          const cloudMonths: ClaimMonth[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ownerId: String(data.ownerId),
              monthKey: String(data.monthKey),
              claimantName: String(data.claimantName),
              claimantEfNo: String(data.claimantEfNo || ''),
              claimantDept: String(data.claimantDept || ''),
              claimantClass: data.claimantClass === 'Gen' ? 'Gen' : 'Exe',
              residence: String(data.residence || ''),
              office: String(data.office || ''),
              vehicleNo: String(data.vehicleNo || ''),
              status: (data.status || 'Draft') as ClaimStatus,
              remarks: String(data.remarks || ''),
              checkedBy: (data.checkedBy as SignOffRecord) || null,
              approvedBy: (data.approvedBy as SignOffRecord) || null,
              issuedBy: (data.issuedBy as SignOffRecord) || null,
              totalKm: Number(data.totalKm || 0),
              totalAmount: Number(data.totalAmount || 0),
              entryCount: Number(data.entryCount || 0),
              createdAt: tsToIso(data.createdAt),
              updatedAt: tsToIso(data.updatedAt),
            };
          });
          setWorkspace((prev) => {
            const byId = new Map(prev.claimMonths.map((m) => [m.id, m]));
            cloudMonths.forEach((m) => byId.set(m.id, m));
            return { ...prev, claimMonths: Array.from(byId.values()) };
          });
        },
        (error) => {
          try {
            handleFirestoreError(error, OperationType.LIST, 'claimMonths');
          } catch {
            // Keep app running with offline cache
          }
        }
      )
    );

    // Subscribe to Vehicles
    const vehiclesQuery = isBootstrapAdmin
      ? collection(db, 'vehicles')
      : query(collection(db, 'vehicles'), where('ownerId', '==', uid));

    unsubs.push(
      onSnapshot(
        vehiclesQuery,
        (snapshot) => {
          if (snapshot.empty) return;
          const cloudVehicles: Vehicle[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ownerId: String(data.ownerId),
              registrationNumber: String(data.registrationNumber),
              normalizedReg: String(data.normalizedReg),
              type: data.type === 'Motor Cycle' ? 'Motor Cycle' : 'Car',
              ratePerKm: Number(data.ratePerKm || 4),
              effectiveFrom: String(data.effectiveFrom || '2026-04-01'),
              rateHistory: Array.isArray(data.rateHistory) ? data.rateHistory : [],
              isActive: data.isActive !== false,
              createdAt: tsToIso(data.createdAt),
              updatedAt: tsToIso(data.updatedAt),
            };
          });
          setWorkspace((prev) => {
            const byId = new Map(prev.vehicles.map((v) => [v.id, v]));
            cloudVehicles.forEach((v) => byId.set(v.id, v));
            return { ...prev, vehicles: Array.from(byId.values()) };
          });
        },
        (error) => {
          try {
            handleFirestoreError(error, OperationType.LIST, 'vehicles');
          } catch {
            // Offline fallback
          }
        }
      )
    );

    // Subscribe to active Locations
    const locQuery = query(collection(db, 'locations'), where('isActive', '==', true));
    unsubs.push(
      onSnapshot(
        locQuery,
        (snapshot) => {
          if (snapshot.empty) return;
          const cloudLocs: LocationItem[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name),
              normalizedName: String(data.normalizedName),
              address: typeof data.address === 'string' ? data.address : undefined,
              isActive: data.isActive !== false,
              createdBy: String(data.createdBy),
              createdAt: tsToIso(data.createdAt),
              updatedAt: tsToIso(data.updatedAt),
            };
          });
          setWorkspace((prev) => {
            const byNorm = new Map(prev.locations.map((l) => [l.normalizedName, l]));
            cloudLocs.forEach((l) => byNorm.set(l.normalizedName, l));
            return { ...prev, locations: Array.from(byNorm.values()) };
          });
        },
        (error) => {
          try {
            handleFirestoreError(error, OperationType.LIST, 'locations');
          } catch {
            // Offline fallback
          }
        }
      )
    );

    // Subscribe to entries of currently selected month
    const activeMonthId = `${uid}_${selectedMonthKey}`;
    const entriesQuery = query(
      collection(db, 'claimMonths', activeMonthId, 'entries'),
      where('ownerId', '==', uid)
    );
    unsubs.push(
      onSnapshot(
        entriesQuery,
        (snapshot) => {
          if (snapshot.empty) return;
          const cloudEntries: ClaimEntry[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              claimMonthId: String(data.claimMonthId),
              ownerId: String(data.ownerId),
              date: String(data.date),
              entryTime: String(data.entryTime || '09:00:00'),
              vehicleId: String(data.vehicleId),
              vehicleReg: String(data.vehicleReg),
              vehicleType: data.vehicleType === 'Motor Cycle' ? 'Motor Cycle' : 'Car',
              ratePerKm: Number(data.ratePerKm || 4),
              fromLocation: String(data.fromLocation),
              toLocation: String(data.toLocation),
              returnFrom: String(data.returnFrom || ''),
              returnTo: String(data.returnTo || ''),
              odometerFrom: typeof data.odometerFrom === 'number' ? data.odometerFrom : null,
              odometerTo: typeof data.odometerTo === 'number' ? data.odometerTo : null,
              netKm: Number(data.netKm || 0),
              parking: Number(data.parking || 0),
              others: Number(data.others || 0),
              bus: Number(data.bus || 0),
              train: Number(data.train || 0),
              taxiAuto: Number(data.taxiAuto || 0),
              mileageAmount: Number(data.mileageAmount || 0),
              totalAmount: Number(data.totalAmount || 0),
              remarks: String(data.remarks || ''),
              createdAt: tsToIso(data.createdAt),
              updatedAt: tsToIso(data.updatedAt),
            };
          });
          setWorkspace((prev) => {
            const otherEntries = prev.entries.filter((e) => e.claimMonthId !== activeMonthId);
            return { ...prev, entries: [...otherEntries, ...cloudEntries] };
          });
        },
        (error) => {
          try {
            handleFirestoreError(error, OperationType.LIST, `claimMonths/${activeMonthId}/entries`);
          } catch {
            // Offline fallback
          }
        }
      )
    );

    // Subscribe to Notifications for signed-in user (or all for bootstrapped admin)
    const notifsQuery = isBootstrapAdmin
      ? collection(db, 'notifications')
      : query(collection(db, 'notifications'), where('recipientUid', '==', uid));

    unsubs.push(
      onSnapshot(
        notifsQuery,
        (snapshot) => {
          if (snapshot.empty) return;
          const cloudNotifs: AppNotification[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              recipientUid: String(data.recipientUid || uid),
              recipientRole:
                data.recipientRole === 'Employee' ||
                data.recipientRole === 'Checker' ||
                data.recipientRole === 'Approver' ||
                data.recipientRole === 'Admin'
                  ? data.recipientRole
                  : undefined,
              category: (data.category || 'system') as NotificationCategory,
              title: String(data.title || 'Claim Update'),
              message: String(data.message || ''),
              remarks: typeof data.remarks === 'string' ? data.remarks : undefined,
              claimMonthId: typeof data.claimMonthId === 'string' ? data.claimMonthId : undefined,
              monthKey: typeof data.monthKey === 'string' ? data.monthKey : undefined,
              claimAmount: typeof data.claimAmount === 'number' ? data.claimAmount : undefined,
              actorName: typeof data.actorName === 'string' ? data.actorName : undefined,
              type:
                data.type === 'success' ||
                data.type === 'warning' ||
                data.type === 'error' ||
                data.type === 'info'
                  ? data.type
                  : 'info',
              read: Boolean(data.read),
              createdAt: tsToIso(data.createdAt),
            };
          });
          setWorkspace((prev) => {
            const byId = new Map(prev.notifications.map((n) => [n.id, n]));
            cloudNotifs.forEach((n) => byId.set(n.id, n));
            const merged = Array.from(byId.values()).sort((a, b) =>
              b.createdAt.localeCompare(a.createdAt)
            );
            return { ...prev, notifications: merged.slice(0, 120) };
          });
        },
        (error) => {
          try {
            handleFirestoreError(error, OperationType.LIST, 'notifications');
          } catch {
            // Offline fallback
          }
        }
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [isCloudMode, firebaseUser, selectedMonthKey]);

  const currentUser = useMemo(
    () => workspace.users.find((u) => u.uid === currentUserId) || null,
    [workspace.users, currentUserId]
  );

  // Notifications scoped to the active signed-in user (newest first)
  const userNotifications = useMemo(() => {
    if (!currentUser) return [];
    return workspace.notifications
      .filter(
        (n) =>
          n.recipientUid === currentUser.uid ||
          (n.recipientRole && n.recipientRole === currentUser.role) ||
          currentUser.role === 'Admin'
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [workspace.notifications, currentUser]);

  const unreadNotificationCount = useMemo(
    () => userNotifications.filter((n) => !n.read).length,
    [userNotifications]
  );

  // Dispatch a persisted in-app notification (localStorage + Firestore when in Cloud Mode)
  const dispatchNotification = useCallback(
    async (input: Omit<AppNotification, 'id' | 'read' | 'createdAt'>) => {
      const nowIso = new Date().toISOString();
      const notification: AppNotification = {
        id: genId('ntf'),
        recipientUid: input.recipientUid,
        recipientRole: input.recipientRole,
        category: input.category,
        title: sanitizeInput(input.title, 140),
        message: sanitizeInput(input.message, 500),
        remarks: input.remarks ? sanitizeInput(input.remarks, 500) : undefined,
        claimMonthId: input.claimMonthId ? sanitizeInput(input.claimMonthId, 128) : undefined,
        monthKey: input.monthKey ? input.monthKey.slice(0, 7) : undefined,
        claimAmount:
          typeof input.claimAmount === 'number' && Number.isFinite(input.claimAmount)
            ? Math.max(0, round2(input.claimAmount))
            : undefined,
        actorName: input.actorName ? sanitizeInput(input.actorName, 120) : undefined,
        type: input.type,
        read: false,
        createdAt: nowIso,
      };

      setWorkspace((prev) => ({
        ...prev,
        notifications: [notification, ...prev.notifications].slice(0, 120),
      }));

      if (isCloudMode && db && firebaseUser?.emailVerified) {
        const notifPath = `notifications/${notification.id}`;
        try {
          const payload: Record<string, unknown> = {
            id: notification.id,
            recipientUid: notification.recipientUid,
            category: notification.category,
            title: notification.title,
            message: notification.message,
            type: notification.type,
            read: false,
            createdAt: serverTimestamp(),
          };
          if (notification.recipientRole) payload.recipientRole = notification.recipientRole;
          if (notification.remarks) payload.remarks = notification.remarks;
          if (notification.claimMonthId) payload.claimMonthId = notification.claimMonthId;
          if (notification.monthKey) payload.monthKey = notification.monthKey;
          if (notification.claimAmount !== undefined) payload.claimAmount = notification.claimAmount;
          if (notification.actorName) payload.actorName = notification.actorName;

          await setDoc(doc(db, 'notifications', notification.id), payload);
        } catch (err) {
          try {
            handleFirestoreError(err, OperationType.CREATE, notifPath);
          } catch {
            // Local state preserved when offline or lacking cloud role
          }
        }
      }
    },
    [isCloudMode, firebaseUser]
  );

  // Append Audit Log
  const recordAudit = useCallback(
    (
      action: string,
      entityType: AuditLog['entityType'],
      entityId: string,
      details: string
    ) => {
      const actor = currentUser;
      const log: AuditLog = {
        id: genId('aud'),
        actorId: actor?.uid || 'system',
        actorName: actor?.name || 'System',
        actorRole: actor?.role || 'Employee',
        action,
        entityType,
        entityId,
        details: sanitizeInput(details, 500),
        createdAt: new Date().toISOString(),
      };

      setWorkspace((prev) => ({
        ...prev,
        auditLogs: [log, ...prev.auditLogs].slice(0, 500),
      }));

      if (isCloudMode && db && firebaseUser?.emailVerified) {
        const logPath = `auditLogs/${log.id}`;
        setDoc(doc(db, 'auditLogs', log.id), {
          ...log,
          actorId: firebaseUser.uid,
          createdAt: serverTimestamp(),
        }).catch((err) => {
          console.warn('Cloud audit log deferred:', logPath, err);
        });
      }
    },
    [currentUser, isCloudMode, firebaseUser]
  );

  const logout = useCallback(async () => {
    if (isCloudMode && auth) {
      try {
        await firebaseSignOut(auth);
      } catch {
        // ignore
      }
    }
    setCurrentUserId(null);
    setIsCloudMode(false);
    localStorage.removeItem(SESSION_KEY);
    addToast({ title: 'Signed out', description: 'Your session has ended securely.', type: 'info' });
  }, [isCloudMode, addToast]);

  // Automatic inactivity session timeout
  useSessionTimeout(Boolean(currentUser), workspace.settings.sessionTimeoutMinutes || 30, () => {
    addToast({
      title: 'Session timed out',
      description: 'You were signed out automatically due to inactivity.',
      type: 'warning',
    });
    void logout();
  });

  // --- AUTH ACTIONS ---
  const loginWithEmail = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail || !password) {
        return { ok: false, error: 'Please enter both email and password.' };
      }

      // 1. Check local workspace accounts first (supports offline field access & pre-seeded Fujitec staff)
      const localMatch = workspace.users.find(
        (u) => u.email.toLowerCase() === normalizedEmail
      );
      if (localMatch) {
        if (!localMatch.isActive) {
          return { ok: false, error: 'This account has been disabled by an administrator.' };
        }
        const valid = await verifyPassword(password, localMatch.passwordHash);
        if (valid) {
          setCurrentUserId(localMatch.uid);
          localStorage.setItem(SESSION_KEY, localMatch.uid);
          addToast({
            title: `Welcome back, ${localMatch.name}`,
            description: `${localMatch.department} · ${localMatch.role}`,
            type: 'success',
          });
          return { ok: true };
        }
      }

      // 2. Try Firebase Email/Password auth if enabled in the Firebase project
      if (isFirebaseConfigured && auth) {
        try {
          await signInWithEmailAndPassword(auth, normalizedEmail, password);
          return { ok: true };
        } catch (err: unknown) {
          const code = (err as { code?: string })?.code || '';
          if (code === 'auth/operation-not-allowed') {
            return {
              ok: false,
              error:
                'Invalid local credentials. Note: Firebase Email/Password sign-in is not enabled in the Firebase Console; use Google Cloud Sync or the seeded Fujitec demo credentials.',
            };
          }
        }
      }

      return { ok: false, error: 'Invalid email address or password.' };
    },
    [workspace.users, addToast]
  );

  const loginWithGoogle = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!isFirebaseConfigured || !auth) {
      return { ok: false, error: 'Firebase Cloud Sync is unavailable in this environment.' };
    }
    try {
      await signInWithPopup(auth, googleProvider);
      addToast({
        title: 'Cloud Sync Connected',
        description: 'Signed in via Google with live Firestore persistence.',
        type: 'success',
      });
      return { ok: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      return { ok: false, error: msg };
    }
  }, [addToast]);

  const requestPasswordReset = useCallback(
    async (email: string): Promise<{ ok: boolean; message: string }> => {
      const norm = email.trim().toLowerCase();
      const found = workspace.users.find((u) => u.email.toLowerCase() === norm);
      if (!found) {
        return {
          ok: false,
          message: 'No Fujitec staff account found with that email address.',
        };
      }
      return {
        ok: true,
        message: `Password reset instructions prepared for ${found.email}. In offline mode, contact your Admin to reset your account password.`,
      };
    },
    [workspace.users]
  );

  // --- CLAIM MONTH HELPERS ---
  const getOrCreateClaimMonth = useCallback(
    (monthKey: string, ownerId?: string): ClaimMonth => {
      const uid = ownerId || currentUser?.uid || SEED_USER_ID;
      const monthId = `${uid}_${monthKey}`;
      const existing = workspace.claimMonths.find((m) => m.id === monthId);
      if (existing) return existing;

      const owner = workspace.users.find((u) => u.uid === uid) || currentUser || workspace.users[0];
      const userVehicle =
        workspace.vehicles.find((v) => v.ownerId === uid && v.isActive) ||
        workspace.vehicles.find((v) => v.isActive);
      const monthEntries = workspace.entries.filter((e) => e.claimMonthId === monthId);

      return buildClaimMonthRecord(
        owner || {
          uid,
          name: 'Field Engineer',
          email: '',
          efNo: '00000',
          department: 'Service',
          designation: 'Engineer',
          employeeClass: 'Exe',
          reportingManager: '',
          residence: '',
          office: 'Office',
          role: 'Employee',
          canEditRate: false,
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        monthKey,
        monthEntries,
        userVehicle?.registrationNumber || '',
        'Draft'
      );
    },
    [workspace.claimMonths, workspace.users, workspace.vehicles, workspace.entries, currentUser]
  );

  const getEntriesForMonth = useCallback(
    (monthKey: string, ownerId?: string): ClaimEntry[] => {
      const uid = ownerId || currentUser?.uid || SEED_USER_ID;
      const monthId = `${uid}_${monthKey}`;
      return sortEntriesChronologically(
        workspace.entries.filter((e) => e.claimMonthId === monthId)
      );
    },
    [workspace.entries, currentUser]
  );

  // Sync ClaimMonth document to Firestore when in Cloud Mode
  const syncClaimMonthToCloud = useCallback(
    async (month: ClaimMonth, isNew: boolean) => {
      if (!isCloudMode || !db || !firebaseUser?.emailVerified) return;
      const ref = doc(db, 'claimMonths', month.id);
      try {
        const payload = {
          id: month.id,
          ownerId: month.ownerId,
          monthKey: month.monthKey,
          claimantName: sanitizeInput(month.claimantName, 120),
          claimantEfNo: sanitizeInput(month.claimantEfNo, 20),
          claimantDept: sanitizeInput(month.claimantDept, 80),
          claimantClass: month.claimantClass,
          residence: sanitizeInput(month.residence || '', 150),
          office: sanitizeInput(month.office || '', 150),
          vehicleNo: sanitizeInput(month.vehicleNo || '', 30),
          status: month.status,
          remarks: sanitizeInput(month.remarks || '', 500),
          checkedBy: month.checkedBy || null,
          approvedBy: month.approvedBy || null,
          issuedBy: month.issuedBy || null,
          totalKm: round2(month.totalKm),
          totalAmount: round2(month.totalAmount),
          entryCount: month.entryCount,
          updatedAt: serverTimestamp(),
          ...(isNew ? { createdAt: serverTimestamp() } : {}),
        };
        if (isNew) {
          await setDoc(ref, payload);
        } else {
          await setDoc(ref, { ...payload, createdAt: serverTimestamp() }, { merge: true });
        }
      } catch (err) {
        console.warn('Cloud sync claimMonth fallback:', err);
      }
    },
    [isCloudMode, firebaseUser]
  );

  // --- CLAIM ENTRY CRUD ---
  const saveClaimEntry = useCallback(
    async (
      input: Omit<
        ClaimEntry,
        'id' | 'claimMonthId' | 'ownerId' | 'mileageAmount' | 'totalAmount' | 'createdAt' | 'updatedAt'
      > & { id?: string },
      monthKey: string
    ): Promise<ClaimEntry> => {
      const uid = currentUser?.uid || SEED_USER_ID;
      const claimMonthId = `${uid}_${monthKey}`;
      const nowIso = new Date().toISOString();
      const { mileageAmount, totalAmount } = calculateEntryTotals({
        netKm: input.netKm,
        ratePerKm: input.ratePerKm,
        parking: input.parking,
        others: input.others,
        bus: input.bus,
        train: input.train,
        taxiAuto: input.taxiAuto,
      });

      const isEdit = Boolean(input.id);
      const existingEntry = isEdit ? workspace.entries.find((e) => e.id === input.id) : null;

      const saved: ClaimEntry = {
        id: input.id || genId('ent'),
        claimMonthId,
        ownerId: uid,
        date: input.date,
        entryTime: input.entryTime || new Date().toTimeString().slice(0, 8),
        vehicleId: input.vehicleId,
        vehicleReg: input.vehicleReg,
        vehicleType: input.vehicleType,
        ratePerKm: round2(input.ratePerKm),
        fromLocation: sanitizeInput(input.fromLocation, 160),
        toLocation: sanitizeInput(input.toLocation, 160),
        returnFrom: sanitizeInput(input.returnFrom || '', 160),
        returnTo: sanitizeInput(input.returnTo || '', 160),
        odometerFrom: input.odometerFrom ?? null,
        odometerTo: input.odometerTo ?? null,
        netKm: round2(input.netKm),
        parking: round2(input.parking),
        others: round2(input.others),
        bus: round2(input.bus),
        train: round2(input.train),
        taxiAuto: round2(input.taxiAuto),
        mileageAmount,
        totalAmount,
        remarks: sanitizeInput(input.remarks || '', 500),
        createdAt: existingEntry?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      const baseMonth = getOrCreateClaimMonth(monthKey, uid);
      const existedMonth = workspace.claimMonths.some((m) => m.id === claimMonthId);

      // Compute updated entries & summary + learn bidirectional Route Distance Master
      let updatedMonthRecord: ClaimMonth = baseMonth;
      setWorkspace((prev) => {
        const nextEntries = isEdit
          ? prev.entries.map((e) => (e.id === saved.id ? saved : e))
          : [...prev.entries, saved];

        const monthEntries = nextEntries.filter((e) => e.claimMonthId === claimMonthId);
        const summary = calculateMonthlySummary(monthEntries, saved.ratePerKm);

        updatedMonthRecord = {
          ...baseMonth,
          vehicleNo: saved.vehicleReg || baseMonth.vehicleNo,
          totalKm: summary.totalKm,
          totalAmount: summary.grandTotal,
          entryCount: summary.entryCount,
          updatedAt: nowIso,
        };

        const nextMonths = existedMonth
          ? prev.claimMonths.map((m) => (m.id === claimMonthId ? updatedMonthRecord : m))
          : [...prev.claimMonths, updatedMonthRecord];

        // Auto-learn Route Distance Master (one-way km estimated if return leg present)
        let nextRoutes = prev.routeDistances;
        if (saved.netKm > 0 && saved.fromLocation && saved.toLocation) {
          const rKey = buildBidirectionalRouteKey(saved.fromLocation, saved.toLocation);
          const legKm =
            saved.returnFrom && saved.returnTo ? round2(saved.netKm / 2) : saved.netKm;
          const idx = prev.routeDistances.findIndex((r) => r.routeKey === rKey);
          if (idx >= 0) {
            nextRoutes = prev.routeDistances.map((r, i) =>
              i === idx
                ? {
                    ...r,
                    distanceKm: legKm,
                    usageCount: r.usageCount + 1,
                    updatedAt: nowIso,
                  }
                : r
            );
          } else {
            nextRoutes = [
              ...prev.routeDistances,
              {
                id: genId('rt'),
                ownerId: uid,
                fromLocation: saved.fromLocation,
                toLocation: saved.toLocation,
                routeKey: rKey,
                distanceKm: legKm,
                usageCount: 1,
                updatedAt: nowIso,
              },
            ];
          }
        }

        return {
          ...prev,
          entries: nextEntries,
          claimMonths: nextMonths,
          routeDistances: nextRoutes,
        };
      });

      // Cloud sync to Firestore
      if (isCloudMode && db && firebaseUser?.emailVerified) {
        await syncClaimMonthToCloud(updatedMonthRecord, !existedMonth);
        const entryPath = `claimMonths/${claimMonthId}/entries/${saved.id}`;
        try {
          const entryRef = doc(db, 'claimMonths', claimMonthId, 'entries', saved.id);
          const payload = {
            ...saved,
            odometerFrom: saved.odometerFrom ?? null,
            odometerTo: saved.odometerTo ?? null,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(entryRef, payload);
        } catch (err) {
          try {
            handleFirestoreError(err, OperationType.WRITE, entryPath);
          } catch {
            // Keep local optimistic state intact when offline
          }
        }
      }

      recordAudit(
        isEdit ? 'ENTRY_UPDATED' : 'ENTRY_CREATED',
        'ClaimEntry',
        saved.id,
        `${saved.date}: ${saved.fromLocation} -> ${saved.toLocation} (${saved.netKm} km, ₹${saved.totalAmount})`
      );

      return saved;
    },
    [
      currentUser,
      workspace.entries,
      workspace.claimMonths,
      getOrCreateClaimMonth,
      isCloudMode,
      firebaseUser,
      syncClaimMonthToCloud,
      recordAudit,
    ]
  );

  const deleteClaimEntry = useCallback(
    async (entryId: string) => {
      const target = workspace.entries.find((e) => e.id === entryId);
      if (!target) return;
      const nowIso = new Date().toISOString();
      let updatedMonth: ClaimMonth | null = null;

      setWorkspace((prev) => {
        const nextEntries = prev.entries.filter((e) => e.id !== entryId);
        const monthEntries = nextEntries.filter((e) => e.claimMonthId === target.claimMonthId);
        const summary = calculateMonthlySummary(monthEntries);
        const nextMonths = prev.claimMonths.map((m) => {
          if (m.id !== target.claimMonthId) return m;
          updatedMonth = {
            ...m,
            totalKm: summary.totalKm,
            totalAmount: summary.grandTotal,
            entryCount: summary.entryCount,
            updatedAt: nowIso,
          };
          return updatedMonth;
        });
        return { ...prev, entries: nextEntries, claimMonths: nextMonths };
      });

      if (isCloudMode && db && firebaseUser?.emailVerified) {
        const entryPath = `claimMonths/${target.claimMonthId}/entries/${entryId}`;
        try {
          await deleteDoc(doc(db, 'claimMonths', target.claimMonthId, 'entries', entryId));
          if (updatedMonth) await syncClaimMonthToCloud(updatedMonth, false);
        } catch (err) {
          try {
            handleFirestoreError(err, OperationType.DELETE, entryPath);
          } catch {
            // offline fallback
          }
        }
      }

      recordAudit(
        'ENTRY_DELETED',
        'ClaimEntry',
        entryId,
        `Removed entry ${target.date} (${target.fromLocation} -> ${target.toLocation})`
      );
      addToast({ title: 'Entry deleted', type: 'info' });
    },
    [workspace.entries, isCloudMode, firebaseUser, syncClaimMonthToCloud, recordAudit, addToast]
  );

  const duplicateClaimEntry = useCallback(
    async (entryId: string): Promise<ClaimEntry | null> => {
      const src = workspace.entries.find((e) => e.id === entryId);
      if (!src) return null;
      const monthKey = src.claimMonthId.split('_').pop() || selectedMonthKey;
      const copy = await saveClaimEntry(
        {
          date: src.date,
          entryTime: new Date().toTimeString().slice(0, 8),
          vehicleId: src.vehicleId,
          vehicleReg: src.vehicleReg,
          vehicleType: src.vehicleType,
          ratePerKm: src.ratePerKm,
          fromLocation: src.fromLocation,
          toLocation: src.toLocation,
          returnFrom: src.returnFrom,
          returnTo: src.returnTo,
          odometerFrom: src.odometerFrom,
          odometerTo: src.odometerTo,
          netKm: src.netKm,
          parking: src.parking,
          others: src.others,
          bus: src.bus,
          train: src.train,
          taxiAuto: src.taxiAuto,
          remarks: src.remarks,
        },
        monthKey
      );
      addToast({ title: 'Entry duplicated', description: `${src.fromLocation} → ${src.toLocation}`, type: 'success' });
      return copy;
    },
    [workspace.entries, selectedMonthKey, saveClaimEntry, addToast]
  );

  const loadFullOctoberDemo = useCallback(async () => {
    const uid = currentUser?.uid || SEED_USER_ID;
    const owner = currentUser || workspace.users[0];
    const vehicle =
      workspace.vehicles.find((v) => v.normalizedReg === 'WB24AK8174') ||
      workspace.vehicles.find((v) => v.isActive) ||
      createSeedVehicles(uid)[0];

    const demoVehicle: Vehicle = {
      ...vehicle,
      ratePerKm: 4, // Guarantee acceptance test ₹4/km
    };

    const fullEntries = buildEntriesFromRows(
      FULL_OCTOBER_2026_ROWS,
      uid,
      OCT_2026_MONTH_KEY,
      demoVehicle
    );
    const monthRecord = buildClaimMonthRecord(
      owner,
      OCT_2026_MONTH_KEY,
      fullEntries,
      demoVehicle.registrationNumber,
      'Draft'
    );
    const learnedRoutes = buildInitialRouteDistances(fullEntries, uid);

    setWorkspace((prev) => {
      const otherEntries = prev.entries.filter((e) => e.claimMonthId !== monthRecord.id);
      const otherMonths = prev.claimMonths.filter((m) => m.id !== monthRecord.id);
      const routeMap = new Map(prev.routeDistances.map((r) => [r.routeKey, r]));
      learnedRoutes.forEach((r) => routeMap.set(r.routeKey, r));
      return {
        ...prev,
        entries: [...otherEntries, ...fullEntries],
        claimMonths: [...otherMonths, monthRecord],
        routeDistances: Array.from(routeMap.values()),
      };
    });

    setSelectedMonthKey(OCT_2026_MONTH_KEY);
    recordAudit(
      'DEMO_LOADED',
      'ClaimMonth',
      monthRecord.id,
      'Loaded full October 2026 acceptance test dataset (30 entries, 1,076 km, ₹5,264.00).'
    );
    addToast({
      title: 'Full October 2026 Demo Loaded',
      description: '30 journeys · 1,076 km × ₹4 = ₹4,304 + ₹960 parking = ₹5,264.00',
      type: 'success',
    });
  }, [currentUser, workspace.users, workspace.vehicles, recordAudit, addToast]);

  const importExcelEntries = useCallback(
    async (rows: ImportedExcelRow[], monthKey: string, vehicleId: string): Promise<number> => {
      const vehicle = workspace.vehicles.find((v) => v.id === vehicleId) || workspace.vehicles[0];
      if (!vehicle || rows.length === 0) return 0;

      // Ensure any new locations in the imported Excel are added to Master Locations
      const existingNorms = new Set(workspace.locations.map((l) => l.normalizedName));
      const newLocNames = new Set<string>();
      for (const r of rows) {
        [r.fromLocation, r.toLocation, r.returnFrom, r.returnTo].forEach((loc) => {
          const clean = loc.trim().replace(/\s+/g, ' ');
          if (clean && !existingNorms.has(normalizeLocationName(clean))) {
            newLocNames.add(clean);
          }
        });
      }

      if (newLocNames.size > 0) {
        const now = new Date().toISOString();
        const uid = currentUser?.uid || SEED_USER_ID;
        const addedLocs: LocationItem[] = Array.from(newLocNames).map((name) => ({
          id: genId('loc'),
          name,
          normalizedName: normalizeLocationName(name),
          isActive: true,
          createdBy: uid,
          createdAt: now,
          updatedAt: now,
        }));
        setWorkspace((prev) => ({
          ...prev,
          locations: [...prev.locations, ...addedLocs],
        }));
      }

      let count = 0;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        await saveClaimEntry(
          {
            date: r.date,
            entryTime: `09:${String(i % 60).padStart(2, '0')}:00`,
            vehicleId: vehicle.id,
            vehicleReg: vehicle.registrationNumber,
            vehicleType: vehicle.type,
            ratePerKm: vehicle.ratePerKm,
            fromLocation: r.fromLocation,
            toLocation: r.toLocation,
            returnFrom: r.returnFrom,
            returnTo: r.returnTo,
            odometerFrom: r.odometerFrom,
            odometerTo: r.odometerTo,
            netKm: r.netKm,
            parking: r.parking,
            others: r.others,
            bus: 0,
            train: 0,
            taxiAuto: 0,
            remarks: 'Imported from Excel',
          },
          monthKey
        );
        count += 1;
      }

      recordAudit(
        'EXCEL_IMPORTED',
        'ClaimMonth',
        `${currentUser?.uid || SEED_USER_ID}_${monthKey}`,
        `Imported ${count} journey rows from Excel into ${formatMonthLabel(monthKey)}.`
      );
      return count;
    },
    [workspace.vehicles, workspace.locations, currentUser, saveClaimEntry, recordAudit]
  );

  // --- WORKFLOW ACTIONS ---
  const submitClaimMonth = useCallback(
    async (monthKey: string, remarks?: string) => {
      const uid = currentUser?.uid || SEED_USER_ID;
      const month = getOrCreateClaimMonth(monthKey, uid);
      const monthEntries = getEntriesForMonth(monthKey, uid);
      if (monthEntries.length === 0) {
        addToast({ title: 'Cannot submit empty claim', description: 'Add at least one journey entry first.', type: 'error' });
        return;
      }
      const summary = calculateMonthlySummary(monthEntries);
      const nowIso = new Date().toISOString();
      const updated: ClaimMonth = {
        ...month,
        status: 'Submitted',
        remarks: sanitizeInput(remarks || '', 500),
        totalKm: summary.totalKm,
        totalAmount: summary.grandTotal,
        entryCount: summary.entryCount,
        updatedAt: nowIso,
      };

      setWorkspace((prev) => {
        const exists = prev.claimMonths.some((m) => m.id === updated.id);
        return {
          ...prev,
          claimMonths: exists
            ? prev.claimMonths.map((m) => (m.id === updated.id ? updated : m))
            : [...prev.claimMonths, updated],
        };
      });

      await syncClaimMonthToCloud(updated, false);
      recordAudit(
        'CLAIM_SUBMITTED',
        'ClaimMonth',
        updated.id,
        `Submitted ${formatMonthLabel(monthKey)} claim (${summary.totalKm} km, ₹${summary.grandTotal.toFixed(2)}) for Checker review.`
      );
      await dispatchNotification({
        recipientUid: updated.ownerId,
        recipientRole: 'Checker',
        category: 'submitted',
        title: `${formatMonthLabel(monthKey)} Claim Submitted`,
        message: `${updated.claimantName} submitted ${formatMonthLabel(monthKey)} claim (${summary.totalKm} km · ₹${summary.grandTotal.toFixed(2)}) for Checker verification.`,
        remarks: updated.remarks || undefined,
        claimMonthId: updated.id,
        monthKey: updated.monthKey,
        claimAmount: summary.grandTotal,
        actorName: currentUser?.name || updated.claimantName,
        type: 'info',
      });
      addToast({
        title: 'Claim Submitted for Review',
        description: `${formatMonthLabel(monthKey)} is now locked for editing until reviewed.`,
        type: 'success',
      });
    },
    [
      currentUser,
      getOrCreateClaimMonth,
      getEntriesForMonth,
      syncClaimMonthToCloud,
      recordAudit,
      dispatchNotification,
      addToast,
    ]
  );

  const reviewClaimMonth = useCallback(
    async (
      claimMonthId: string,
      targetStatus: ClaimStatus,
      remarks: string,
      decisionKind?: 'returned' | 'rejected'
    ) => {
      if (!currentUser) return;
      const target = workspace.claimMonths.find((m) => m.id === claimMonthId);
      if (!target) return;

      const nowIso = new Date().toISOString();
      const cleanRemarks = sanitizeInput(remarks, 500);
      const signOff: SignOffRecord = {
        uid: currentUser.uid,
        name: currentUser.name,
        role: currentUser.role,
        signedAt: nowIso,
        remarks: sanitizeInput(remarks, 300),
      };

      const updated: ClaimMonth = {
        ...target,
        status: targetStatus,
        remarks: cleanRemarks,
        checkedBy: targetStatus === 'Checked' ? signOff : target.checkedBy,
        approvedBy: targetStatus === 'Approved' ? signOff : target.approvedBy,
        issuedBy: targetStatus === 'Issued' ? signOff : target.issuedBy,
        updatedAt: nowIso,
      };

      setWorkspace((prev) => ({
        ...prev,
        claimMonths: prev.claimMonths.map((m) => (m.id === claimMonthId ? updated : m)),
      }));

      await syncClaimMonthToCloud(updated, false);

      const monthLabel = formatMonthLabel(target.monthKey);
      const isReturned = targetStatus === 'Rejected' && decisionKind === 'returned';
      const isRejected = targetStatus === 'Rejected' && decisionKind !== 'returned';

      let category: NotificationCategory = 'system';
      let notifType: AppNotification['type'] = 'info';
      let notifTitle = `${monthLabel} Claim Updated`;
      let notifMessage = `Your ${monthLabel} claim was updated to ${targetStatus} by ${currentUser.name}.`;

      if (isReturned) {
        category = 'returned';
        notifType = 'warning';
        notifTitle = `${monthLabel} Claim Returned for Correction`;
        notifMessage = `${currentUser.name} (${currentUser.role}) returned your ${monthLabel} claim for correction. Review remarks and resubmit.`;
      } else if (isRejected) {
        category = 'rejected';
        notifType = 'error';
        notifTitle = `${monthLabel} Claim Rejected`;
        notifMessage = `${currentUser.name} (${currentUser.role}) rejected your ${monthLabel} claim. Update entries based on remarks before resubmitting.`;
      } else if (targetStatus === 'Checked') {
        category = 'checked';
        notifType = 'success';
        notifTitle = `${monthLabel} Claim Checked (Chk By)`;
        notifMessage = `${currentUser.name} verified your ${monthLabel} claim and routed it to the Approver.`;
      } else if (targetStatus === 'Approved') {
        category = 'approved';
        notifType = 'success';
        notifTitle = `${monthLabel} Claim Approved (App By)`;
        notifMessage = `${currentUser.name} approved your ${monthLabel} transport claim (₹${target.totalAmount.toFixed(2)}).`;
      } else if (targetStatus === 'Issued') {
        category = 'issued';
        notifType = 'success';
        notifTitle = `${monthLabel} Reimbursement Issued (Iss By)`;
        notifMessage = `${currentUser.name} issued payment for your ${monthLabel} claim (₹${target.totalAmount.toFixed(2)}).`;
      }

      recordAudit(
        isReturned ? 'CLAIM_RETURNED' : `CLAIM_${targetStatus.toUpperCase()}`,
        'ClaimMonth',
        claimMonthId,
        `${currentUser.name} (${currentUser.role}) marked ${monthLabel} (${target.claimantName}) as ${isReturned ? 'Returned for Correction' : targetStatus}. ${cleanRemarks ? `Remarks: ${cleanRemarks}` : ''}`
      );

      await dispatchNotification({
        recipientUid: target.ownerId,
        category,
        title: notifTitle,
        message: notifMessage,
        remarks: cleanRemarks || undefined,
        claimMonthId: target.id,
        monthKey: target.monthKey,
        claimAmount: target.totalAmount,
        actorName: currentUser.name,
        type: notifType,
      });

      addToast({
        title: isReturned ? 'Claim returned for correction' : `Claim marked ${targetStatus}`,
        description: `${target.claimantName} · ${monthLabel}`,
        type: targetStatus === 'Rejected' ? 'warning' : 'success',
      });
    },
    [currentUser, workspace.claimMonths, syncClaimMonthToCloud, recordAudit, dispatchNotification, addToast]
  );

  const adminSetMonthStatus = useCallback(
    async (claimMonthId: string, status: ClaimStatus, remarks?: string) => {
      const target = workspace.claimMonths.find((m) => m.id === claimMonthId);
      if (!target) return;
      const nowIso = new Date().toISOString();
      const cleanRemarks = sanitizeInput(remarks ?? `Admin changed status to ${status}`, 500);
      const updated: ClaimMonth = {
        ...target,
        status,
        remarks: cleanRemarks,
        updatedAt: nowIso,
      };
      setWorkspace((prev) => ({
        ...prev,
        claimMonths: prev.claimMonths.map((m) => (m.id === claimMonthId ? updated : m)),
      }));
      await syncClaimMonthToCloud(updated, false);
      const monthLabel = formatMonthLabel(target.monthKey);
      recordAudit(
        'ADMIN_STATUS_OVERRIDE',
        'ClaimMonth',
        claimMonthId,
        `Admin set ${target.claimantName} (${monthLabel}) status to ${status}.`
      );
      await dispatchNotification({
        recipientUid: target.ownerId,
        category:
          status === 'Approved'
            ? 'approved'
            : status === 'Issued'
            ? 'issued'
            : status === 'Checked'
            ? 'checked'
            : status === 'Rejected'
            ? 'rejected'
            : status === 'Draft'
            ? 'returned'
            : 'system',
        title:
          status === 'Draft'
            ? `${monthLabel} Claim Unlocked by Admin`
            : `${monthLabel} Claim Status: ${status}`,
        message: `${currentUser?.name || 'Admin'} updated your ${monthLabel} claim status to ${status}.`,
        remarks: cleanRemarks || undefined,
        claimMonthId: target.id,
        monthKey: target.monthKey,
        claimAmount: target.totalAmount,
        actorName: currentUser?.name || 'Admin',
        type: status === 'Rejected' ? 'error' : status === 'Draft' ? 'warning' : 'info',
      });
      addToast({ title: `Month status set to ${status}`, type: 'info' });
    },
    [currentUser, workspace.claimMonths, syncClaimMonthToCloud, recordAudit, dispatchNotification, addToast]
  );

  // --- VEHICLES CRUD ---
  const addVehicle = useCallback(
    async (data: {
      registrationNumber: string;
      type: VehicleType;
      ratePerKm: number;
      effectiveFrom: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      const cleanReg = sanitizeInput(data.registrationNumber, 30).toUpperCase();
      const normReg = normalizeVehicleReg(cleanReg);
      if (normReg.length < 4) {
        return { ok: false, error: 'Enter a valid vehicle registration number.' };
      }

      // Strictly enforce unique registration number across BOTH Car and Motor Cycle!
      const duplicate = workspace.vehicles.find((v) => v.normalizedReg === normReg);
      if (duplicate) {
        return {
          ok: false,
          error: `Registration ${duplicate.registrationNumber} is already registered as a ${duplicate.type}. Duplicate registration numbers are not allowed.`,
        };
      }

      const nowIso = new Date().toISOString();
      const uid = currentUser?.uid || SEED_USER_ID;
      const vehicle: Vehicle = {
        id: genId('veh'),
        ownerId: uid,
        registrationNumber: cleanReg,
        normalizedReg: normReg,
        type: data.type,
        ratePerKm: round2(data.ratePerKm),
        effectiveFrom: data.effectiveFrom,
        rateHistory: [
          {
            ratePerKm: round2(data.ratePerKm),
            effectiveFrom: data.effectiveFrom,
            updatedBy: currentUser?.name || 'User',
            updatedAt: nowIso,
          },
        ],
        isActive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setWorkspace((prev) => ({ ...prev, vehicles: [vehicle, ...prev.vehicles] }));

      if (isCloudMode && db && firebaseUser?.emailVerified) {
        setDoc(doc(db, 'vehicles', vehicle.id), {
          ...vehicle,
          ownerId: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((err) => console.warn('Cloud vehicle create fallback:', err));
      }

      recordAudit(
        'VEHICLE_CREATED',
        'Vehicle',
        vehicle.id,
        `Added ${vehicle.registrationNumber} (${vehicle.type}) at ₹${vehicle.ratePerKm}/km effective ${vehicle.effectiveFrom}.`
      );
      addToast({ title: 'Vehicle added', description: `${vehicle.registrationNumber} · ${vehicle.type}`, type: 'success' });
      return { ok: true };
    },
    [workspace.vehicles, currentUser, isCloudMode, firebaseUser, recordAudit, addToast]
  );

  const updateVehicle = useCallback(
    async (
      id: string,
      data: {
        registrationNumber: string;
        type: VehicleType;
        ratePerKm: number;
        effectiveFrom: string;
      }
    ): Promise<{ ok: boolean; error?: string }> => {
      const existing = workspace.vehicles.find((v) => v.id === id);
      if (!existing) return { ok: false, error: 'Vehicle not found.' };

      const cleanReg = sanitizeInput(data.registrationNumber, 30).toUpperCase();
      const normReg = normalizeVehicleReg(cleanReg);
      const conflict = workspace.vehicles.find((v) => v.id !== id && v.normalizedReg === normReg);
      if (conflict) {
        return {
          ok: false,
          error: `Registration ${conflict.registrationNumber} is already in use (${conflict.type}).`,
        };
      }

      const nowIso = new Date().toISOString();
      const rateChanged =
        Math.abs(existing.ratePerKm - data.ratePerKm) > 0.001 ||
        existing.effectiveFrom !== data.effectiveFrom;

      const updated: Vehicle = {
        ...existing,
        registrationNumber: cleanReg,
        normalizedReg: normReg,
        type: data.type,
        ratePerKm: round2(data.ratePerKm),
        effectiveFrom: data.effectiveFrom,
        rateHistory: rateChanged
          ? [
              {
                ratePerKm: round2(data.ratePerKm),
                effectiveFrom: data.effectiveFrom,
                updatedBy: currentUser?.name || 'User',
                updatedAt: nowIso,
              },
              ...existing.rateHistory,
            ].slice(0, 50)
          : existing.rateHistory,
        updatedAt: nowIso,
      };

      setWorkspace((prev) => ({
        ...prev,
        vehicles: prev.vehicles.map((v) => (v.id === id ? updated : v)),
      }));

      if (isCloudMode && db && firebaseUser?.emailVerified) {
        updateDoc(doc(db, 'vehicles', id), {
          registrationNumber: updated.registrationNumber,
          normalizedReg: updated.normalizedReg,
          type: updated.type,
          ratePerKm: updated.ratePerKm,
          effectiveFrom: updated.effectiveFrom,
          rateHistory: updated.rateHistory,
          updatedAt: serverTimestamp(),
        }).catch((err) => console.warn('Cloud vehicle update fallback:', err));
      }

      recordAudit(
        'VEHICLE_UPDATED',
        'Vehicle',
        id,
        `Updated ${updated.registrationNumber} (${updated.type}) · Rate ₹${updated.ratePerKm}/km (eff. ${updated.effectiveFrom}). Historical claims retain original rate snapshots.`
      );
      addToast({ title: 'Vehicle updated', description: updated.registrationNumber, type: 'success' });
      return { ok: true };
    },
    [workspace.vehicles, currentUser, isCloudMode, firebaseUser, recordAudit, addToast]
  );

  const toggleVehicleActive = useCallback(
    async (id: string) => {
      const target = workspace.vehicles.find((v) => v.id === id);
      if (!target) return;
      const nextActive = !target.isActive;
      setWorkspace((prev) => ({
        ...prev,
        vehicles: prev.vehicles.map((v) =>
          v.id === id ? { ...v, isActive: nextActive, updatedAt: new Date().toISOString() } : v
        ),
      }));
      if (isCloudMode && db && firebaseUser?.emailVerified) {
        updateDoc(doc(db, 'vehicles', id), {
          isActive: nextActive,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      recordAudit(
        nextActive ? 'VEHICLE_ACTIVATED' : 'VEHICLE_DEACTIVATED',
        'Vehicle',
        id,
        `${nextActive ? 'Activated' : 'Deactivated'} vehicle ${target.registrationNumber}.`
      );
      addToast({
        title: nextActive ? 'Vehicle activated' : 'Vehicle deactivated',
        description: target.registrationNumber,
        type: 'info',
      });
    },
    [workspace.vehicles, isCloudMode, firebaseUser, recordAudit, addToast]
  );

  // --- LOCATIONS CRUD ---
  const addLocation = useCallback(
    async (
      name: string,
      address?: string
    ): Promise<{ ok: boolean; location?: LocationItem; error?: string }> => {
      const clean = sanitizeInput(name, 160).replace(/\s+/g, ' ');
      if (!clean) return { ok: false, error: 'Location name is required.' };
      const norm = normalizeLocationName(clean);

      const dup = workspace.locations.find((l) => l.normalizedName === norm);
      if (dup) {
        return { ok: false, error: `Location "${dup.name}" already exists.` };
      }

      const nowIso = new Date().toISOString();
      const uid = currentUser?.uid || SEED_USER_ID;
      const loc: LocationItem = {
        id: genId('loc'),
        name: clean,
        normalizedName: norm,
        address: sanitizeInput(address || '', 240),
        isActive: true,
        createdBy: uid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setWorkspace((prev) => ({
        ...prev,
        locations: [...prev.locations, loc].sort((a, b) => a.name.localeCompare(b.name)),
      }));

      if (isCloudMode && db && firebaseUser?.emailVerified) {
        setDoc(doc(db, 'locations', loc.id), {
          ...loc,
          createdBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      recordAudit('LOCATION_CREATED', 'Location', loc.id, `Added site location "${loc.name}".`);
      return { ok: true, location: loc };
    },
    [workspace.locations, currentUser, isCloudMode, firebaseUser, recordAudit]
  );

  const updateLocation = useCallback(
    async (id: string, name: string, address?: string): Promise<{ ok: boolean; error?: string }> => {
      const clean = sanitizeInput(name, 160).replace(/\s+/g, ' ');
      if (!clean) return { ok: false, error: 'Location name is required.' };
      const norm = normalizeLocationName(clean);
      const dup = workspace.locations.find((l) => l.id !== id && l.normalizedName === norm);
      if (dup) return { ok: false, error: `Location "${dup.name}" already exists.` };

      const oldLoc = workspace.locations.find((l) => l.id === id);
      if (!oldLoc) return { ok: false, error: 'Location not found.' };

      const nowIso = new Date().toISOString();
      setWorkspace((prev) => ({
        ...prev,
        locations: prev.locations.map((l) =>
          l.id === id
            ? { ...l, name: clean, normalizedName: norm, address: sanitizeInput(address || '', 240), updatedAt: nowIso }
            : l
        ),
      }));

      recordAudit('LOCATION_UPDATED', 'Location', id, `Renamed "${oldLoc.name}" to "${clean}".`);
      return { ok: true };
    },
    [workspace.locations, recordAudit]
  );

  const toggleLocationActive = useCallback(
    async (id: string) => {
      const target = workspace.locations.find((l) => l.id === id);
      if (!target) return;
      setWorkspace((prev) => ({
        ...prev,
        locations: prev.locations.map((l) =>
          l.id === id ? { ...l, isActive: !l.isActive, updatedAt: new Date().toISOString() } : l
        ),
      }));
      recordAudit(
        target.isActive ? 'LOCATION_DEACTIVATED' : 'LOCATION_ACTIVATED',
        'Location',
        id,
        `${target.isActive ? 'Deactivated' : 'Reactivated'} location "${target.name}".`
      );
    },
    [workspace.locations, recordAudit]
  );

  const mergeLocations = useCallback(
    async (
      sourceId: string,
      targetId: string
    ): Promise<{ ok: boolean; updatedCount: number; error?: string }> => {
      if (sourceId === targetId) {
        return { ok: false, updatedCount: 0, error: 'Select two different locations to merge.' };
      }
      const src = workspace.locations.find((l) => l.id === sourceId);
      const dst = workspace.locations.find((l) => l.id === targetId);
      if (!src || !dst) return { ok: false, updatedCount: 0, error: 'Locations not found.' };

      let updatedCount = 0;
      const srcNorm = src.normalizedName;

      setWorkspace((prev) => {
        const nextEntries = prev.entries.map((e) => {
          let changed = false;
          const copy = { ...e };
          if (normalizeLocationName(e.fromLocation) === srcNorm) {
            copy.fromLocation = dst.name;
            changed = true;
          }
          if (normalizeLocationName(e.toLocation) === srcNorm) {
            copy.toLocation = dst.name;
            changed = true;
          }
          if (e.returnFrom && normalizeLocationName(e.returnFrom) === srcNorm) {
            copy.returnFrom = dst.name;
            changed = true;
          }
          if (e.returnTo && normalizeLocationName(e.returnTo) === srcNorm) {
            copy.returnTo = dst.name;
            changed = true;
          }
          if (changed) updatedCount += 1;
          return copy;
        });

        const nextRoutesMap = new Map<string, RouteDistance>();
        for (const r of prev.routeDistances) {
          const from = normalizeLocationName(r.fromLocation) === srcNorm ? dst.name : r.fromLocation;
          const to = normalizeLocationName(r.toLocation) === srcNorm ? dst.name : r.toLocation;
          if (normalizeLocationName(from) === normalizeLocationName(to)) continue;
          const key = buildBidirectionalRouteKey(from, to);
          const existing = nextRoutesMap.get(key);
          if (existing) {
            existing.usageCount += r.usageCount;
          } else {
            nextRoutesMap.set(key, { ...r, fromLocation: from, toLocation: to, routeKey: key });
          }
        }

        return {
          ...prev,
          locations: prev.locations.filter((l) => l.id !== sourceId),
          entries: nextEntries,
          routeDistances: Array.from(nextRoutesMap.values()),
        };
      });

      recordAudit(
        'LOCATIONS_MERGED',
        'Location',
        targetId,
        `Merged duplicate "${src.name}" into "${dst.name}" (${updatedCount} entries updated).`
      );
      addToast({
        title: 'Locations merged',
        description: `"${src.name}" merged into "${dst.name}".`,
        type: 'success',
      });
      return { ok: true, updatedCount };
    },
    [workspace.locations, recordAudit, addToast]
  );

  const bulkImportLocations = useCallback(
    async (rawLines: string): Promise<{ added: number; skipped: number }> => {
      const items = rawLines
        .split(/[\n,]+/)
        .map((s) => sanitizeInput(s, 160).replace(/\s+/g, ' '))
        .filter(Boolean);

      const seen = new Set(workspace.locations.map((l) => l.normalizedName));
      const nowIso = new Date().toISOString();
      const uid = currentUser?.uid || SEED_USER_ID;
      const toAdd: LocationItem[] = [];
      let skipped = 0;

      for (const name of items) {
        const norm = normalizeLocationName(name);
        if (seen.has(norm)) {
          skipped += 1;
          continue;
        }
        seen.add(norm);
        toAdd.push({
          id: genId('loc'),
          name,
          normalizedName: norm,
          isActive: true,
          createdBy: uid,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      if (toAdd.length > 0) {
        setWorkspace((prev) => ({
          ...prev,
          locations: [...prev.locations, ...toAdd].sort((a, b) => a.name.localeCompare(b.name)),
        }));
        recordAudit(
          'LOCATIONS_BULK_IMPORT',
          'Location',
          'bulk',
          `Bulk imported ${toAdd.length} unique locations (${skipped} duplicates skipped).`
        );
      }

      return { added: toAdd.length, skipped };
    },
    [workspace.locations, currentUser, recordAudit]
  );

  // --- ROUTE DISTANCE MASTER ---
  const upsertRouteDistance = useCallback(
    async (from: string, to: string, distanceKm: number) => {
      const cleanFrom = sanitizeInput(from, 160);
      const cleanTo = sanitizeInput(to, 160);
      if (!cleanFrom || !cleanTo || distanceKm < 0) return;

      const key = buildBidirectionalRouteKey(cleanFrom, cleanTo);
      const nowIso = new Date().toISOString();
      const uid = currentUser?.uid || SEED_USER_ID;

      setWorkspace((prev) => {
        const idx = prev.routeDistances.findIndex((r) => r.routeKey === key);
        if (idx >= 0) {
          return {
            ...prev,
            routeDistances: prev.routeDistances.map((r, i) =>
              i === idx
                ? { ...r, distanceKm: round2(distanceKm), updatedAt: nowIso }
                : r
            ),
          };
        }
        return {
          ...prev,
          routeDistances: [
            {
              id: genId('rt'),
              ownerId: uid,
              fromLocation: cleanFrom,
              toLocation: cleanTo,
              routeKey: key,
              distanceKm: round2(distanceKm),
              usageCount: 1,
              updatedAt: nowIso,
            },
            ...prev.routeDistances,
          ],
        };
      });
      addToast({ title: 'Route distance saved', description: `${cleanFrom} ↔ ${cleanTo}: ${distanceKm} km`, type: 'success' });
    },
    [currentUser, addToast]
  );

  const deleteRouteDistance = useCallback(
    async (id: string) => {
      setWorkspace((prev) => ({
        ...prev,
        routeDistances: prev.routeDistances.filter((r) => r.id !== id),
      }));
      addToast({ title: 'Route distance removed', type: 'info' });
    },
    [addToast]
  );

  // --- PROFILE & PASSWORD ---
  const updateProfile = useCallback(
    async (updates: Partial<UserProfile>) => {
      if (!currentUser) return;
      const nowIso = new Date().toISOString();
      const merged: UserProfile = {
        ...currentUser,
        name: updates.name !== undefined ? sanitizeInput(updates.name, 120) : currentUser.name,
        efNo: updates.efNo !== undefined ? sanitizeInput(updates.efNo, 20) : currentUser.efNo,
        department: updates.department !== undefined ? sanitizeInput(updates.department, 80) : currentUser.department,
        designation: updates.designation !== undefined ? sanitizeInput(updates.designation, 80) : currentUser.designation,
        employeeClass: updates.employeeClass || currentUser.employeeClass,
        reportingManager:
          updates.reportingManager !== undefined
            ? sanitizeInput(updates.reportingManager, 120)
            : currentUser.reportingManager,
        residence: updates.residence !== undefined ? sanitizeInput(updates.residence, 150) : currentUser.residence,
        office: updates.office !== undefined ? sanitizeInput(updates.office, 150) : currentUser.office,
        signatureDataUrl:
          updates.signatureDataUrl !== undefined
            ? updates.signatureDataUrl
            : currentUser.signatureDataUrl,
        updatedAt: nowIso,
      };

      setWorkspace((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.uid === currentUser.uid ? merged : u)),
        // Update draft claim months claimant snapshot
        claimMonths: prev.claimMonths.map((m) =>
          m.ownerId === currentUser.uid && (m.status === 'Draft' || m.status === 'Rejected')
            ? {
                ...m,
                claimantName: merged.name,
                claimantEfNo: merged.efNo,
                claimantDept: merged.department,
                claimantClass: merged.employeeClass,
                residence: merged.residence,
                office: merged.office,
              }
            : m
        ),
      }));

      if (isCloudMode && db && firebaseUser?.emailVerified) {
        updateDoc(doc(db, 'users', currentUser.uid), {
          name: merged.name,
          efNo: merged.efNo,
          department: merged.department,
          designation: merged.designation,
          employeeClass: merged.employeeClass,
          reportingManager: merged.reportingManager,
          residence: merged.residence,
          office: merged.office,
          signatureDataUrl: merged.signatureDataUrl || '',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      recordAudit('PROFILE_UPDATED', 'User', currentUser.uid, 'Updated employee profile details.');
      addToast({ title: 'Profile saved', type: 'success' });
    },
    [currentUser, isCloudMode, firebaseUser, recordAudit, addToast]
  );

  const updateMonthlyTargetLimit = useCallback(
    async (limit: number | null) => {
      if (!currentUser) return;
      const sanitizedLimit =
        limit === null
          ? null
          : Number.isFinite(limit) && limit > 0
          ? Math.min(10000000, round2(limit))
          : null;

      if (limit !== null && sanitizedLimit === null) {
        addToast({
          title: 'Invalid target limit',
          description: 'Please enter a valid positive rupee amount.',
          type: 'error',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const updatedUser: UserProfile = {
        ...currentUser,
        monthlyTargetLimit: sanitizedLimit,
        updatedAt: nowIso,
      };

      setWorkspace((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.uid === currentUser.uid ? updatedUser : u)),
      }));

      if (isCloudMode && db && firebaseUser?.emailVerified) {
        try {
          await updateDoc(doc(db, 'users', currentUser.uid), {
            monthlyTargetLimit: sanitizedLimit,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${currentUser.uid}`);
        }
      }

      recordAudit(
        'MONTHLY_TARGET_UPDATED',
        'User',
        currentUser.uid,
        sanitizedLimit !== null
          ? `Set monthly target spending limit to ₹${sanitizedLimit.toFixed(2)}.`
          : 'Cleared monthly target spending limit.'
      );
      addToast({
        title:
          sanitizedLimit !== null
            ? 'Monthly target spending limit saved'
            : 'Monthly target limit cleared',
        type: 'success',
      });
    },
    [currentUser, isCloudMode, firebaseUser, recordAudit, addToast]
  );

  const changePassword = useCallback(
    async (currentPwd: string, newPwd: string): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser) return { ok: false, error: 'Not authenticated.' };
      if (newPwd.length < 8) {
        return { ok: false, error: 'New password must be at least 8 characters long.' };
      }
      if (currentUser.passwordHash) {
        const matches = await verifyPassword(currentPwd, currentUser.passwordHash);
        if (!matches) {
          return { ok: false, error: 'Current password is incorrect.' };
        }
      }
      const nextHash = await hashPassword(newPwd);
      setWorkspace((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.uid === currentUser.uid
            ? { ...u, passwordHash: nextHash, updatedAt: new Date().toISOString() }
            : u
        ),
      }));
      recordAudit('PASSWORD_CHANGED', 'Auth', currentUser.uid, 'User updated account password.');
      addToast({ title: 'Password updated', type: 'success' });
      return { ok: true };
    },
    [currentUser, recordAudit, addToast]
  );

  // --- ADMIN OPERATIONS ---
  const adminUpsertUser = useCallback(
    async (
      input: Partial<UserProfile> & { email: string; name: string; efNo: string; role: UserRole },
      newPassword?: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const cleanEmail = input.email.trim().toLowerCase();
      if (!cleanEmail) return { ok: false, error: 'Email is required.' };
      const nowIso = new Date().toISOString();

      if (input.uid) {
        const existing = workspace.users.find((u) => u.uid === input.uid);
        if (!existing) return { ok: false, error: 'User not found.' };
        const hash = newPassword ? await hashPassword(newPassword) : existing.passwordHash;
        const updated: UserProfile = {
          ...existing,
          name: sanitizeInput(input.name, 120),
          email: cleanEmail,
          efNo: sanitizeInput(input.efNo, 20),
          department: sanitizeInput(input.department || existing.department, 80),
          designation: sanitizeInput(input.designation || existing.designation, 80),
          employeeClass: input.employeeClass || existing.employeeClass,
          reportingManager: sanitizeInput(input.reportingManager || existing.reportingManager, 120),
          role: input.role,
          canEditRate: Boolean(input.canEditRate),
          passwordHash: hash,
          updatedAt: nowIso,
        };
        setWorkspace((prev) => ({
          ...prev,
          users: prev.users.map((u) => (u.uid === updated.uid ? updated : u)),
        }));
        recordAudit('USER_UPDATED', 'User', updated.uid, `Admin updated ${updated.name} (${updated.role}).`);
        return { ok: true };
      } else {
        if (workspace.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
          return { ok: false, error: 'An employee with this email already exists.' };
        }
        const hash = await hashPassword(newPassword || DEFAULT_DEMO_PASSWORD);
        const created: UserProfile = {
          uid: genId('emp'),
          name: sanitizeInput(input.name, 120),
          email: cleanEmail,
          efNo: sanitizeInput(input.efNo, 20),
          department: sanitizeInput(input.department || 'Service', 80),
          designation: sanitizeInput(input.designation || 'Field Engineer', 80),
          employeeClass: input.employeeClass || 'Exe',
          reportingManager: sanitizeInput(input.reportingManager || '', 120),
          residence: sanitizeInput(input.residence || '', 150),
          office: sanitizeInput(input.office || 'Office', 150),
          role: input.role,
          canEditRate: Boolean(input.canEditRate),
          isActive: true,
          passwordHash: hash,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setWorkspace((prev) => ({ ...prev, users: [...prev.users, created] }));
        recordAudit('USER_CREATED', 'User', created.uid, `Admin created employee ${created.name} (E.F. ${created.efNo}, ${created.role}).`);
        return { ok: true };
      }
    },
    [workspace.users, recordAudit]
  );

  const adminToggleUserActive = useCallback(
    async (uid: string) => {
      const target = workspace.users.find((u) => u.uid === uid);
      if (!target) return;
      setWorkspace((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.uid === uid ? { ...u, isActive: !u.isActive, updatedAt: new Date().toISOString() } : u
        ),
      }));
      recordAudit(
        target.isActive ? 'USER_DISABLED' : 'USER_ENABLED',
        'User',
        uid,
        `Admin ${target.isActive ? 'disabled' : 'enabled'} ${target.name}.`
      );
    },
    [workspace.users, recordAudit]
  );

  const adminResetUserPassword = useCallback(
    async (uid: string, newPwd: string) => {
      const hash = await hashPassword(newPwd);
      setWorkspace((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.uid === uid ? { ...u, passwordHash: hash, updatedAt: new Date().toISOString() } : u
        ),
      }));
      recordAudit('USER_PASSWORD_RESET', 'Auth', uid, 'Admin reset user password.');
      addToast({ title: 'Password reset completed', type: 'success' });
    },
    [recordAudit, addToast]
  );

  const updateGlobalSettings = useCallback(
    async (updates: Partial<GlobalSettings>) => {
      const next: GlobalSettings = {
        ...workspace.settings,
        ...updates,
        updatedAt: new Date().toISOString(),
      };
      setWorkspace((prev) => ({ ...prev, settings: next }));
      if (isCloudMode && db && firebaseUser?.emailVerified) {
        setDoc(doc(db, 'settings', 'global'), {
          ...next,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      recordAudit(
        'SETTINGS_UPDATED',
        'Settings',
        'global',
        `Updated policy: Car ₹${next.defaultCarRate}/km, Bike ₹${next.defaultBikeRate}/km, Daily Limit ${next.dailyKmLimit} km.`
      );
      addToast({ title: 'Global settings saved', type: 'success' });
    },
    [workspace.settings, isCloudMode, firebaseUser, recordAudit, addToast]
  );

  const exportBackupData = useCallback((): WorkspaceBackup => {
    return {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      users: workspace.users,
      vehicles: workspace.vehicles,
      locations: workspace.locations,
      routeDistances: workspace.routeDistances,
      claimMonths: workspace.claimMonths,
      entries: workspace.entries,
      settings: workspace.settings,
      auditLogs: workspace.auditLogs,
    };
  }, [workspace]);

  const importBackupData = useCallback(
    async (backup: WorkspaceBackup): Promise<{ ok: boolean; error?: string }> => {
      if (
        !backup ||
        !Array.isArray(backup.users) ||
        !Array.isArray(backup.vehicles) ||
        !Array.isArray(backup.locations) ||
        !Array.isArray(backup.entries)
      ) {
        return { ok: false, error: 'Invalid backup JSON file structure.' };
      }
      setWorkspace((prev) => ({
        ...prev,
        users: backup.users,
        vehicles: backup.vehicles,
        locations: backup.locations,
        routeDistances: backup.routeDistances || [],
        claimMonths: backup.claimMonths || [],
        entries: backup.entries,
        settings: backup.settings || DEFAULT_SETTINGS,
        auditLogs: backup.auditLogs || prev.auditLogs,
      }));
      addToast({
        title: 'Backup restored',
        description: `Loaded ${backup.entries.length} claim entries and ${backup.locations.length} locations.`,
        type: 'success',
      });
      return { ok: true };
    },
    [addToast]
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
      setWorkspace((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      }));
      if (isCloudMode && db && firebaseUser?.emailVerified) {
        updateDoc(doc(db, 'notifications', id), { read: true }).catch((err) => {
          try {
            handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
          } catch {
            // offline fallback
          }
        });
      }
    },
    [isCloudMode, firebaseUser]
  );

  const toggleNotificationRead = useCallback(
    async (id: string) => {
      const target = workspace.notifications.find((n) => n.id === id);
      if (!target) return;
      const nextRead = !target.read;
      setWorkspace((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === id ? { ...n, read: nextRead } : n
        ),
      }));
      if (isCloudMode && db && firebaseUser?.emailVerified) {
        updateDoc(doc(db, 'notifications', id), { read: nextRead }).catch((err) => {
          try {
            handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
          } catch {
            // offline fallback
          }
        });
      }
    },
    [workspace.notifications, isCloudMode, firebaseUser]
  );

  const markAllNotificationsRead = useCallback(async () => {
    const unreadIds = userNotifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length === 0) return;
    const idSet = new Set(unreadIds);
    setWorkspace((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (idSet.has(n.id) ? { ...n, read: true } : n)),
    }));
    if (isCloudMode && db && firebaseUser?.emailVerified) {
      const firestore = db;
      await Promise.all(
        unreadIds.map((id) =>
          updateDoc(doc(firestore, 'notifications', id), { read: true }).catch(() => {})
        )
      );
    }
  }, [userNotifications, isCloudMode, firebaseUser]);

  const deleteNotification = useCallback(
    async (id: string) => {
      setWorkspace((prev) => ({
        ...prev,
        notifications: prev.notifications.filter((n) => n.id !== id),
      }));
      if (isCloudMode && db && firebaseUser?.emailVerified) {
        deleteDoc(doc(db, 'notifications', id)).catch((err) => {
          try {
            handleFirestoreError(err, OperationType.DELETE, `notifications/${id}`);
          } catch {
            // offline fallback
          }
        });
      }
    },
    [isCloudMode, firebaseUser]
  );

  const clearReadNotifications = useCallback(async () => {
    const readIds = userNotifications.filter((n) => n.read).map((n) => n.id);
    if (readIds.length === 0) return;
    const idSet = new Set(readIds);
    setWorkspace((prev) => ({
      ...prev,
      notifications: prev.notifications.filter((n) => !idSet.has(n.id)),
    }));
    if (isCloudMode && db && firebaseUser?.emailVerified) {
      const firestore = db;
      await Promise.all(
        readIds.map((id) => deleteDoc(doc(firestore, 'notifications', id)).catch(() => {}))
      );
    }
    addToast({ title: 'Cleared read alerts', type: 'info' });
  }, [userNotifications, isCloudMode, firebaseUser, addToast]);

  // Keep unused import check clean for getDocs
  void getDocs;

  const value: AppContextValue = {
    isReady,
    isCloudMode,
    currentUser,
    theme,
    toggleTheme,
    selectedMonthKey,
    setSelectedMonthKey,
    users: workspace.users,
    vehicles: workspace.vehicles,
    locations: workspace.locations,
    routeDistances: workspace.routeDistances,
    claimMonths: workspace.claimMonths,
    entries: workspace.entries,
    settings: workspace.settings,
    auditLogs: workspace.auditLogs,
    notifications: workspace.notifications,
    userNotifications,
    unreadNotificationCount,
    toasts,
    addToast,
    dismissToast,
    markNotificationRead,
    toggleNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    clearReadNotifications,
    loginWithEmail,
    loginWithGoogle,
    logout,
    requestPasswordReset,
    getOrCreateClaimMonth,
    getEntriesForMonth,
    saveClaimEntry,
    deleteClaimEntry,
    duplicateClaimEntry,
    loadFullOctoberDemo,
    importExcelEntries,
    submitClaimMonth,
    reviewClaimMonth,
    adminSetMonthStatus,
    addVehicle,
    updateVehicle,
    toggleVehicleActive,
    addLocation,
    updateLocation,
    toggleLocationActive,
    mergeLocations,
    bulkImportLocations,
    upsertRouteDistance,
    deleteRouteDistance,
    updateProfile,
    updateMonthlyTargetLimit,
    changePassword,
    adminUpsertUser,
    adminToggleUserActive,
    adminResetUserPassword,
    updateGlobalSettings,
    exportBackupData,
    importBackupData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
