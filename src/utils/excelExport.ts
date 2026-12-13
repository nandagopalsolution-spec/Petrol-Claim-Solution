import ExcelJS from 'exceljs';
import {
  ClaimEntry,
  ClaimMonth,
  GlobalSettings,
  LocationItem,
  UserProfile,
} from '../types';
import {
  calculateMonthlySummary,
  formatDateDDMMYYYY,
  formatMonthFileSuffix,
  formatMonthLabel,
  paginateEntriesForPrint,
  parseDDMMYYYYToISO,
  round2,
} from './calculations';
import { loadReportLogoDataUrl } from './reportLogo';

const THIN_BLACK: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FF000000' } };
const MEDIUM_BLACK: Partial<ExcelJS.Border> = { style: 'medium', color: { argb: 'FF000000' } };

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: THIN_BLACK,
  left: THIN_BLACK,
  bottom: THIN_BLACK,
  right: THIN_BLACK,
};

function styleRange(
  ws: ExcelJS.Worksheet,
  startRow: number,
  startCol: number,
  endRow: number,
  endCol: number,
  border: Partial<ExcelJS.Borders> = THIN_BORDER
) {
  for (let r = startRow; r <= endRow; r++) {
    for (let c = startCol; c <= endCol; c++) {
      ws.getCell(r, c).border = border;
    }
  }
}

function drawOuterBoxBorder(
  ws: ExcelJS.Worksheet,
  startRow: number,
  startCol: number,
  endRow: number,
  endCol: number,
  edge: Partial<ExcelJS.Border> = THIN_BLACK
) {
  for (let r = startRow; r <= endRow; r++) {
    for (let c = startCol; c <= endCol; c++) {
      const cell = ws.getCell(r, c);
      const existing = cell.border || {};
      cell.border = {
        top: r === startRow ? edge : existing.top,
        bottom: r === endRow ? edge : existing.bottom,
        left: c === startCol ? edge : existing.left,
        right: c === endCol ? edge : existing.right,
      };
    }
  }
}

