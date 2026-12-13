import React, { useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  FileText,
  PlusCircle,
  Car,
  CheckSquare,
  BarChart3,
  Shield,
  UserCircle,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Bell,
  Cloud,
  HardDrive,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PWAInstallButton } from './PWAInstallButton';
import { OfflineIndicator } from './OfflineIndicator';
import { NotificationCenterPopover } from './NotificationCenterPopover';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: Array<'Employee' | 'Checker' | 'Approver' | 'Admin'>;
  badgeCount?: number;
}

export const Layout: React.FC = () => {
  const {
    currentUser,
    logout,
    theme,
    toggleTheme,
    isCloudMode,
    claimMonths,
    unreadNotificationCount,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const pendingApprovalsCount = useMemo(() => {
    if (!currentUser) return 0;
    if (currentUser.role === 'Checker') {
      return claimMonths.filter((m) => m.status === 'Submitted').length;
    }
    if (currentUser.role === 'Approver') {
      return claimMonths.filter((m) => m.status === 'Checked' || m.status === 'Approved').length;
    }
    if (currentUser.role === 'Admin') {
      return claimMonths.filter((m) =>
        ['Submitted', 'Checked', 'Approved'].includes(m.status)
      ).length;
    }
    return 0;
  }, [claimMonths, currentUser]);

  const navItems: NavItem[] = [
    { to: '/claims', label: 'My Claims', icon: FileText },
    { to: '/claims/new', label: 'New Claim', icon: PlusCircle },
    { to: '/masters', label: 'Vehicles & Locations', icon: Car },
    {
      to: '/approvals',
      label: 'Approvals',
      icon: CheckSquare,
      roles: ['Checker', 'Approver', 'Admin'],
      badgeCount: pendingApprovalsCount,
    },
    { to: '/reports', label: 'Reports', icon: BarChart3 },
    {
      to: '/notifications',
      label: 'Notifications',
      icon: Bell,
      badgeCount: unreadNotificationCount,
    },
    { to: '/admin', label: 'Admin Panel', icon: Shield, roles: ['Admin'] },
    { to: '/profile', label: 'Profile & Security', icon: UserCircle },
  ];

  const visibleNav = navItems.filter(
    (item) => !item.roles || (currentUser && item.roles.includes(currentUser.role))
  );

  const pageLabel = useMemo(() => {
    if (location.pathname.startsWith('/claims/new')) return 'My Claims / New Entry';
    if (location.pathname.includes('/edit')) return 'My Claims / Edit Entry';
    if (location.pathname.startsWith('/claims')) return 'My Claims / Claim Register';
    if (location.pathname.startsWith('/masters')) return 'Masters / Vehicles & Locations';
    if (location.pathname.startsWith('/approvals')) return 'Workflow / Approvals';
    if (location.pathname.startsWith('/reports')) return 'Analytics / Reports';
    if (location.pathname.startsWith('/notifications')) return 'Alerts / Notification Center';
    if (location.pathname.startsWith('/admin')) return 'Administration / Control Panel';
    if (location.pathname.startsWith('/profile')) return 'Account / Profile & Security';
    return 'Fujitec Petrol Claim';
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#0D1B2A] text-slate-200 select-none">
      {/* Top Corporate Brand */}
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded bg-[#E4002B] flex items-center justify-center font-bold text-white text-sm tracking-tight shrink-0">
            F
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-wider text-white whitespace-nowrap">
              FUJITEC CLAIMS
            </div>
            <div className="text-[11px] text-slate-400 truncate">Fujitec India Pvt. Ltd.</div>
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden text-slate-400 hover:text-white p-1"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/claims'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#E4002B] text-white'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`
              }
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badgeCount !== undefined && item.badgeCount > 0 && (
                <span className="text-xs font-mono font-semibold tabular-nums opacity-90">
                  {item.badgeCount}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom Storage Mode + User Profile & Logout */}
      <div className="p-4 border-t border-white/10 space-y-3">
        <div className="flex items-center gap-2 text-[11px] text-slate-400 px-1">
          {isCloudMode ? (
            <>
              <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">Firestore Cloud Sync</span>
            </>
          ) : (
            <>
              <HardDrive className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">Local Workspace · Offline Ready</span>
            </>
          )}
        </div>

        {currentUser && (
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
            <button
              onClick={() => {
                setMobileOpen(false);
                navigate('/profile');
              }}
              className="min-w-0 text-left hover:opacity-90 transition-opacity"
            >
              <div className="text-sm font-semibold text-white truncate">{currentUser.name}</div>
              <div className="text-xs text-slate-400 truncate">
                {currentUser.department} · {currentUser.role}
              </div>
            </button>
            <button
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F3F5F8] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-30 no-print">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{SidebarContent}</div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Top Utility Bar */}
        <header className="no-print sticky top-0 z-20 h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 truncate">
              {pageLabel}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton />

            {/* Notification Center Popover */}
            <NotificationCenterPopover />

            {/* Light/Dark Theme Switch */}
            <button
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Active Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <OfflineIndicator />
    </div>
  );
};
