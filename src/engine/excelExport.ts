import type { CellObject, CellStyle, Range, WorkBook, WorkSheet } from 'xlsx-js-style';
import { GeneratedRun, RoleType } from '../types/reporting';
import { engDateFull, minToShortText, minToText } from './timeUtils';

interface XlsxRuntime {
  utils: {
    book_new(): WorkBook;
    encode_cell(cell: { r: number; c: number }): string;
    encode_range(range: Range): string;
    book_append_sheet(wb: WorkBook, ws: WorkSheet, name: string): void;
    aoa_to_sheet(data: Array<Array<string | number>>): WorkSheet;
  };
  writeFile(wb: WorkBook, filename: string): unknown;
}

function getXlsx(): XlsxRuntime {
  const g = globalThis as unknown as { XLSX?: XlsxRuntime };
  if (!g.XLSX) {
    throw new Error('Excel styling engine (XLSX) is not loaded.');
  }
  return g.XLSX;
}

const THIN_BLACK = { style: 'thin' as const, color: { rgb: '000000' } };

const FULL_BORDER: CellStyle['border'] = {
  top: THIN_BLACK,
  bottom: THIN_BLACK,
  left: THIN_BLACK,
  right: THIN_BLACK,
};

function makeStyle(opts: {
  bg?: string;
  fg?: string;
  bold?: boolean;
  sz?: number;
  wrap?: boolean;
  border?: boolean;
  align?: 'left' | 'center' | 'right';
}): CellStyle {
  const style: CellStyle = {
    font: {
      name: 'Arial',
      sz: opts.sz ?? 10,
      bold: opts.bold ?? false,
      color: { rgb: opts.fg ?? '000000' },
    },
    alignment: {
      horizontal: opts.align ?? 'center',
      vertical: 'center',
      wrapText: opts.wrap ?? false,
    },
  };
  if (opts.bg) {
    style.fill = { patternType: 'solid', fgColor: { rgb: opts.bg } };
  }
  if (opts.border !== false) {
    style.border = FULL_BORDER;
  }
  return style;
}

function setCell(
  ws: WorkSheet,
  r: number,
  c: number,
  value: string | number,
  style: CellStyle
): void {
  const addr = getXlsx().utils.encode_cell({ r, c });
  const cell: CellObject =
    typeof value === 'number'
      ? { v: value, t: 'n', s: style }
      : { v: value, t: 's', s: style };
  ws[addr] = cell;
}

function styleRange(
  ws: WorkSheet,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  style: CellStyle,
  topLeftValue?: string | number
): void {
  const XLSX = getXlsx();
  for (let r = r1; r <= r2; r += 1) {
    for (let c = c1; c <= c2; c += 1) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const existing = ws[addr] as CellObject | undefined;
      const existingVal =
        typeof existing?.v === 'number' || typeof existing?.v === 'string'
          ? existing.v
          : '';
      const val: string | number =
        r === r1 && c === c1 && topLeftValue !== undefined ? topLeftValue : existingVal;
      setCell(ws, r, c, val, style);
    }
  }
}

function getGroupColors(role: RoleType, groupName: string): { bg: string; fg: string } {
  const g = groupName.toLowerCase();
  if (role === 'SHIFT') {
    return { bg: '7030A0', fg: 'FFFFFF' };
  }
  if (role === 'HYBRID') {
    return { bg: 'D9D9D9', fg: '000000' };
  }
  if (g.includes('gss')) {
    return { bg: '00FFFF', fg: '000000' };
  }
  return { bg: 'CCFFCC', fg: '000000' };
}