export async function exportPetrolClaimExcel(params: {
  claimMonth: ClaimMonth;
  entries: ClaimEntry[];
  locations: LocationItem[];
  settings: GlobalSettings;
  user?: UserProfile | null;
  periodLabel?: string;
  fileSuffix?: string;
}): Promise<void> {
  const { claimMonth, entries, locations, settings, user, periodLabel, fileSuffix } = params;
  const summary = calculateMonthlySummary(entries, settings.defaultCarRate);
  const pages = paginateEntriesForPrint(entries);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = claimMonth.claimantName;
  workbook.created = new Date();

  const resolvedPeriodLabel = periodLabel || formatMonthLabel(claimMonth.monthKey);
  const resolvedFileSuffix = fileSuffix || formatMonthFileSuffix(claimMonth.monthKey);
  const sheetTitle = resolvedPeriodLabel.replace(/[\\/?*[\]:]/g, '-').slice(0, 31) || 'Petrol Claim';
  const ws = workbook.addWorksheet(sheetTitle, {
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.28,
        right: 0.28,
        top: 0.3,
        bottom: 0.3,
        header: 0.15,
        footer: 0.15,
      },
    },
  });

  // Column widths (A..J = 10 columns)
  ws.columns = [
    { width: 11.5 }, // A: Date
    { width: 18 },   // B: Destination From
    { width: 18 },   // C: Destination To
    { width: 17 },   // D: Return From
    { width: 17 },   // E: Return To
    { width: 9.5 },  // F: Parking (Rs.)
    { width: 8.5 },  // G: Others (Rs.)
    { width: 8.5 },  // H: Odometer From
    { width: 8.5 },  // I: Odometer To
    { width: 11 },   // J: Net Claim
  ];

  const serifBold: Partial<ExcelJS.Font> = { name: 'Times New Roman', size: 10.5, bold: true };
  const sansBold: Partial<ExcelJS.Font> = { name: 'Arial', size: 9.5, bold: true };
  const sansHeader: Partial<ExcelJS.Font> = { name: 'Arial', size: 9, bold: true };
  const tableDataFont: Partial<ExcelJS.Font> = { name: 'Times New Roman', size: 9.5 };

  const logoDataUrl = await loadReportLogoDataUrl();
  let logoId: number | null = null;
  if (logoDataUrl) {
    try {
      logoId = workbook.addImage({
        base64: logoDataUrl,
        extension: 'png',
      });
    } catch {
      logoId = null;
    }
  }

  // --- ROWS 1-3: Top-Left FUJITEC Logo + Centered Underlined Corporate Titles ---
  if (logoId !== null) {
    ws.addImage(logoId, {
      tl: { col: 0.15, row: 0.2 },
      ext: { width: 132, height: 42 },
    });
  }

  const companyLine = settings.companyName
    ? `${settings.companyName.replace(/,\s*$/, '')},`
    : 'FUJITEC INDIA PVT.LTD.,';

  ws.mergeCells('C1:G1');
  ws.getCell('C1').value = companyLine;
  ws.getCell('C1').font = { name: 'Arial', size: 11.5, bold: true };
  ws.getCell('C1').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells('C2:G2');
  ws.getCell('C2').value = 'CLAIM FOR TRANSPORT REIMBURSEMENT';
  ws.getCell('C2').font = { name: 'Arial', size: 10, bold: true, underline: true };
  ws.getCell('C2').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells('C3:G3');
  ws.getCell('C3').value = 'SUMMARY OF CLAIM';
  ws.getCell('C3').font = { name: 'Arial', size: 9.5, bold: true, underline: true };
  ws.getCell('C3').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.getRow(1).height = 18;
  ws.getRow(2).height = 16;
  ws.getRow(3).height = 16;

  // --- ROWS 4-10: Unboxed Claimant Details (Left) + Approval & Class/Rate Boxes (Right) ---
  // Top-right Approval Boxes (H4:J5)
  ws.getCell('H4').value = 'App By';
  ws.getCell('I4').value = 'Chk By';
  ws.getCell('J4').value = 'Iss By';
  ['H4', 'I4', 'J4'].forEach((ref) => {
    const c = ws.getCell(ref);
    c.font = { name: 'Arial', size: 8.5 };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  ws.getCell('H5').value = claimMonth.approvedBy
    ? `${claimMonth.approvedBy.name}\n${formatDateDDMMYYYY(claimMonth.approvedBy.signedAt.slice(0, 10))}`
    : '';
  ws.getCell('I5').value = claimMonth.checkedBy
    ? `${claimMonth.checkedBy.name}\n${formatDateDDMMYYYY(claimMonth.checkedBy.signedAt.slice(0, 10))}`
    : '';
  ws.getCell('J5').value = claimMonth.issuedBy
    ? `${claimMonth.issuedBy.name}\n${formatDateDDMMYYYY(claimMonth.issuedBy.signedAt.slice(0, 10))}`
    : '';
  ['H5', 'I5', 'J5'].forEach((ref) => {
    const c = ws.getCell(ref);
    c.font = { name: 'Arial', size: 7.5 };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  });
  styleRange(ws, 4, 8, 5, 10, THIN_BORDER);
  ws.getRow(4).height = 16;
  ws.getRow(5).height = 24;

  // Left unboxed claimant info
  ws.mergeCells('A5:F5');
  ws.getCell('A5').value = `Name of Claimant: ${claimMonth.claimantName}`;
  ws.getCell('A5').font = serifBold;
  ws.getCell('A5').alignment = { vertical: 'middle' };

  ws.mergeCells('A6:B6');
  ws.getCell('A6').value = `E.F.No: ${claimMonth.claimantEfNo}`;
  ws.getCell('A6').font = serifBold;
  ws.getCell('A6').alignment = { vertical: 'middle' };

  ws.mergeCells('C6:F6');
  ws.getCell('C6').value = `Dept: ${claimMonth.claimantDept}`;
  ws.getCell('C6').font = serifBold;
  ws.getCell('C6').alignment = { vertical: 'middle' };
  ws.getRow(6).height = 18;

  ws.mergeCells('A8:F8');
  ws.getCell('A8').value = 'Residence to : (Mileage (KM))';
  ws.getCell('A8').font = sansBold;
  ws.getCell('A8').alignment = { vertical: 'middle' };

  ws.mergeCells('A9:F9');
  ws.getCell('A9').value = 'Office : (Bus/ Auto (RS))';
  ws.getCell('A9').font = sansBold;
  ws.getCell('A9').alignment = { vertical: 'middle' };

  ws.mergeCells('A10:F10');
  ws.getCell('A10').value = `Vehicle No:   ${claimMonth.vehicleNo || '—'}`;
  ws.getCell('A10').font = sansBold;
  ws.getCell('A10').alignment = { vertical: 'middle' };

  // Right-lower Class/Rate Header Box (H7:J10) — Exe / Gen headers only, NO 4 or 2.50 numeric rates
  ws.mergeCells('H7:J7');
  ws.getCell('H7').value = 'Class/Rate of Claim per km Rs.:';
  ws.getCell('H7').font = { name: 'Times New Roman', size: 10, bold: true, underline: true };
  ws.getCell('H7').alignment = { vertical: 'middle' };

  ws.getCell('H8').value = 'Class';
  ws.getCell('I8').value = 'Car';
  ws.getCell('J8').value = 'Motor Cycle';
  ['H8', 'I8', 'J8'].forEach((ref) => {
    const c = ws.getCell(ref);
    c.font = { name: 'Times New Roman', size: 9.5, bold: true, underline: true };
    c.alignment = { horizontal: ref === 'H8' ? 'left' : 'center', vertical: 'middle' };
  });

  ws.getCell('H9').value = 'Exe';
  ws.getCell('H9').font = { name: 'Times New Roman', size: 9.5, bold: true, underline: true };
  ws.getCell('H10').value = 'Gen';
  ws.getCell('H10').font = { name: 'Times New Roman', size: 9.5, bold: true, underline: true };

  drawOuterBoxBorder(ws, 7, 8, 10, 10, THIN_BLACK);
  ws.getRow(7).height = 17;
  ws.getRow(8).height = 17;
  ws.getRow(9).height = 17;
  ws.getRow(10).height = 20;

  // --- ROW 11: Centered Underlined SUMMARY OF CLAIM ---
  ws.mergeCells('A11:J11');
  ws.getCell('A11').value = 'SUMMARY OF CLAIM';
  ws.getCell('A11').font = { name: 'Times New Roman', size: 12, bold: true, underline: true };
  ws.getCell('A11').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(11).height = 20;

  // --- ROWS 12-16: Thick-Bordered Two-Column Summary Box ---
  const activeRate = summary.effectiveRate || settings.defaultCarRate;
  const rupeeHideZeroFmt = '₹ #,##0;₹ -#,##0;""';
  const rupeeShowZeroFmt = '₹ #,##0;₹ -#,##0;₹ 0';

  ws.getCell('A12').value = '1. Bus       :';
  ws.getCell('A12').font = sansBold;
  ws.mergeCells('B12:F12');
  ws.getCell('B12').value = summary.busTotal;
  ws.getCell('B12').font = sansBold;
  ws.getCell('B12').numFmt = rupeeHideZeroFmt;

  ws.getCell('A13').value = '2. Train     :';
  ws.getCell('A13').font = sansBold;
  ws.mergeCells('B13:F13');
  ws.getCell('B13').value = summary.trainTotal;
  ws.getCell('B13').font = sansBold;
  ws.getCell('B13').numFmt = rupeeHideZeroFmt;

  ws.getCell('A14').value = '3. Taxi /Auto:';
  ws.getCell('A14').font = sansBold;
  ws.mergeCells('B14:F14');
  ws.getCell('B14').value = summary.taxiAutoTotal;
  ws.getCell('B14').font = sansBold;
  ws.getCell('B14').numFmt = rupeeHideZeroFmt;

  ws.getCell('A15').value = '4. Parking   :';
  ws.getCell('A15').font = sansBold;
  ws.mergeCells('B15:F15');
  ws.getCell('B15').font = sansBold;
  ws.getCell('B15').numFmt = rupeeHideZeroFmt;

  ws.getCell('A16').value = 'Total        :';
  ws.getCell('A16').font = { name: 'Arial', size: 10.5, bold: true };
  ws.mergeCells('B16:F16');
  ws.getCell('B16').font = { name: 'Arial', size: 10.5, bold: true };
  ws.getCell('B16').numFmt = rupeeShowZeroFmt;

  // Right Mileage Box (G12:J16)
  ws.mergeCells('G12:J13');
  ws.getCell('G12').value = 'For Mileage Claim Computation Only Total Amount Claimed =';
  ws.getCell('G12').font = { name: 'Arial', size: 9, bold: true };
  ws.getCell('G12').alignment = { horizontal: 'left', vertical: 'top', wrapText: true };

  ws.getCell('G14').value = 'RS:';
  ws.getCell('G14').font = { name: 'Arial', size: 10.5, bold: true };
  ws.getCell('G14').alignment = { horizontal: 'left', vertical: 'middle' };

  ws.mergeCells('H14:J14');
  ws.getCell('H14').font = { name: 'Arial', size: 10.5, bold: true };
  ws.getCell('H14').numFmt = rupeeShowZeroFmt;
  ws.getCell('H14').alignment = { horizontal: 'left', vertical: 'middle' };

  for (let r = 12; r <= 16; r++) {
    ws.getRow(r).height = 16;
  }
  drawOuterBoxBorder(ws, 12, 1, 16, 6, MEDIUM_BLACK);
  drawOuterBoxBorder(ws, 12, 7, 16, 10, MEDIUM_BLACK);
  ws.getRow(17).height = 8;

  // Helper to render the exact two-row white table header
  const writeTableHeader = (startRow: number): number => {
    const r1 = startRow;
    const r2 = startRow + 1;

    ws.mergeCells(`A${r1}:A${r2}`);
    ws.getCell(`A${r1}`).value = 'Date';

    ws.mergeCells(`B${r1}:E${r1}`);
    ws.getCell(`B${r1}`).value = 'Destination';
    ws.getCell(`B${r2}`).value = 'From';
    ws.getCell(`C${r2}`).value = 'To';
    ws.getCell(`D${r2}`).value = 'From';
    ws.getCell(`E${r2}`).value = 'To';

    ws.mergeCells(`F${r1}:F${r2}`);
    ws.getCell(`F${r1}`).value = 'Parking\n(Rs.)';

    ws.mergeCells(`G${r1}:G${r2}`);
    ws.getCell(`G${r1}`).value = 'Others\n(Rs.)';

    ws.mergeCells(`H${r1}:J${r1}`);
    ws.getCell(`H${r1}`).value = 'Mileage (Km)\nOdometer';
    ws.getCell(`H${r2}`).value = 'From';
    ws.getCell(`I${r2}`).value = 'To';
    ws.getCell(`J${r2}`).value = 'Net Claim';

    ws.getRow(r1).height = 24;
    ws.getRow(r2).height = 16;
    for (let r = r1; r <= r2; r++) {
      for (let c = 1; c <= 10; c++) {
        const cell = ws.getCell(r, c);
        cell.font = sansHeader;
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.border = THIN_BORDER;
      }
    }
    return r2 + 1;
  };

  // --- ENTRIES TABLE PAGINATION (Page 1 = 25 rows, Page 2+ = 38 rows) ---
  let currentRow = 18;
  const subTotalParkingCells: string[] = [];
  const subTotalOthersCells: string[] = [];
  const subTotalKmCells: string[] = [];

  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    const page = pages[pIdx];
    const isFirstPage = pIdx === 0;
    const isLastPage = pIdx === pages.length - 1;

    if (!isFirstPage) {
      ws.getRow(currentRow - 1).addPageBreak();
      // Page 2+ Top-Left FUJITEC Logo Only
      ws.getRow(currentRow).height = 34;
      if (logoId !== null) {
        ws.addImage(logoId, {
          tl: { col: 0.15, row: currentRow - 0.85 },
          ext: { width: 124, height: 39 },
        });
      }
      currentRow += 1;
    }

    currentRow = writeTableHeader(currentRow);
    const dataStartRow = currentRow;
    const totalSlots = page.maxRows; // 25 on Page 1, 38 on Page 2+

    for (let i = 0; i < totalSlots; i++) {
      const entry = page.rows[i];
      const row = ws.getRow(currentRow);
      row.height = 17;

      if (entry) {
        ws.getCell(currentRow, 1).value = formatDateDDMMYYYY(entry.date);
        ws.getCell(currentRow, 2).value = entry.fromLocation;
        ws.getCell(currentRow, 3).value = entry.toLocation;
        ws.getCell(currentRow, 4).value = entry.returnFrom || '';
        ws.getCell(currentRow, 5).value = entry.returnTo || '';
        ws.getCell(currentRow, 6).value = entry.parking > 0 ? entry.parking : isFirstPage ? 0 : null;
        ws.getCell(currentRow, 7).value = entry.others > 0 ? entry.others : null;
        ws.getCell(currentRow, 8).value = entry.odometerFrom ?? '';
        ws.getCell(currentRow, 9).value = entry.odometerTo ?? '';

        if (entry.odometerFrom != null && entry.odometerTo != null) {
          ws.getCell(currentRow, 10).value = {
            formula: `=I${currentRow}-H${currentRow}`,
            result: entry.netKm,
          };
        } else {
          ws.getCell(currentRow, 10).value = entry.netKm;
        }
      }

      for (let c = 1; c <= 10; c++) {
        const cell = ws.getCell(currentRow, c);
        cell.font = tableDataFont;
        cell.border = THIN_BORDER;
        if (c === 1) {
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
        } else if (c === 6 || c === 7) {
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
          cell.numFmt = '#,##0.##';
        } else if (c >= 8) {
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
          if (c === 10) cell.numFmt = '#,##0.##';
        } else {
          cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
        }
      }
      currentRow += 1;
    }

    const dataEndRow = currentRow - 1;

    // Row A: Parking & Others Subtotal Row
    ws.getCell(`F${currentRow}`).value = {
      formula: `=SUM(F${dataStartRow}:F${dataEndRow})`,
      result: page.subTotalParking,
    };
    ws.getCell(`G${currentRow}`).value = {
      formula: `=SUM(G${dataStartRow}:G${dataEndRow})`,
      result: page.subTotalOthers,
    };
    subTotalParkingCells.push(`F${currentRow}`);
    subTotalOthersCells.push(`G${currentRow}`);

    for (let c = 1; c <= 10; c++) {
      const cell = ws.getCell(currentRow, c);
      cell.font = tableDataFont;
      cell.border = THIN_BORDER;
      if (c === 6 || c === 7) {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
        cell.numFmt = '#,##0.##;-#,##0.##;""';
      }
    }
    ws.getRow(currentRow).height = 17;
    currentRow += 1;

    // Row B: Sub Total Km Row
    ws.mergeCells(`A${currentRow}:I${currentRow}`);
    ws.getCell(`A${currentRow}`).value = 'Sub Total';
    ws.getCell(`A${currentRow}`).font = { name: 'Arial', size: 10, bold: true };
    ws.getCell(`A${currentRow}`).alignment = { horizontal: 'right', vertical: 'middle' };

    ws.getCell(`J${currentRow}`).value = {
      formula: `=SUM(J${dataStartRow}:J${dataEndRow})`,
      result: page.subTotalKm,
    };
    ws.getCell(`J${currentRow}`).font = { name: 'Arial', size: 10.5, bold: true };
    ws.getCell(`J${currentRow}`).alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getCell(`J${currentRow}`).numFmt = '#,##0.##';

    subTotalKmCells.push(`J${currentRow}`);
    styleRange(ws, currentRow, 1, currentRow, 10, THIN_BORDER);
    ws.getRow(currentRow).height = 19;
    currentRow += 1;

    // Page Footer (Declaration on Last Page + Date & Signature on Every Page)
    if (isLastPage) {
      currentRow += 1;
      ws.mergeCells(`A${currentRow}:J${currentRow + 1}`);
      ws.getCell(`A${currentRow}`).value =
        'I hereby declare that the information given herein is true and correct. I understand that any false Declaration / entry / statement, etc. made by me will render me liable to instant dismissal.';
      ws.getCell(`A${currentRow}`).font = { name: 'Arial', size: 9.5, bold: true };
      ws.getCell(`A${currentRow}`).alignment = {
        horizontal: 'left',
        vertical: 'middle',
        wrapText: true,
      };
      ws.getRow(currentRow).height = 16;
      ws.getRow(currentRow + 1).height = 16;
      currentRow += 3;
    } else {
      currentRow += 2;
    }

    ws.mergeCells(`A${currentRow}:C${currentRow}`);
    ws.getCell(`A${currentRow}`).value = 'Date:';
    ws.getCell(`A${currentRow}`).font = { name: 'Times New Roman', size: 10 };

    ws.mergeCells(`H${currentRow}:J${currentRow}`);
    ws.getCell(`H${currentRow}`).value = 'Signature';
    ws.getCell(`H${currentRow}`).font = { name: 'Times New Roman', size: 11 };
    ws.getCell(`H${currentRow}`).alignment = { horizontal: 'center', vertical: 'top' };
    ws.getCell(`H${currentRow}`).border = { top: THIN_BLACK };
    ws.getCell(`I${currentRow}`).border = { top: THIN_BLACK };
    ws.getCell(`J${currentRow}`).border = { top: THIN_BLACK };
    ws.getRow(currentRow).height = 20;

    if (isLastPage && user?.signatureDataUrl && user.signatureDataUrl.startsWith('data:image/')) {
      try {
        const ext = user.signatureDataUrl.includes('image/png') ? 'png' : 'jpeg';
        const imgId = workbook.addImage({
          base64: user.signatureDataUrl,
          extension: ext,
        });
        ws.addImage(imgId, {
          tl: { col: 7.4, row: currentRow - 2.4 },
          ext: { width: 116, height: 36 },
        });
      } catch {
        // Ignore invalid signature image data
      }
    }

    currentRow += 2;
  }

  // Wire live formulas back into the Page 1 SUMMARY OF CLAIM box!
  const parkingSumExpr = subTotalParkingCells.join('+');
  const othersSumExpr = subTotalOthersCells.join('+');
  const kmSumExpr = subTotalKmCells.join('+');

  ws.getCell('B15').value = {
    formula: `=${parkingSumExpr}`,
    result: summary.parkingTotal,
  };
  ws.getCell('H14').value = {
    formula: `=(${kmSumExpr})*${activeRate}`,
    result: summary.mileageAmount,
  };
  ws.getCell('B16').value = {
    formula: `=SUM(B12:B15)+(${othersSumExpr})+H14`,
    result: summary.grandTotal,
  };

  // --- HIDDEN "Master" WORKSHEET WITH LOCATIONS LIST ---
  const masterWs = workbook.addWorksheet('Master', { state: 'hidden' });
  masterWs.columns = [{ header: 'Locations', key: 'name', width: 42 }];
  masterWs.getRow(1).font = sansBold;
  const activeLocs = locations
    .filter((l) => l.isActive)
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const loc of activeLocs) {
    masterWs.addRow({ name: loc.name });
  }

  // Generate & download blob
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const fileName = `Petrol_Claim_${resolvedFileSuffix}.xlsx`;
  triggerBlobDownload(blob, fileName);
}

