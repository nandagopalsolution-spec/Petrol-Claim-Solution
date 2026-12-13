import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  RotateCcw,
  Eye,
  Clock,
  ShieldCheck,
  FileCheck2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ClaimMonth, ClaimStatus } from '../types';
import {
  formatDateDDMMYYYY,
  formatINR,
  formatKm,
  formatMonthLabel,
  sortEntriesChronologically,
} from '../utils/calculations';
import { ClaimSheetPreview } from '../components/ClaimSheetPreview';

export const ApprovalsPage: React.FC = () => {
  const {
    currentUser,
    claimMonths,
    entries,
    locations,
    users,
    settings,
    reviewClaimMonth,
  } = useApp();

  const [filterStage, setFilterStage] = useState<'pending' | 'all'>('pending');
  const [previewMonth, setPreviewMonth] = useState<ClaimMonth | null>(null);
  const [actionModal, setActionModal] = useState<{
    month: ClaimMonth;
    targetStatus: ClaimStatus;
    label: string;
    decisionKind?: 'returned' | 'rejected';
  } | null>(null);
  const [remarks, setRemarks] = useState('');

  const getNextAction = (m: ClaimMonth): { status: ClaimStatus; label: string } | null => {
    if (!currentUser) return null;
    if (m.status === 'Submitted' && (currentUser.role === 'Checker' || currentUser.role === 'Admin')) {
      return { status: 'Checked', label: 'Mark Checked (Chk By)' };
    }
    if (m.status === 'Checked' && (currentUser.role === 'Approver' || currentUser.role === 'Admin')) {
      return { status: 'Approved', label: 'Approve (App By)' };
    }
    if (m.status === 'Approved' && (currentUser.role === 'Approver' || currentUser.role === 'Admin')) {
      return { status: 'Issued', label: 'Issue Payment (Iss By)' };
    }
    return null;
  };

  const canReject = (m: ClaimMonth): boolean => {
    if (!currentUser) return false;
    if (m.status === 'Submitted' && (currentUser.role === 'Checker' || currentUser.role === 'Admin')) return true;
    if ((m.status === 'Checked' || m.status === 'Approved') && (currentUser.role === 'Approver' || currentUser.role === 'Admin')) return true;
    return false;
  };

  const visibleClaims = useMemo(() => {
    const sorted = [...claimMonths].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    if (filterStage === 'all') return sorted;
    return sorted.filter((m) => ['Submitted', 'Checked', 'Approved'].includes(m.status));
  }, [claimMonths, filterStage]);

  const handleConfirmAction = async () => {
    if (!actionModal) return;
    if (actionModal.targetStatus === 'Rejected' && !remarks.trim()) return;
    await reviewClaimMonth(
      actionModal.month.id,
      actionModal.targetStatus,
      remarks,
      actionModal.decisionKind
    );
    setActionModal(null);
    setRemarks('');
  };

  const previewEntries = useMemo(() => {
    if (!previewMonth) return [];
    return sortEntriesChronologically(
      entries.filter((e) => e.claimMonthId === previewMonth.id)
    );
  }, [previewMonth, entries]);

  const previewUser = useMemo(() => {
    if (!previewMonth) return null;
    return users.find((u) => u.uid === previewMonth.ownerId) || null;
  }, [previewMonth, users]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#E4002B] mb-1">
            APPROVAL WORKFLOW · {currentUser?.role.toUpperCase()}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            Claim approvals
          </h1>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setFilterStage('pending')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              filterStage === 'pending'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Pending queue
          </button>
          <button
            type="button"
            onClick={() => setFilterStage('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              filterStage === 'all'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            All claim months ({claimMonths.length})
          </button>
        </div>
      </div>

      {/* Workflow Guide */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-white">Sign-off chain:</span>
          <span>Draft</span>
          <span className="text-slate-400">→</span>
          <span>Submitted</span>
          <span className="text-slate-400">→</span>
          <span>Checked (Chk By)</span>
          <span className="text-slate-400">→</span>
          <span>Approved (App By)</span>
          <span className="text-slate-400">→</span>
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">Issued (Iss By)</span>
        </div>
        <div className="text-slate-500">
          Returned claims reopen in Draft with reviewer remarks.
        </div>
      </div>

      {/* Claims Queue */}
      {visibleClaims.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
          <FileCheck2 className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            No claims awaiting review
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Submitted monthly claims from field staff will appear here for digital sign-off.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleClaims.map((m) => {
            const nextAction = getNextAction(m);
            const rejectAllowed = canReject(m);
            return (
              <div
                key={m.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-slate-100 text-base">
                      {m.claimantName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">E.F. {m.claimantEfNo}</span>
                    <span aria-hidden="true">·</span>
                    <span>{m.claimantDept}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {formatMonthLabel(m.monthKey)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatINR(m.totalAmount)}
                    </span>
                    <span className="font-mono tabular-nums">{formatKm(m.totalKm)} km</span>
                    <span className="tabular-nums">{m.entryCount} entries</span>
                    <span className="font-semibold text-[#E4002B]">Stage: {m.status}</span>
                  </div>

                  {/* Digital Sign-off Trail */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Chk By:{' '}
                      {m.checkedBy
                        ? `${m.checkedBy.name} (${formatDateDDMMYYYY(m.checkedBy.signedAt.slice(0, 10))})`
                        : 'Pending'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" />
                      App By:{' '}
                      {m.approvedBy
                        ? `${m.approvedBy.name} (${formatDateDDMMYYYY(m.approvedBy.signedAt.slice(0, 10))})`
                        : 'Pending'}
                    </span>
                    <span>
                      Iss By:{' '}
                      {m.issuedBy
                        ? `${m.issuedBy.name} (${formatDateDDMMYYYY(m.issuedBy.signedAt.slice(0, 10))})`
                        : 'Pending'}
                    </span>
                  </div>

                  {m.remarks && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 italic pt-0.5">
                      Remarks: &ldquo;{m.remarks}&rdquo;
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewMonth(m)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View claim sheet
                  </button>

                  {nextAction && (
                    <button
                      type="button"
                      onClick={() => {
                        setRemarks('');
                        setActionModal({
                          month: m,
                          targetStatus: nextAction.status,
                          label: nextAction.label,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {nextAction.label}
                    </button>
                  )}

                  {rejectAllowed && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setRemarks('');
                          setActionModal({
                            month: m,
                            targetStatus: 'Rejected',
                            label: 'Return for correction',
                            decisionKind: 'returned',
                          });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-700 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Return for correction
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRemarks('');
                          setActionModal({
                            month: m,
                            targetStatus: 'Rejected',
                            label: 'Reject claim',
                            decisionKind: 'rejected',
                          });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-800 px-3 py-2 text-xs font-medium text-[#E4002B] hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Digital Sign-Off Confirmation Modal */}
      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-w-md w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#E4002B] mb-1">
              Digital Sign-Off
            </p>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {actionModal.label}
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {actionModal.month.claimantName} · {formatMonthLabel(actionModal.month.monthKey)} ·{' '}
              {formatINR(actionModal.month.totalAmount)}
            </p>

            <div className="mt-4">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Reviewer Remarks{' '}
                {actionModal.targetStatus === 'Rejected' && (
                  <span className="text-[#E4002B]">(required)</span>
                )}
              </label>
              <textarea
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={
                  actionModal.targetStatus === 'Rejected'
                    ? 'Specify corrections required before resubmission...'
                    : 'Optional verification note...'
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-[#E4002B] focus:outline-none"
              />
            </div>

            <p className="mt-3 text-[11px] text-slate-500">
              Signed by <strong>{currentUser?.name}</strong> on{' '}
              {formatDateDDMMYYYY(new Date().toISOString().slice(0, 10))}.
            </p>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionModal.targetStatus === 'Rejected' && !remarks.trim()}
                onClick={handleConfirmAction}
                className={`px-4 py-2 rounded-lg text-xs font-semibold text-white disabled:opacity-50 cursor-pointer ${
                  actionModal.decisionKind === 'returned'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : actionModal.targetStatus === 'Rejected'
                    ? 'bg-[#E4002B] hover:bg-[#C20024]'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {actionModal.decisionKind === 'returned'
                  ? 'Confirm Return'
                  : actionModal.decisionKind === 'rejected'
                  ? 'Confirm Rejection'
                  : 'Confirm Sign-Off'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Claim Sheet Preview */}
      {previewMonth && (
        <ClaimSheetPreview
          claimMonth={previewMonth}
          entries={previewEntries}
          locations={locations}
          settings={settings}
          user={previewUser}
          onClose={() => setPreviewMonth(null)}
        />
      )}
    </div>
  );
};
