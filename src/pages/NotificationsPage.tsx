import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCircle2,
  RotateCcw,
  XCircle,
  FileCheck2,
  Send,
  Info,
  Search,
  CheckCheck,
  Trash2,
  ArrowRight,
  MailOpen,
  Mail,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AppNotification, NotificationCategory } from '../types';
import { formatDateDDMMYYYY, formatINR, formatMonthLabel } from '../utils/calculations';

type PageFilter = 'all' | 'unread' | 'approved' | 'returned' | 'rejected' | 'workflow';

const CATEGORY_CONFIG: Record<
  NotificationCategory,
  { label: string; textClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  approved: {
    label: 'Approved',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    Icon: CheckCircle2,
  },
  issued: {
    label: 'Payment Issued',
    textClass: 'text-emerald-800 dark:text-emerald-300',
    Icon: CheckCircle2,
  },
  checked: {
    label: 'Checked',
    textClass: 'text-sky-700 dark:text-sky-400',
    Icon: FileCheck2,
  },
  returned: {
    label: 'Returned for Correction',
    textClass: 'text-amber-700 dark:text-amber-400',
    Icon: RotateCcw,
  },
  rejected: {
    label: 'Rejected',
    textClass: 'text-[#E4002B]',
    Icon: XCircle,
  },
  submitted: {
    label: 'Submitted for Review',
    textClass: 'text-slate-700 dark:text-slate-300',
    Icon: Send,
  },
  system: {
    label: 'System Notice',
    textClass: 'text-slate-600 dark:text-slate-400',
    Icon: Info,
  },
};