/**
 * Parses an uploaded Fujitec Excel file (.xlsx) in the company format and returns raw entries.
 */
export interface ImportedExcelRow {
  date: string; // YYYY-MM-DD
  fromLocation: string;
  toLocation: string;
  returnFrom: string;
  returnTo: string;
  parking: number;
  others: number;
  odometerFrom: number | null;
  odometerTo: number | null;
  netKm: number;
}

export async function importPetrolClaimExcel(file: File): Promise<{
  rows: ImportedExcelRow[];
  skippedRows: number;
}> {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(arrayBuffer);

  // Pick first visible worksheet
  const ws = workbook.worksheets.find((s) => s.state !== 'hidden') || workbook.worksheets[0];
  if (!ws) {
    throw new Error('No worksheet found in the uploaded Excel file.');
  }

  const rows: ImportedExcelRow[] = [];
  let skippedRows = 0;

  ws.eachRow((row) => {
    const rawDate = extractCellText(row.getCell(1));
    const fromLoc = extractCellText(row.getCell(2)).trim();
    const toLoc = extractCellText(row.getCell(3)).trim();

    if (!rawDate || !fromLoc || !toLoc) return;
    const lowerDate = rawDate.toLowerCase();
    if (
      lowerDate.includes('date') ||
      lowerDate.includes('sub total') ||
      lowerDate.includes('grand total') ||
      lowerDate.includes('fujitec') ||
      lowerDate.includes('summary')
    ) {
      return;
    }

    let isoDate = parseDDMMYYYYToISO(rawDate);
    if (!isoDate && row.getCell(1).value instanceof Date) {
      const d = row.getCell(1).value as Date;
      isoDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
    }

    if (!isoDate) {
      skippedRows += 1;
      return;
    }

    const returnFrom = extractCellText(row.getCell(4)).trim();
    const returnTo = extractCellText(row.getCell(5)).trim();
    const parking = extractNumericValue(row.getCell(6)) ?? 0;
    const others = extractNumericValue(row.getCell(7)) ?? 0;
    const odometerFrom = extractNumericValue(row.getCell(8));
    const odometerTo = extractNumericValue(row.getCell(9));
    let netKm = extractNumericValue(row.getCell(10)) ?? 0;

    if (odometerFrom != null && odometerTo != null && odometerTo >= odometerFrom) {
      netKm = round2(odometerTo - odometerFrom);
    }

    rows.push({
      date: isoDate,
      fromLocation: fromLoc,
      toLocation: toLoc,
      returnFrom,
      returnTo,
      parking: Math.max(0, round2(parking)),
      others: Math.max(0, round2(others)),
      odometerFrom,
      odometerTo,
      netKm: Math.max(0, round2(netKm)),
    });
  });

  return { rows, skippedRows };
}

