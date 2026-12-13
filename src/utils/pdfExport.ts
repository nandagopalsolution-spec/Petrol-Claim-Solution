import { jsPDF } from 'jspdf';
import {
  ClaimEntry,
  ClaimMonth,
  GlobalSettings,
  UserProfile,
} from '../types';
import {
  calculateMonthlySummary,
  formatDateDDMMYYYY,
  formatKm,
  formatMonthFileSuffix,
  paginateEntriesForPrint,
} from './calculations';
import { FUJITEC_LOGO_ASPECT_RATIO, loadReportLogoDataUrl } from './reportLogo';

function formatSheetNumber(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasFraction = Math.abs(safe - Math.round(safe)) > 0.001;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(safe);
}

/**
 * Generates an A4 Portrait PDF matching the exact Fujitec India corporate claim format:
 * - Page 1: Top-left FUJITEC logo + Centered underlined corporate headings +
 *   Unboxed Claimant details (left) + App By | Chk By | Iss By & Class/Rate (Exe/Gen, no numeric rates) boxes (right) +
 *   Centered underlined SUMMARY OF CLAIM + Thick-bordered 2-column Summary box +
 *   25-row entries grid + Parking/Others subtotal row + Sub Total km row + Date & Signature footer
 * - Page 2+: Top-left FUJITEC logo + 38-row entries grid + Parking/Others subtotal row + Sub Total km row
 * - Last Page Footer: Bold Declaration + Date & Signature line (+ optional e-signature image)
 */