function formatDateTime(iso: string): string {
  const datePart = iso.slice(0, 10);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return formatDateDDMMYYYY(datePart);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${formatDateDDMMYYYY(datePart)} · ${hh}:${mm}`;
}

export const NotificationsPage: React.FC = () => {
  const {
    userNotifications,
    unreadNotificationCount,
    setSelectedMonthKey,
    markNotificationRead,
    toggleNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    clearReadNotifications,
  } = useApp();

  const [filter, setFilter] = useState<PageFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();

  const stats = useMemo(() => {
    const actionRequired = userNotifications.filter(
      (n) => n.category === 'returned' || n.category === 'rejected'
    ).length;
    const approvedCount = userNotifications.filter(
      (n) => n.category === 'approved' || n.category === 'issued'
    ).length;
    const readCount = userNotifications.filter((n) => n.read).length;
    return { actionRequired, approvedCount, readCount };
  }, [userNotifications]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return userNotifications.filter((n) => {
      if (filter === 'unread' && n.read) return false;
      if (filter === 'approved' && n.category !== 'approved' && n.category !== 'issued') {
        return false;
      }
      if (filter === 'returned' && n.category !== 'returned') return false;
      if (filter === 'rejected' && n.category !== 'rejected') return false;
      if (
        filter === 'workflow' &&
        n.category !== 'checked' &&
        n.category !== 'submitted' &&
        n.category !== 'system'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.message.toLowerCase().includes(q) ||
        (n.remarks || '').toLowerCase().includes(q) ||
        (n.actorName || '').toLowerCase().includes(q) ||
        (n.monthKey ? formatMonthLabel(n.monthKey).toLowerCase().includes(q) : false)
      );
    });
  }, [userNotifications, filter, searchQuery]);

  const handleOpenClaim = async (n: AppNotification) => {
    if (!n.read) await markNotificationRead(n.id);
    if (n.monthKey) setSelectedMonthKey(n.monthKey);
    if (n.category === 'submitted' && n.recipientRole) {
      navigate('/approvals');
    } else {
      navigate('/claims');
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#E4002B] mb-1">
            CLAIM ALERTS &amp; UPDATES
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            Notification center
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={unreadNotificationCount === 0}
            onClick={() => void markAllNotificationsRead()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Mark all read
          </button>
          <button
            type="button"
            disabled={stats.readCount === 0}
            onClick={() => void clearReadNotifications()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear read ({stats.readCount})
          </button>
        </div>
      </div>

      {/* Summary Counters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Unread alerts</p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {unreadNotificationCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Out of {userNotifications.length} total notifications
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Action required (Returned / Rejected)
          </p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#E4002B]">
            {stats.actionRequired}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Requires revision and resubmission
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Approved &amp; Issued
          </p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {stats.approvedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Signed off by Approver / Accounts
          </p>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {(
            [
              ['all', 'All'],
              ['unread', 'Unread'],
              ['approved', 'Approved'],
              ['returned', 'Returned'],
              ['rejected', 'Rejected'],
              ['workflow', 'Workflow'],
            ] as Array<[PageFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                filter === key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search month, remarks, reviewer..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
          />
        </div>
      </div>

      {/* Notifications List */}
      {filteredList.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
          <Bell className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            No matching notifications
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Whenever a Checker, Approver, or Admin approves, rejects, or returns your transport
            claim for correction, the full decision and remarks will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredList.map((n) => {
            const cfg = CATEGORY_CONFIG[n.category] || CATEGORY_CONFIG.system;
            const Icon = cfg.Icon;
            const isActionNeeded = n.category === 'returned' || n.category === 'rejected';

            return (
              <div
                key={n.id}
                className={`rounded-xl border p-5 transition-colors ${
                  n.read
                    ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    {/* Metadata line (zero-pill unboxed typography) */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className={`inline-flex items-center gap-1 font-semibold ${cfg.textClass}`}>
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        {cfg.label}
                      </span>
                      {!n.read && (
                        <>
                          <span className="text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-semibold text-[#E4002B]">Unread</span>
                        </>
                      )}
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {formatDateTime(n.createdAt)}
                      </span>
                      {n.actorName && (
                        <>
                          <span className="text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-600 dark:text-slate-400">
                            Reviewer: {n.actorName}
                          </span>
                        </>
                      )}
                    </div>

                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {n.title}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {n.message}
                    </p>

                    {(n.monthKey || n.claimAmount !== undefined) && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                        {n.monthKey && (
                          <span>
                            Claim period:{' '}
                            <strong className="text-slate-800 dark:text-slate-200">
                              {formatMonthLabel(n.monthKey)}
                            </strong>
                          </span>
                        )}
                        {n.claimAmount !== undefined && (
                          <>
                            {n.monthKey && <span aria-hidden="true">·</span>}
                            <span>
                              Amount:{' '}
                              <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                                {formatINR(n.claimAmount)}
                              </strong>
                            </span>
                          </>
                        )}
                      </div>
                    )}

                    {n.remarks && (
                      <div className="mt-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          Reviewer remarks:
                        </span>{' '}
                        {n.remarks}
                      </div>
                    )}
                  </div>

                  {/* Action Controls */}
                  <div className="flex flex-wrap sm:flex-col items-stretch sm:items-end gap-2 shrink-0">
                    {n.monthKey && (
                      <button
                        type="button"
                        onClick={() => void handleOpenClaim(n)}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          isActionNeeded
                            ? 'bg-[#E4002B] text-white hover:bg-[#C20024]'
                            : 'bg-[#0D1B2A] dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-[#16283D] dark:hover:bg-white'
                        }`}
                      >
                        {isActionNeeded
                          ? 'Fix & Resubmit Claim'
                          : n.category === 'submitted' && n.recipientRole
                          ? 'Review in Approvals'
                          : 'View Claim Sheet'}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void toggleNotificationRead(n.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        {n.read ? <Mail className="w-3.5 h-3.5" /> : <MailOpen className="w-3.5 h-3.5" />}
                        {n.read ? 'Mark unread' : 'Mark read'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteNotification(n.id)}
                        aria-label="Dismiss notification"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-[#E4002B] hover:border-red-300 dark:hover:border-red-800 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Dismiss
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
