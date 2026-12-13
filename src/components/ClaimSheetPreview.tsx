import React from 'react';
import { X, Printer, FileSpreadsheet, FileDown } from 'lucide-react';
import { ClaimEntry, ClaimMonth, GlobalSettings, LocationItem, UserProfile } from '../types';
import {
  calculateMonthlySummary,
  formatDateDDMMYYYY,
  formatKm,
  formatMonthLabel,
  paginateEntriesForPrint,
} from '../utils/calculations';
import { exportPetrolClaimExcel } from '../utils/excelExport';
import { exportPetrolClaimPDF } from '../utils/pdfExport';
import { FUJITEC_LOGO_URL } from '../utils/reportLogo';

interface ClaimSheetPreviewProps {
  claimMonth: ClaimMonth;
  entries: ClaimEntry[];
  locations: LocationItem[];
  settings: GlobalSettings;
  user?: UserProfile | null;
  periodLabel?: string;
  fileSuffix?: string;
  onClose: () => void;
}

/**
 * Formats numbers matching the corporate sheet style (e.g., 1,020 or 1,020.50).
 */
function formatSheetNumber(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasFraction = Math.abs(safe - Math.round(safe)) > 0.001;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(safe);
}

function formatSheetRupee(amount: number): string {
  return `₹ ${formatSheetNumber(amount)}`;
}