export async function exportPetrolClaimPDF(params: {
  claimMonth: ClaimMonth;
  entries: ClaimEntry[];
  settings: GlobalSettings;
  user?: UserProfile | null;
  periodLabel?: string;
  fileSuffix?: string;
}): Promise<void> {
  const { claimMonth, entries, settings, user, fileSuffix } = params;
  const resolvedFileSuffix = fileSuffix || formatMonthFileSuffix(claimMonth.monthKey);
  const summary = calculateMonthlySummary(entries, settings.defaultCarRate);
  const pages = paginateEntriesForPrint(entries);
  const logoDataUrl = await loadReportLogoDataUrl();

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 210;
  const margin = 7;
  const usableW = pageW - margin * 2; // 196mm

  // Column widths summing to 196mm (A..J)
  const colWidths = [18, 29, 28, 26, 28, 13, 12, 13, 13, 16];
  const colX: number[] = [];
  let cx = margin;
  for (const w of colWidths) {
    colX.push(cx);
    cx += w;
  }

  const drawUnderlinedText = (
    text: string,
    x: number,
    y: number,
    opts?: {
      align?: 'left' | 'center' | 'right';
      font?: 'helvetica' | 'times';
      bold?: boolean;
      size?: number;
    }
  ) => {
    const font = opts?.font ?? 'helvetica';
    const size = opts?.size ?? 10;
    doc.setFont(font, opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(0, 0, 0);
    const align = opts?.align ?? 'left';
    doc.text(text, x, y, { align });

    const textW = doc.getTextWidth(text);
    let lx = x;
    if (align === 'center') lx = x - textW / 2;
    if (align === 'right') lx = x - textW;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.28);
    doc.line(lx, y + 0.8, lx + textW, y + 0.8);
  };

  const drawCell = (
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    opts?: {
      align?: 'left' | 'center' | 'right';
      bold?: boolean;
      size?: number;
      font?: 'times' | 'helvetica';
      border?: boolean;
      lineWidth?: number;
    }
  ) => {
    if (opts?.border !== false) {
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(opts?.lineWidth ?? 0.2);
      doc.rect(x, y, w, h, 'S');
    }
    if (!text) return;

    const font = opts?.font ?? 'times';
    const size = opts?.size ?? 7.8;
    doc.setFont(font, opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(0, 0, 0);

    const align = opts?.align ?? 'left';
    const padX = 1.1;
    let tx = x + padX;
    if (align === 'center') tx = x + w / 2;
    if (align === 'right') tx = x + w - padX;

    const lines = doc.splitTextToSize(text, Math.max(4, w - padX * 2));
    const lineHeight = size * 0.41;
    const maxLines = Math.max(1, Math.floor((h - 0.6) / lineHeight));
    const clipped = lines.slice(0, maxLines);
    const totalTextH = clipped.length * lineHeight;
    const startY = y + (h - totalTextH) / 2 + lineHeight * 0.78;
    doc.text(clipped, tx, startY, { align });
  };

  const drawTableHeaders = (startY: number): number => {
    const h1 = 6.2;
    const h2 = 5.2;
    const totalH = h1 + h2;

    drawCell(colX[0], startY, colWidths[0], totalH, 'Date', {
      align: 'center',
      bold: true,
      size: 7.8,
      font: 'helvetica',
    });

    // Destination spans 4 columns: From | To | From | To
    const destW = colWidths[1] + colWidths[2] + colWidths[3] + colWidths[4];
    drawCell(colX[1], startY, destW, h1, 'Destination', {
      align: 'center',
      bold: true,
      size: 7.8,
      font: 'helvetica',
    });
    drawCell(colX[1], startY + h1, colWidths[1], h2, 'From', {
      align: 'center',
      bold: true,
      size: 7.4,
      font: 'helvetica',
    });
    drawCell(colX[2], startY + h1, colWidths[2], h2, 'To', {
      align: 'center',
      bold: true,
      size: 7.4,
      font: 'helvetica',
    });
    drawCell(colX[3], startY + h1, colWidths[3], h2, 'From', {
      align: 'center',
      bold: true,
      size: 7.4,
      font: 'helvetica',
    });
    drawCell(colX[4], startY + h1, colWidths[4], h2, 'To', {
      align: 'center',
      bold: true,
      size: 7.4,
      font: 'helvetica',
    });

    drawCell(colX[5], startY, colWidths[5], totalH, 'Parking\n(Rs.)', {
      align: 'center',
      bold: true,
      size: 7.2,
      font: 'helvetica',
    });
    drawCell(colX[6], startY, colWidths[6], totalH, 'Others\n(Rs.)', {
      align: 'center',
      bold: true,
      size: 7.2,
      font: 'helvetica',
    });

    // Mileage (Km) Odometer spans 3 columns: From | To | Net Claim
    const mileW = colWidths[7] + colWidths[8] + colWidths[9];
    drawCell(colX[7], startY, mileW, h1, 'Mileage (Km)\nOdometer', {
      align: 'center',
      bold: true,
      size: 7.0,
      font: 'helvetica',
    });
    drawCell(colX[7], startY + h1, colWidths[7], h2, 'From', {
      align: 'center',
      bold: true,
      size: 7.0,
      font: 'helvetica',
    });
    drawCell(colX[8], startY + h1, colWidths[8], h2, 'To', {
      align: 'center',
      bold: true,
      size: 7.0,
      font: 'helvetica',
    });
    drawCell(colX[9], startY + h1, colWidths[9], h2, 'Net Claim', {
      align: 'center',
      bold: true,
      size: 6.9,
      font: 'helvetica',
    });

    return startY + totalH;
  };

  pages.forEach((page, pIdx) => {
    if (pIdx > 0) doc.addPage();
    const isFirstPage = pIdx === 0;
    const isLastPage = pIdx === pages.length - 1;
    let y = margin;

    if (isFirstPage) {
      // --- TOP ROW: FUJITEC LOGO (LEFT) + CENTERED UNDERLINED HEADINGS ---
      if (logoDataUrl) {
        try {
          const logoW = 33;
          const logoH = logoW / FUJITEC_LOGO_ASPECT_RATIO;
          doc.addImage(logoDataUrl, 'PNG', margin + 1, y + 1, logoW, logoH);
        } catch {
          // Ignore image load errors cleanly
        }
      }

      const centerX = pageW / 2;
      const companyLine = settings.companyName
        ? `${settings.companyName.replace(/,\s*$/, '')},`
        : 'FUJITEC INDIA PVT.LTD.,';

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text(companyLine, centerX, y + 4.5, { align: 'center' });

      drawUnderlinedText('CLAIM FOR TRANSPORT REIMBURSEMENT', centerX, y + 9.2, {
        align: 'center',
        font: 'helvetica',
        bold: true,
        size: 9.2,
      });
      drawUnderlinedText('SUMMARY OF CLAIM', centerX, y + 13.6, {
        align: 'center',
        font: 'helvetica',
        bold: true,
        size: 8.8,
      });

      y += 17;

      // --- CLAIMANT DETAILS (LEFT, UNBOXED) + APPROVAL & CLASS/RATE BOXES (RIGHT) ---
      const rightBoxW = 56;
      const rightBoxX = pageW - margin - rightBoxW;

      // Top-right Approval Boxes: App By | Chk By | Iss By (white cells)
      const bW = rightBoxW / 3;
      drawCell(rightBoxX, y, bW, 4.8, 'App By', { align: 'center', size: 7.2, font: 'helvetica' });
      drawCell(rightBoxX + bW, y, bW, 4.8, 'Chk By', { align: 'center', size: 7.2, font: 'helvetica' });
      drawCell(rightBoxX + bW * 2, y, bW, 4.8, 'Iss By', { align: 'center', size: 7.2, font: 'helvetica' });

      const appLabel = claimMonth.approvedBy
        ? `${claimMonth.approvedBy.name}\n${formatDateDDMMYYYY(claimMonth.approvedBy.signedAt.slice(0, 10))}`
        : '';
      const chkLabel = claimMonth.checkedBy
        ? `${claimMonth.checkedBy.name}\n${formatDateDDMMYYYY(claimMonth.checkedBy.signedAt.slice(0, 10))}`
        : '';
      const issLabel = claimMonth.issuedBy
        ? `${claimMonth.issuedBy.name}\n${formatDateDDMMYYYY(claimMonth.issuedBy.signedAt.slice(0, 10))}`
        : '';

      drawCell(rightBoxX, y + 4.8, bW, 6.8, appLabel, { align: 'center', size: 6.2, font: 'helvetica' });
      drawCell(rightBoxX + bW, y + 4.8, bW, 6.8, chkLabel, { align: 'center', size: 6.2, font: 'helvetica' });
      drawCell(rightBoxX + bW * 2, y + 4.8, bW, 6.8, issLabel, { align: 'center', size: 6.2, font: 'helvetica' });

      // Right-lower Class/Rate Header Box (Exact match: Exe / Gen headers, no numeric rates 4 or 2.50)
      const classBoxY = y + 15.2;
      const classBoxH = 22.5;
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.22);
      doc.rect(rightBoxX, classBoxY, rightBoxW, classBoxH, 'S');

      drawUnderlinedText('Class/Rate of Claim per km Rs.:', rightBoxX + 1.8, classBoxY + 4.5, {
        font: 'times',
        bold: true,
        size: 9,
      });
      drawUnderlinedText('Class', rightBoxX + 2.2, classBoxY + 9.2, {
        font: 'times',
        bold: true,
        size: 8.8,
      });
      drawUnderlinedText('Car', rightBoxX + 17.5, classBoxY + 9.2, {
        font: 'times',
        bold: true,
        size: 8.8,
      });
      drawUnderlinedText('Motor Cycle', rightBoxX + 31, classBoxY + 9.2, {
        font: 'times',
        bold: true,
        size: 8.8,
      });
      drawUnderlinedText('Exe', rightBoxX + 2.2, classBoxY + 13.8, {
        font: 'times',
        bold: true,
        size: 8.8,
      });
      drawUnderlinedText('Gen', rightBoxX + 2.2, classBoxY + 18.4, {
        font: 'times',
        bold: true,
        size: 8.8,
      });

      // Left unboxed claimant info
      doc.setFont('times', 'bold');
      doc.setFontSize(9.8);
      doc.setTextColor(0, 0, 0);
      doc.text(`Name of Claimant: ${claimMonth.claimantName}`, margin, y + 9.2);
      doc.text(`E.F.No: ${claimMonth.claimantEfNo}`, margin, y + 15.5);
      doc.text(`Dept: ${claimMonth.claimantDept}`, margin + 52, y + 15.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.text('Residence to : (Mileage (KM))', margin + 1.5, y + 24);
      doc.text('Office : (Bus/ Auto (RS))', margin + 1.5, y + 29.2);
      doc.text(`Vehicle No:   ${claimMonth.vehicleNo || '-'}`, margin + 1.5, y + 34.5);

      y = classBoxY + classBoxH + 4.2;

      // --- CENTERED UNDERLINED SUMMARY OF CLAIM HEADING ---
      drawUnderlinedText('SUMMARY OF CLAIM', centerX, y, {
        align: 'center',
        font: 'times',
        bold: true,
        size: 11.5,
      });
      y += 2.2;

      // --- THICK-BORDERED TWO-COLUMN SUMMARY BOX ---
      const sumH = summary.othersTotal > 0 ? 27.5 : 24.5;
      const sumLeftW = usableW * 0.65;
      const sumRightX = margin + sumLeftW;
      const sumRightW = usableW - sumLeftW;

      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.45);
      doc.rect(margin, y, usableW, sumH, 'S');
      doc.line(sumRightX, y, sumRightX, y + sumH);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(0, 0, 0);

      let sy = y + 4.4;
      const lineStep = 4.3;
      doc.text('1. Bus', margin + 2, sy);
      doc.text(':', margin + 20, sy);
      if (summary.busTotal > 0) doc.text(`Rs. ${formatSheetNumber(summary.busTotal)}`, margin + 24, sy);

      sy += lineStep;
      doc.text('2. Train', margin + 2, sy);
      doc.text(':', margin + 20, sy);
      if (summary.trainTotal > 0) doc.text(`Rs. ${formatSheetNumber(summary.trainTotal)}`, margin + 24, sy);

      sy += lineStep;
      doc.text('3. Taxi /Auto:', margin + 2, sy);
      if (summary.taxiAutoTotal > 0) {
        doc.text(`Rs. ${formatSheetNumber(summary.taxiAutoTotal)}`, margin + 24, sy);
      }

      sy += lineStep;
      doc.text('4. Parking', margin + 2, sy);
      doc.text(':', margin + 20, sy);
      if (summary.parkingTotal > 0) {
        doc.text(`Rs. ${formatSheetNumber(summary.parkingTotal)}`, margin + 24, sy);
      }

      if (summary.othersTotal > 0) {
        sy += lineStep;
        doc.text('5. Others', margin + 2, sy);
        doc.text(':', margin + 20, sy);
        doc.text(`Rs. ${formatSheetNumber(summary.othersTotal)}`, margin + 24, sy);
      }

      sy += lineStep + 0.5;
      doc.setFontSize(9.5);
      doc.text('Total', margin + 2, sy);
      doc.text(':', margin + 20, sy);
      doc.text(`Rs. ${formatSheetNumber(summary.grandTotal)}`, margin + 24, sy);

      // Right Mileage Computation Box
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      const rightLabelLines = doc.splitTextToSize(
        'For Mileage Claim Computation Only Total Amount Claimed =',
        sumRightW - 4
      );
      doc.text(rightLabelLines, sumRightX + 2, y + 4.4);
      doc.setFontSize(9.5);
      doc.text('RS:', sumRightX + 2, y + 13.5);
      doc.text(`Rs. ${formatSheetNumber(summary.mileageAmount)}`, sumRightX + 16, y + 13.5);

      y += sumH + 3.0;
    } else {
      // --- PAGE 2+: CLEAN TOP-LEFT FUJITEC LOGO ONLY ---
      if (logoDataUrl) {
        try {
          const logoW = 32;
          const logoH = logoW / FUJITEC_LOGO_ASPECT_RATIO;
          doc.addImage(logoDataUrl, 'PNG', margin + 1, y, logoW, logoH);
          y += logoH + 2.5;
        } catch {
          y += 4;
        }
      }
    }

    // --- TABLE HEADER ---
    y = drawTableHeaders(y);

    // --- ENTRIES ROWS (25 on Page 1, 38 on Page 2+) ---
    const totalSlots = page.maxRows;
    const entryRowH = isFirstPage ? 5.5 : 5.45;

    for (let i = 0; i < totalSlots; i++) {
      const e = page.rows[i];
      drawCell(colX[0], y, colWidths[0], entryRowH, e ? formatDateDDMMYYYY(e.date) : '', {
        align: 'left',
        size: 7.3,
      });
      drawCell(colX[1], y, colWidths[1], entryRowH, e ? e.fromLocation : '', { size: 7.1 });
      drawCell(colX[2], y, colWidths[2], entryRowH, e ? e.toLocation : '', { size: 7.1 });
      drawCell(colX[3], y, colWidths[3], entryRowH, e?.returnFrom || '', { size: 7.1 });
      drawCell(colX[4], y, colWidths[4], entryRowH, e?.returnTo || '', { size: 7.1 });

      const parkingStr = e
        ? e.parking > 0
          ? formatSheetNumber(e.parking)
          : isFirstPage
          ? '0'
          : ''
        : '';
      drawCell(colX[5], y, colWidths[5], entryRowH, parkingStr, { align: 'left', size: 7.4 });
      drawCell(
        colX[6],
        y,
        colWidths[6],
        entryRowH,
        e && e.others > 0 ? formatSheetNumber(e.others) : '',
        { align: 'left', size: 7.4 }
      );
      drawCell(
        colX[7],
        y,
        colWidths[7],
        entryRowH,
        e?.odometerFrom != null ? String(e.odometerFrom) : '',
        { align: 'center', size: 7.1 }
      );
      drawCell(
        colX[8],
        y,
        colWidths[8],
        entryRowH,
        e?.odometerTo != null ? String(e.odometerTo) : '',
        { align: 'center', size: 7.1 }
      );
      drawCell(colX[9], y, colWidths[9], entryRowH, e ? formatKm(e.netKm) : '', {
        align: 'center',
        size: 7.5,
      });
      y += entryRowH;
    }

    // --- ROW A: PAGE PARKING & OTHERS SUBTOTAL ROW ---
    const parkSubH = 5.4;
    for (let c = 0; c < 10; c++) {
      let val = '';
      if (c === 5 && page.subTotalParking > 0) val = formatSheetNumber(page.subTotalParking);
      if (c === 6 && page.subTotalOthers > 0) val = formatSheetNumber(page.subTotalOthers);
      drawCell(colX[c], y, colWidths[c], parkSubH, val, { align: 'left', size: 7.8 });
    }
    y += parkSubH;

    // --- ROW B: SUB TOTAL KM ROW ---
    const subTotalH = 6.4;
    const subSpanW = usableW - colWidths[9];
    drawCell(colX[0], y, subSpanW, subTotalH, 'Sub Total   ', {
      align: 'right',
      bold: true,
      size: 8.5,
      font: 'helvetica',
    });
    drawCell(colX[9], y, colWidths[9], subTotalH, formatKm(page.subTotalKm), {
      align: 'center',
      bold: true,
      size: 9,
      font: 'helvetica',
    });
    y += subTotalH;

    // --- PAGE FOOTER (DECLARATION ON LAST PAGE + DATE & SIGNATURE ON EVERY PAGE) ---
    if (isLastPage) {
      y += 4.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(0, 0, 0);
      const declLines = doc.splitTextToSize(
        'I hereby declare that the information given herein is true and correct. I understand that any false Declaration / entry / statement, etc. made by me will render me liable to instant dismissal.',
        usableW
      );
      doc.text(declLines, margin, y);
      y += declLines.length * 4.0 + 10;
    } else {
      y += 12;
    }

    const sigY = Math.min(285, y);
    doc.setFont('times', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(0, 0, 0);
    doc.text('Date:', margin + 2, sigY);

    const sigLineW = 54;
    const sigLineRight = pageW - margin - 2;
    const sigLineLeft = sigLineRight - sigLineW;

    if (isLastPage && user?.signatureDataUrl && user.signatureDataUrl.startsWith('data:image/')) {
      try {
        const fmt = user.signatureDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
        doc.addImage(user.signatureDataUrl, fmt, sigLineLeft + 8, sigY - 12, 38, 10);
      } catch {
        // Ignore invalid signature image
      }
    }

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.line(sigLineLeft, sigY - 2, sigLineRight, sigY - 2);
    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.text('Signature', sigLineLeft + sigLineW / 2, sigY + 2.5, { align: 'center' });
  });

  doc.save(`Petrol_Claim_${resolvedFileSuffix}.pdf`);
}

/**
 * Exports a summary report table to PDF
 */
export async function exportReportPDF(
  title: string,
  subtitle: string,
  headers: string[],
  rows: Array<Array<string | number>>,
  filename: string
): Promise<void> {
  const logoDataUrl = await loadReportLogoDataUrl();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const margin = 12;
  const usableW = 297 - margin * 2;
  const colW = usableW / Math.max(1, headers.length);

  let textX = margin;
  if (logoDataUrl) {
    try {
      const logoW = 36;
      const logoH = logoW / FUJITEC_LOGO_ASPECT_RATIO;
      doc.addImage(logoDataUrl, 'PNG', margin, 9.5, logoW, logoH);
      textX = margin + logoW + 6;
    } catch {
      // Ignore image errors cleanly
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('FUJITEC INDIA PVT. LTD.', textX, 14);
  doc.setFontSize(10.5);
  doc.text(title, textX, 20.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, textX, 25.5);

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(margin, 29, margin + usableW, 29);

  let y = 33;
  const drawRow = (cells: Array<string | number>, isHeader = false) => {
    if (y > 192) {
      doc.addPage();
      y = 16;
    }
    if (isHeader) {
      doc.setFillColor(13, 27, 42);
      doc.rect(margin, y, usableW, 7.5, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
    } else {
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'normal');
    }
    doc.setFontSize(8.5);
    cells.forEach((cell, idx) => {
      const x = margin + idx * colW;
      doc.setDrawColor(203, 213, 225);
      doc.rect(x, y, colW, 7.5, 'S');
      const txt = doc.splitTextToSize(String(cell ?? ''), colW - 3)[0] || '';
      doc.text(txt, x + 1.5, y + 5);
    });
    y += 7.5;
  };

  drawRow(headers, true);
  rows.forEach((r) => drawRow(r, false));
  doc.save(filename);
}