function formatDetailRemarkAndRequest(
  reportName: string,
  frequency: string,
  rawRemark: string,
  rawAddNote: string
): {
  remarkText: string;
  remarkIsGreen: boolean;
  requestText: string;
  requestIsYellow: boolean;
} {
  const rmk = rawRemark.trim();
  const add = rawAddNote.trim();
  const baseName = reportName.trim() || `${frequency} Report`;

  const mentionsWhatsapp = /whatsapp/i.test(rmk) || /whatsapp/i.test(add);
  const remarkText =
    mentionsWhatsapp && !/whatsapp/i.test(baseName)
      ? `${baseName} + WhatsApp`
      : baseName;

  const remarkIsGreen =
    frequency === 'Weekly' ||
    frequency === 'Biweekly' ||
    /\b(weekly|biweekly)\b/i.test(remarkText);

  let cleanRmk = rmk === '-' ? '' : rmk;
  cleanRmk = cleanRmk
    .replace(/(?:^|\s)[-–•]?\s*send\s+to\s+whatsapp\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (cleanRmk.startsWith('- ')) {
    cleanRmk = cleanRmk.slice(2).trim();
  }
  if (cleanRmk === '-') cleanRmk = '';

  let cleanAdd = add === '-' ? '' : add;
  if (/^(weekl?y|daily|biweekly)?\s*summary(\s*report)?\s*\+\s*whatsapp$/i.test(cleanAdd)) {
    cleanAdd = '';
  }

  const parts = [cleanRmk, cleanAdd].filter(Boolean);
  const requestText = parts.length > 0 ? parts.join('; ') : '-';
  const requestIsYellow = requestText !== '-';

  return { remarkText, remarkIsGreen, requestText, requestIsYellow };
}

function estimateLines(text: string, colWidth: number): number {
  if (!text) return 1;
  const usable = Math.max(8, colWidth - 3);
  return text
    .split('\n')
    .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / usable)), 0);
}

