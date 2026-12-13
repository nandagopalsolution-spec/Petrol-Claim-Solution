import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCircle2,
  RotateCcw,
  XCircle,
  Send,
  FileCheck2,
  Info,
  ArrowRight,
  Check,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AppNotification, NotificationCategory } from '../types';
import { formatDateDDMMYYYY, formatINR, formatMonthLabel } from '../utils/calculations';

type PopoverFilter = 'all' | 'unread' | 'action' | 'approved';

const CATEGORY_META: Record<
  NotificationCategory,
  { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  approved: {
    label: 'Approved',
    colorClass: 'text-emerald-700 dark:text-emerald-400',
    Icon: CheckCircle2,
  },
  issued: {
    label: 'Issued',
    colorClass: 'text-emerald-800 dark:text-emerald-300',
    Icon: CheckCircle2,
  },
  checked: {
    label: 'Checked',
    colorClass: 'text-sky-700 dark:text-sky-400',
    Icon: FileCheck2,
  },
  returned: {
    label: 'Returned for Correction',
    colorClass: 'text-amber-700 dark:text-amber-400',
    Icon: RotateCcw,
  },
  rejected: {
    label: 'Rejected',
    colorClass: 'text-[#E4002B]',
    Icon: XCircle,
  },
  submitted: {
    label: 'Submitted',
    colorClass: 'text-slate-700 dark:text-slate-300',
    Icon: Send,
  },
  system: {
    label: 'Update',
    colorClass: 'text-slate-600 dark:text-slate-400',
    Icon: Info,
  },
};

function formatShortTimestamp(iso: string): string {
  const datePart = iso.slice(0, 10);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return formatDateDDMMYYYY(datePart);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${formatDateDDMMYYYY(datePart)} · ${hh}:${mm}`;
}

export const NotificationCenterPopover: React.FC = () => {
  const {
    userNotifications,
    unreadNotificationCount,
    setSelectedMonthKey,
    markNotificationRead,
    toggleNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
  } = useApp();

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<PopoverFilter>('all');
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const filtered = useMemo(() => {
    return userNotifications.filter((n) => {
      if (filter === 'unread') return !n.read;
      if (filter === 'action') return n.category === 'returned' || n.category === 'rejected';
      if (filter === 'approved') {
        return n.category === 'approved' || n.category === 'issued' || n.category === 'checked';
      }
      return true;
    });
  }, [userNotifications, filter]);

  const handleOpenClaim = async (n: AppNotification) => {
    if (!n.read) {
      await markNotificationRead(n.id);
    }
    if (n.monthKey) {
      setSelectedMonthKey(n.monthKey);
    }
    setOpen(false);
    if (n.category === 'submitted' && n.recipientRole) {
      navigate('/approvals');
    } else {
      navigate('/claims');
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={
          unreadNotificationCount > 0
            ? `Notifications (${unreadNotificationCount} unread)`
            : 'Notifications'
        }
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unreadNotificationCount > 0 && (
          <span className="text-[11px] font-mono font-bold tabular-nums text-[#E4002B]">
            {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[390px] max-w-[calc(100vw-1.5rem)] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden z-40">
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                Notification center
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {unreadNotificationCount} unread · {userNotifications.length} total
              </p>
            </div>
            {unreadNotificationCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllNotificationsRead()}
                className="text-xs font-medium text-[#E4002B] hover:underline whitespace-nowrap cursor-pointer"
              >
                Mark all read
              </button>
            )}
          </div>

          {/* Quick Filters */}
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800">
              {(
                [
                  ['all', 'All'],
                  ['unread', 'Unread'],
                  ['action', 'Action Needed'],
                  ['approved', 'Approved'],
                ] as Array<[PopoverFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`flex-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    filter === key
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Items */}
          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  No alerts in this view
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Claim approval, return, and rejection updates appear here automatically.
                </p>
              </div>
            ) : (
              filtered.slice(0, 8).map((n) => {
                const meta = CATEGORY_META[n.category] || CATEGORY_META.system;
                const Icon = meta.Icon;
                const isActionNeeded = n.category === 'returned' || n.category === 'rejected';
                return (
                  <div
                    key={n.id}
                    className={`px-4 py-3 transition-colors ${
                      n.read
                        ? 'bg-white dark:bg-slate-900'
                        : 'bg-slate-50/90 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${meta.colorClass}`} />
                        <span className={meta.colorClass}>{meta.label}</span>
                        {!n.read && (
                          <>
                            <span className="text-slate-400" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-[#E4002B] font-semibold">Unread</span>
                          </>
                        )}
                      </div>
                      <span className="text-[10px] font-mono tabular-nums text-slate-400 whitespace-nowrap">
                        {formatShortTimestamp(n.createdAt)}
                      </span>
                    </div>

                    <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {n.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-snug">
                      {n.message}
                    </p>

                    {(n.monthKey || n.claimAmount !== undefined || n.actorName) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {n.monthKey && <span>{formatMonthLabel(n.monthKey)}</span>}
                        {n.claimAmount !== undefined && (
                          <>
                            {n.monthKey && <span aria-hidden="true">·</span>}
                            <span className="font-mono font-medium tabular-nums text-slate-700 dark:text-slate-300">
                              {formatINR(n.claimAmount)}
                            </span>
                          </>
                        )}
                        {n.actorName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>By {n.actorName}</span>
                          </>
                        )}
                      </div>
                    )}

                    {n.remarks && (
                      <div className="mt-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                        <span className="font-semibold">Remarks:</span> {n.remarks}
                      </div>
                    )}

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      {n.monthKey ? (
                        <button
                          type="button"
                          onClick={() => void handleOpenClaim(n)}
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                            isActionNeeded
                              ? 'text-[#E4002B] hover:underline'
                              : 'text-slate-800 dark:text-slate-200 hover:text-[#E4002B]'
                          }`}
                        >
                          {isActionNeeded ? 'Fix & Resubmit' : 'Open Claim'}
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      ) : (
                        <span />
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void toggleNotificationRead(n.id)}
                          title={n.read ? 'Mark as unread' : 'Mark as read'}
                          className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          {n.read ? 'Unread' : 'Read'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteNotification(n.id)}
                          title="Dismiss alert"
                          aria-label="Dismiss alert"
                          className="p-1 rounded text-slate-400 hover:text-[#E4002B] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/notifications');
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#E4002B] hover:underline whitespace-nowrap cursor-pointer"
            >
              Open Notification Center
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