export const ClaimSheetPreview: React.FC<ClaimSheetPreviewProps> = ({
  claimMonth,
  entries,
  locations,
  settings,
  user,
  periodLabel,
  fileSuffix,
  onClose,
}) => {
  const summary = calculateMonthlySummary(entries, settings.defaultCarRate);
  const pages = paginateEntriesForPrint(entries);
  const resolvedPeriodLabel = periodLabel || formatMonthLabel(claimMonth.monthKey);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs overflow-y-auto p-3 sm:p-6">
      <div className="max-w-[900px] mx-auto">
        {/* Toolbar (hidden on print) */}
        <div className="no-print sticky top-0 z-10 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3 shadow-md">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#E4002B]">
              Official Claim Preview
            </p>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {claimMonth.claimantName} · {resolvedPeriodLabel} ({pages.length}{' '}
              {pages.length === 1 ? 'page' : 'pages'})
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() =>
                void exportPetrolClaimExcel({
                  claimMonth,
                  entries,
                  locations,
                  settings,
                  user,
                  periodLabel: resolvedPeriodLabel,
                  fileSuffix,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Excel (.xlsx)
            </button>
            <button
              onClick={() =>
                void exportPetrolClaimPDF({
                  claimMonth,
                  entries,
                  settings,
                  user,
                  periodLabel: resolvedPeriodLabel,
                  fileSuffix,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5 text-[#E4002B]" />
              PDF (.pdf)
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D1B2A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#16283D] whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4
            </button>
            <button
              onClick={onClose}
              aria-label="Close preview"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Pages */}
        <div className="space-y-6">
          {pages.map((page, pIdx) => {
            const isFirstPage = pIdx === 0;
            const isLastPage = pIdx === pages.length - 1;
            const totalSlots = page.maxRows; // 25 on Page 1, 38 on Page 2+

            return (
              <div
                key={page.pageNumber}
                className={`bg-white text-black px-5 py-4 sm:px-7 sm:py-5 shadow-lg border border-slate-300 text-[11px] leading-tight ${
                  pIdx > 0 ? 'print-page-break' : ''
                }`}
                style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
              >
                {isFirstPage ? (
                  <>
                    {/* Top Row: FUJITEC Logo (left) + Centered Underlined Corporate Titles */}
                    <div className="grid grid-cols-12 items-start gap-2 mb-2">
                      <div className="col-span-3 pt-1">
                        <img
                          src={FUJITEC_LOGO_URL}
                          alt="Fujitec India Logo"
                          referrerPolicy="no-referrer"
                          className="h-9 sm:h-10 w-auto max-w-full object-contain"
                        />
                      </div>
                      <div
                        className="col-span-6 text-center leading-snug"
                        style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
                      >
                        <div className="text-[13px] sm:text-[14px] font-bold tracking-tight">
                          {settings.companyName
                            ? `${settings.companyName.replace(/,\s*$/, '')},`
                            : 'FUJITEC INDIA PVT.LTD.,'}
                        </div>
                        <div className="text-[11px] sm:text-[12px] font-bold underline underline-offset-2 mt-0.5">
                          CLAIM FOR TRANSPORT REIMBURSEMENT
                        </div>
                        <div className="text-[11px] font-bold underline underline-offset-2 mt-0.5">
                          SUMMARY OF CLAIM
                        </div>
                      </div>
                      <div className="col-span-3" />
                    </div>

                    {/* Claimant Details (Left, Unboxed) + Approval & Class/Rate Boxes (Right) */}
                    <div className="grid grid-cols-12 gap-3 mb-2">
                      {/* Left: Unboxed Claimant Information */}
                      <div className="col-span-8 flex flex-col justify-between pt-3 pb-1">
                        <div className="space-y-2.5 text-[12px] font-bold">
                          <div>Name of Claimant: {claimMonth.claimantName}</div>
                          <div className="flex flex-wrap gap-x-16 gap-y-1">
                            <span>E.F.No: {claimMonth.claimantEfNo}</span>
                            <span>Dept: {claimMonth.claimantDept}</span>
                          </div>
                        </div>

                        <div
                          className="mt-4 space-y-1.5 text-[11px] font-bold"
                          style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
                        >
                          <div>Residence to : (Mileage (KM))</div>
                          <div>Office : (Bus/ Auto (RS))</div>
                          <div className="pt-0.5">
                            Vehicle No:&nbsp;&nbsp;&nbsp;{claimMonth.vehicleNo || '—'}
                          </div>
                        </div>
                      </div>

                      {/* Right: Approval Boxes + Class/Rate Header Box (no numeric rates printed) */}
                      <div className="col-span-4 space-y-3">
                        <table
                          className="w-full border-collapse border border-black text-center text-[9.5px]"
                          style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
                        >
                          <thead>
                            <tr>
                              <th className="border border-black py-1 px-1 font-normal w-1/3">
                                App By
                              </th>
                              <th className="border border-black py-1 px-1 font-normal w-1/3">
                                Chk By
                              </th>
                              <th className="border border-black py-1 px-1 font-normal w-1/3">
                                Iss By
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr className="h-7">
                              <td className="border border-black px-0.5 py-0.5 text-[8px] align-middle">
                                {claimMonth.approvedBy ? (
                                  <>
                                    <div className="font-semibold leading-tight">
                                      {claimMonth.approvedBy.name}
                                    </div>
                                    <div>
                                      {formatDateDDMMYYYY(
                                        claimMonth.approvedBy.signedAt.slice(0, 10)
                                      )}
                                    </div>
                                  </>
                                ) : (
                                  ''
                                )}
                              </td>
                              <td className="border border-black px-0.5 py-0.5 text-[8px] align-middle">
                                {claimMonth.checkedBy ? (
                                  <>
                                    <div className="font-semibold leading-tight">
                                      {claimMonth.checkedBy.name}
                                    </div>
                                    <div>
                                      {formatDateDDMMYYYY(
                                        claimMonth.checkedBy.signedAt.slice(0, 10)
                                      )}
                                    </div>
                                  </>
                                ) : (
                                  ''
                                )}
                              </td>
                              <td className="border border-black px-0.5 py-0.5 text-[8px] align-middle">
                                {claimMonth.issuedBy ? (
                                  <>
                                    <div className="font-semibold leading-tight">
                                      {claimMonth.issuedBy.name}
                                    </div>
                                    <div>
                                      {formatDateDDMMYYYY(
                                        claimMonth.issuedBy.signedAt.slice(0, 10)
                                      )}
                                    </div>
                                  </>
                                ) : (
                                  ''
                                )}
                              </td>
                            </tr>
                          </tbody>
                        </table>

                        {/* Class / Rate Header Box — exact format with Exe/Gen & no 4/2.50 numbers */}
                        <div className="border border-black px-2 py-1.5 min-h-[82px]">
                          <div className="text-[11px] font-bold underline underline-offset-2">
                            Class/Rate of Claim per km Rs.:
                          </div>
                          <div className="mt-1.5 flex items-center justify-between pr-2 text-[11px] font-bold">
                            <span className="underline underline-offset-2">Class</span>
                            <span className="underline underline-offset-2">Car</span>
                            <span className="underline underline-offset-2">Motor Cycle</span>
                          </div>
                          <div className="mt-1.5 space-y-1.5 text-[11px] font-bold">
                            <div className="underline underline-offset-2">Exe</div>
                            <div className="underline underline-offset-2">Gen</div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Centered SUMMARY OF CLAIM Heading */}
                    <div className="text-center text-[14px] font-bold underline underline-offset-2 mb-1">
                      SUMMARY OF CLAIM
                    </div>

                    {/* Thick-Bordered Two-Column Summary Box */}
                    <div
                      className="border-[1.5px] border-black grid grid-cols-12 mb-3 bg-white"
                      style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
                    >
                      <div className="col-span-8 border-r-[1.5px] border-black px-2 py-1.5 space-y-1.5 text-[11px] font-bold">
                        <div className="flex items-baseline">
                          <span className="w-24 shrink-0">1. Bus</span>
                          <span className="mr-3">:</span>
                          <span className="tabular-nums">
                            {summary.busTotal > 0 ? formatSheetRupee(summary.busTotal) : ''}
                          </span>
                        </div>
                        <div className="flex items-baseline">
                          <span className="w-24 shrink-0">2. Train</span>
                          <span className="mr-3">:</span>
                          <span className="tabular-nums">
                            {summary.trainTotal > 0 ? formatSheetRupee(summary.trainTotal) : ''}
                          </span>
                        </div>
                        <div className="flex items-baseline">
                          <span className="w-24 shrink-0">3. Taxi /Auto:</span>
                          <span className="tabular-nums ml-1">
                            {summary.taxiAutoTotal > 0
                              ? formatSheetRupee(summary.taxiAutoTotal)
                              : ''}
                          </span>
                        </div>
                        <div className="flex items-baseline">
                          <span className="w-24 shrink-0">4. Parking</span>
                          <span className="mr-3">:</span>
                          <span className="tabular-nums">
                            {summary.parkingTotal > 0 ? formatSheetRupee(summary.parkingTotal) : ''}
                          </span>
                        </div>
                        {summary.othersTotal > 0 && (
                          <div className="flex items-baseline">
                            <span className="w-24 shrink-0">5. Others</span>
                            <span className="mr-3">:</span>
                            <span className="tabular-nums">
                              {formatSheetRupee(summary.othersTotal)}
                            </span>
                          </div>
                        )}
                        <div className="flex items-baseline pt-0.5 text-[12px]">
                          <span className="w-24 shrink-0">Total</span>
                          <span className="mr-3">:</span>
                          <span className="tabular-nums">
                            {formatSheetRupee(summary.grandTotal)}
                          </span>
                        </div>
                      </div>

                      <div className="col-span-4 px-2 py-1.5 text-[10.5px] font-bold">
                        <div className="leading-snug">
                          For Mileage Claim Computation Only Total Amount Claimed =
                        </div>
                        <div className="mt-2 flex items-baseline gap-6 text-[12px]">
                          <span>RS:</span>
                          <span className="tabular-nums">
                            {formatSheetRupee(summary.mileageAmount)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  /* Page 2+ Top-Left Fujitec Logo Only (Exact Match) */
                  <div className="mb-2">
                    <img
                      src={FUJITEC_LOGO_URL}
                      alt="Fujitec India Logo"
                      referrerPolicy="no-referrer"
                      className="h-8 sm:h-9 w-auto object-contain"
                    />
                  </div>
                )}

                {/* Entries Table (Exact Corporate Grid) */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-black text-[10.5px]">
                    <thead style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>
                      <tr className="text-center font-bold text-[10px]">
                        <th rowSpan={2} className="border border-black px-1 py-1.5 w-[78px]">
                          Date
                        </th>
                        <th colSpan={4} className="border border-black px-1 py-1">
                          Destination
                        </th>
                        <th rowSpan={2} className="border border-black px-1 py-1 w-[54px]">
                          Parking
                          <br />
                          (Rs.)
                        </th>
                        <th rowSpan={2} className="border border-black px-1 py-1 w-[46px]">
                          Others
                          <br />
                          (Rs.)
                        </th>
                        <th colSpan={3} className="border border-black px-1 py-1">
                          Mileage (Km)
                          <br />
                          Odometer
                        </th>
                      </tr>
                      <tr className="text-center font-bold text-[9.5px]">
                        <th className="border border-black px-1 py-0.5">From</th>
                        <th className="border border-black px-1 py-0.5">To</th>
                        <th className="border border-black px-1 py-0.5">From</th>
                        <th className="border border-black px-1 py-0.5">To</th>
                        <th className="border border-black px-1 py-0.5 w-[44px]">From</th>
                        <th className="border border-black px-1 py-0.5 w-[44px]">To</th>
                        <th className="border border-black px-1 py-0.5 w-[56px]">Net Claim</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from({ length: totalSlots }).map((_, idx) => {
                        const e = page.rows[idx];
                        return (
                          <tr key={idx} className="h-[22px]">
                            <td className="border border-black px-1 py-0.5 tabular-nums whitespace-nowrap">
                              {e ? formatDateDDMMYYYY(e.date) : ''}
                            </td>
                            <td className="border border-black px-1 py-0.5">
                              {e?.fromLocation || ''}
                            </td>
                            <td className="border border-black px-1 py-0.5">
                              {e?.toLocation || ''}
                            </td>
                            <td className="border border-black px-1 py-0.5">
                              {e?.returnFrom || ''}
                            </td>
                            <td className="border border-black px-1 py-0.5">
                              {e?.returnTo || ''}
                            </td>
                            <td className="border border-black px-1 py-0.5 tabular-nums">
                              {e
                                ? e.parking > 0
                                  ? formatSheetNumber(e.parking)
                                  : isFirstPage
                                  ? '0'
                                  : ''
                                : ''}
                            </td>
                            <td className="border border-black px-1 py-0.5 tabular-nums">
                              {e && e.others > 0 ? formatSheetNumber(e.others) : ''}
                            </td>
                            <td className="border border-black px-1 py-0.5 text-center tabular-nums">
                              {e?.odometerFrom ?? ''}
                            </td>
                            <td className="border border-black px-1 py-0.5 text-center tabular-nums">
                              {e?.odometerTo ?? ''}
                            </td>
                            <td className="border border-black px-1 py-0.5 text-center tabular-nums">
                              {e ? formatKm(e.netKm) : ''}
                            </td>
                          </tr>
                        );
                      })}

                      {/* Page Parking & Others Subtotal Row */}
                      <tr className="h-[22px]">
                        <td className="border border-black px-1" />
                        <td className="border border-black px-1" />
                        <td className="border border-black px-1" />
                        <td className="border border-black px-1" />
                        <td className="border border-black px-1" />
                        <td className="border border-black px-1 tabular-nums text-[11px]">
                          {page.subTotalParking > 0 ? formatSheetNumber(page.subTotalParking) : ''}
                        </td>
                        <td className="border border-black px-1 tabular-nums text-[11px]">
                          {page.subTotalOthers > 0 ? formatSheetNumber(page.subTotalOthers) : ''}
                        </td>
                        <td className="border border-black px-1" />
                        <td className="border border-black px-1" />
                        <td className="border border-black px-1" />
                      </tr>

                      {/* Page Sub Total Km Row */}
                      <tr
                        className="h-[24px] font-bold"
                        style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
                      >
                        <td
                          colSpan={9}
                          className="border border-black px-3 py-1 text-right text-[11px]"
                        >
                          Sub Total
                        </td>
                        <td className="border border-black px-1 py-1 text-center tabular-nums text-[12px]">
                          {formatKm(page.subTotalKm)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Page Footer: Declaration on Last Page + Date & Signature on Every Page */}
                <div className={isLastPage ? 'mt-4' : 'mt-6'}>
                  {isLastPage && (
                    <p
                      className="font-bold text-[11px] leading-snug mb-8"
                      style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
                    >
                      I hereby declare that the information given herein is true and correct. I
                      understand that any false Declaration / entry / statement, etc. made by me
                      will render me liable to instant dismissal.
                    </p>
                  )}

                  <div className="flex items-end justify-between pt-2">
                    <div className="text-[12px]">Date:</div>
                    <div className="text-center w-56">
                      {isLastPage && user?.signatureDataUrl && (
                        <img
                          src={user.signatureDataUrl}
                          alt="Claimant Signature"
                          referrerPolicy="no-referrer"
                          className="h-9 mx-auto mb-1 object-contain"
                        />
                      )}
                      <div className="border-t border-black pt-1 text-[13px]">Signature</div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