export function exportDistributionListToExcel(run: GeneratedRun): void {
  const XLSX = getXlsx();
  const wb = XLSX.utils.book_new();
  const ws: WorkSheet = {};
  const merges: Range[] = [];
  const rowHeights: Array<{ hpt: number }> = [];

  // Row 0 (Excel Row 1): top margin
  rowHeights[0] = { hpt: 12 };

  // Row 1 (Excel Row 2): Main Title Banner B2:H2
  const titleStyle = makeStyle({
    bg: 'BFBFBF',
    fg: '000000',
    bold: true,
    sz: 18,
    align: 'center',
    border: true,
  });
  styleRange(ws, 1, 1, 1, 7, titleStyle, `${run.shiftTitle} Distribution List Report`);
  merges.push({ s: { r: 1, c: 1 }, e: { r: 1, c: 7 } });
  rowHeights[1] = { hpt: 40 };

  // Row 2 (Excel Row 3): spacer
  rowHeights[2] = { hpt: 10 };

  // Row 3 (Excel Row 4): Summary Table Headers
  // B4:E4 blank bordered box, F4 = Number of Loads, G4 = Number of Report
  const summaryBlankHead = makeStyle({ bg: 'FFFFFF', border: true });
  const summaryHeaderStyle = makeStyle({
    bg: 'FFFFFF',
    fg: '000000',
    bold: true,
    sz: 10,
    align: 'center',
    border: true,
  });
  styleRange(ws, 3, 1, 3, 4, summaryBlankHead, '');
  merges.push({ s: { r: 3, c: 1 }, e: { r: 3, c: 4 } });
  setCell(ws, 3, 5, 'Number of Loads', summaryHeaderStyle);
  setCell(ws, 3, 6, 'Number of Report', summaryHeaderStyle);
  rowHeights[3] = { hpt: 24 };

  // Summary Table Body (Rows 4..end)
  let curRow = 4;
  let p = 0;
  let totL = 0;
  let totN = 0;

  const whiteCellStyle = makeStyle({
    bg: 'FFFFFF',
    fg: '000000',
    sz: 10,
    align: 'center',
    border: true,
  });

  const summaryWorkloads = run.personWorkloads.filter(
    (pw) => !(pw.role === 'SPECIAL' && pw.reportCount === 0 && pw.assignedLoad === 0)
  );

  while (p < summaryWorkloads.length) {
    const grp = summaryWorkloads[p].group;
    const { bg, fg } = getGroupColors(summaryWorkloads[p].role, grp);
    const groupCellStyle = makeStyle({
      bg,
      fg,
      sz: 10,
      align: 'center',
      wrap: true,
      border: true,
    });

    const blockStart = curRow;
    let j = p;
    while (j < summaryWorkloads.length && summaryWorkloads[j].group === grp) {
      const pw = summaryWorkloads[j];
      setCell(ws, curRow, 3, pw.positionName, groupCellStyle);
      setCell(ws, curRow, 4, pw.displayName, whiteCellStyle);
      setCell(ws, curRow, 5, Number(pw.assignedLoad.toFixed(2)), whiteCellStyle);
      setCell(ws, curRow, 6, pw.reportCount, whiteCellStyle);
      rowHeights[curRow] = { hpt: 22 };
      totL += pw.assignedLoad;
      totN += pw.reportCount;
      curRow += 1;
      j += 1;
    }

    styleRange(ws, blockStart, 1, curRow - 1, 2, groupCellStyle, grp);
    merges.push({ s: { r: blockStart, c: 1 }, e: { r: curRow - 1, c: 2 } });
    p = j;
  }

  // Total Distribution List Reports row
  styleRange(ws, curRow, 1, curRow, 4, whiteCellStyle, 'Total Distribution List Reports');
  merges.push({ s: { r: curRow, c: 1 }, e: { r: curRow, c: 4 } });
  setCell(ws, curRow, 5, Number(totL.toFixed(2)), whiteCellStyle);
  setCell(ws, curRow, 6, totN, whiteCellStyle);
  rowHeights[curRow] = { hpt: 22 };
  curRow += 1;

  // Spacer rows between summary and detail table
  rowHeights[curRow] = { hpt: 14 };
  rowHeights[curRow + 1] = { hpt: 14 };
  curRow += 2;

  // Detail Section Date Banner (merged B..H)
  const dateHeader =
    engDateFull(run.shiftDate) +
    (run.isNight ? `  (Night ${minToText(1080)} - ${minToText(360)})` : '');
  const darkBannerStyle = makeStyle({
    bg: '6E6E6E',
    fg: 'FFFFFF',
    bold: true,
    sz: 11,
    align: 'center',
    border: true,
  });
  styleRange(ws, curRow, 1, curRow, 7, darkBannerStyle, dateHeader);
  merges.push({ s: { r: curRow, c: 1 }, e: { r: curRow, c: 7 } });
  rowHeights[curRow] = { hpt: 24 };
  curRow += 1;

  // Detail Table Headers (B..H)
  const detailHeadStyle = makeStyle({
    bg: '6E6E6E',
    fg: 'FFFFFF',
    bold: true,
    sz: 10,
    align: 'center',
    border: true,
  });
  const detailHeaders = [
    'No',
    'Time',
    'Site & Radar',
    'Number of Loads',
    'PIC',
    'Remark',
    'Request',
  ];
  detailHeaders.forEach((h, i) => {
    setCell(ws, curRow, 1 + i, h, detailHeadStyle);
  });
  rowHeights[curRow] = { hpt: 26 };
  curRow += 1;

  // Detail Rows sorted by deadline
  const wrapWhiteStyle = makeStyle({
    bg: 'FFFFFF',
    fg: '000000',
    sz: 10,
    align: 'center',
    wrap: true,
    border: true,
  });
  const greenRemarkStyle = makeStyle({
    bg: '00FF00',
    fg: '000000',
    sz: 10,
    align: 'center',
    wrap: true,
    border: true,
  });
  const yellowRequestStyle = makeStyle({
    bg: 'FFFF00',
    fg: '000000',
    sz: 10,
    align: 'center',
    wrap: true,
    border: true,
  });

  run.reports.forEach((rep, idx) => {
    const asg = run.assignments[rep.id];
    const picName = asg && asg.personName ? asg.personName : '-';
    const siteRadar = `${rep.site} ${rep.radar}`.trim();
    const { remarkText, remarkIsGreen, requestText, requestIsYellow } =
      formatDetailRemarkAndRequest(
        rep.reportName,
        rep.frequency,
        rep.remark,
        rep.additionalNote
      );

    setCell(ws, curRow, 1, idx + 1, whiteCellStyle);
    setCell(ws, curRow, 2, minToShortText(rep.deadlineMin), whiteCellStyle);
    setCell(ws, curRow, 3, siteRadar, wrapWhiteStyle);
    setCell(ws, curRow, 4, Number(rep.loadVal.toFixed(2)), whiteCellStyle);
    setCell(ws, curRow, 5, picName, wrapWhiteStyle);
    setCell(ws, curRow, 6, remarkText, remarkIsGreen ? greenRemarkStyle : wrapWhiteStyle);
    setCell(ws, curRow, 7, requestText, requestIsYellow ? yellowRequestStyle : wrapWhiteStyle);

    const maxLines = Math.max(
      estimateLines(siteRadar, 38),
      estimateLines(remarkText, 28),
      estimateLines(requestText, 44)
    );
    rowHeights[curRow] = { hpt: Math.max(22, maxLines * 14 + 6) };
    curRow += 1;
  });

  ws['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: Math.max(curRow - 1, 1), c: 7 },
  });
  ws['!merges'] = merges;
  ws['!rows'] = rowHeights;
  ws['!cols'] = [
    { wch: 2.5 },
    { wch: 11 },
    { wch: 11 },
    { wch: 38 },
    { wch: 18 },
    { wch: 20 },
    { wch: 28 },
    { wch: 44 },
  ];
  ws['!views'] = [{ showGridLines: false }];

  const sheetName = `${run.shiftTitle} ${run.shiftDate}`.slice(0, 31);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);

  // Second sheet: 06_FINAL_LIST for per-PIC breakdown
  const finalHeaders = [
    'No.',
    'Deadline',
    'Assigned Time',
    'PIC',
    'Position',
    'Site',
    'Radar',
    'Report',
    'Load',
    'Remark',
    'Additional Note',
    'Status',
    'Report_ID',
    'Assign Type',
  ];
  const finalRows: Array<Array<string | number>> = [finalHeaders];
  let rowNo = 1;
  for (const per of run.personnel) {
    for (const rep of run.reports) {
      const asg = run.assignments[rep.id];
      if (asg?.personCode === per.code) {
        finalRows.push([
          rowNo++,
          minToText(rep.deadlineMin),
          run.effectiveMinPerLoad > 0 && rep.loadVal > 0 ? minToText(asg.doneMin) : '',
          per.displayName,
          per.code,
          rep.site,
          rep.radar,
          rep.reportName,
          Number(rep.loadVal.toFixed(2)),
          rep.remark,
          rep.additionalNote,
          asg.rowStatus,
          rep.id,
          asg.type,
        ]);
      }
    }
  }
  for (const rep of run.reports) {
    const asg = run.assignments[rep.id];
    if (!asg?.personCode) {
      finalRows.push([
        rowNo++,
        minToText(rep.deadlineMin),
        '',
        '',
        '',
        rep.site,
        rep.radar,
        rep.reportName,
        Number(rep.loadVal.toFixed(2)),
        rep.remark,
        rep.additionalNote,
        asg?.rowStatus || 'UNASSIGNED',
        rep.id,
        asg?.type || 'AUTO',
      ]);
    }
  }
  const wsFinal = XLSX.utils.aoa_to_sheet(finalRows);
  finalHeaders.forEach((_, cIdx) => {
    const addr = XLSX.utils.encode_cell({ r: 0, c: cIdx });
    if (wsFinal[addr]) {
      wsFinal[addr].s = detailHeadStyle;
    }
  });
  wsFinal['!cols'] = [
    { wch: 6 },
    { wch: 10 },
    { wch: 13 },
    { wch: 16 },
    { wch: 10 },
    { wch: 24 },
    { wch: 16 },
    { wch: 22 },
    { wch: 8 },
    { wch: 36 },
    { wch: 28 },
    { wch: 16 },
    { wch: 10 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsFinal, '06_FINAL_LIST');

  const filename = `Distribution_List_${run.shiftTitle}_${run.shiftDate}.xlsx`;
  XLSX.writeFile(wb, filename);
}