function extractCellText(cell: ExcelJS.Cell): string {
  const val = cell.value;
  if (val == null) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'number') return String(val);
  if (val instanceof Date) {
    return `${String(val.getDate()).padStart(2, '0')}-${String(val.getMonth() + 1).padStart(
      2,
      '0'
    )}-${val.getFullYear()}`;
  }
  if (typeof val === 'object') {
    if ('result' in val && val.result != null) return String(val.result);
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text).join('');
    }
    if ('text' in val && typeof val.text === 'string') return val.text;
  }
  return '';
}

function extractNumericValue(cell: ExcelJS.Cell): number | null {
  const val = cell.value;
  if (val == null || val === '') return null;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'object' && 'result' in val && typeof val.result === 'number') {
    return val.result;
  }
  const parsed = Number(String(extractCellText(cell)).replace(/,/g, '').trim());
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Exports analytics report data to Excel
 */
export async function exportReportExcel(
  title: string,
  headers: string[],
  dataRows: Array<Array<string | number>>,
  filename: string,
  extraSheets?: Array<{
    sheetName: string;
    title: string;
    headers: string[];
    rows: Array<Array<string | number>>;
  }>
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  const logoDataUrl = await loadReportLogoDataUrl();
  let logoId: number | null = null;
  if (logoDataUrl) {
    try {
      logoId = wb.addImage({
        base64: logoDataUrl,
        extension: 'png',
      });
    } catch {
      logoId = null;
    }
  }

  const populateSheet = (
    name: string,
    sheetTitle: string,
    cols: string[],
    rows: Array<Array<string | number>>
  ) => {
    const safeName = name.replace(/[\\/?*[\]:]/g, '-').slice(0, 31) || 'Sheet';
    const ws = wb.addWorksheet(safeName);
    if (logoId !== null) {
      ws.addRow([]);
      ws.getRow(1).height = 38;
      ws.addImage(logoId, {
        tl: { col: 0.1, row: 0.12 },
        ext: { width: 132, height: 42 },
      });
    }
    const titleRow = ws.addRow([sheetTitle]);
    titleRow.font = { bold: true, size: 13 };
    ws.addRow([]);
    const headerRow = ws.addRow(cols);
    headerRow.font = { bold: true };
    headerRow.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } };
      cell.border = THIN_BORDER;
    });
    for (const r of rows) {
      const row = ws.addRow(r);
      row.eachCell((cell) => {
        cell.border = THIN_BORDER;
      });
    }
    ws.columns.forEach((col) => {
      col.width = 20;
    });
  };

  populateSheet('Summary', title, headers, dataRows);
  if (extraSheets) {
    for (const sheet of extraSheets) {
      populateSheet(sheet.sheetName, sheet.title, sheet.headers, sheet.rows);
    }
  }

  const buf = await wb.xlsx.writeBuffer();
  triggerBlobDownload(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    filename
  );
}

export function exportReportCSV(
  headers: string[],
  dataRows: Array<Array<string | number>>,
  filename: string
): void {
  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCsv).join(','), ...dataRows.map((r) => r.map(escapeCsv).join(','))].join('\n');
  triggerBlobDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
