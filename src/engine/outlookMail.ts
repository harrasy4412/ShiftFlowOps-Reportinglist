export const OUTLOOK_REPORT_TYPES = [
  'Daily Report',
  'Weekly Report',
  'Weekly Summary Report',
  'DQP Assessment',
  '12-Hourly Report',
] as const;

export const OUTLOOK_UNABLE_REASONS = [
  'Link Down',
  'Lost Connection',
  'Insufficient Data',
  'No Live Wall Folder',
] as const;

export type EmailLanguage = 'English' | 'Indonesia' | 'Chinese';

const ENG_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const IND_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function splitListItems(raw: string): string[] {
  return raw
    .split(/\s*[,;]+\s*|\s+&\s+|\s+(?:and|dan)\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function formatNaturalList(
  raw: string,
  conjunction: 'and' | 'dan' | 'zh'
): string {
  const items = splitListItems(raw);
  if (items.length === 0) return raw.trim();
  if (items.length === 1) return items[0];
  if (conjunction === 'zh') {
    if (items.length === 2) return `${items[0]}及${items[1]}`;
    return `${items.slice(0, -1).join('、')}及${items[items.length - 1]}`;
  }
  const word = conjunction === 'dan' ? 'dan' : 'and';
  if (items.length === 2) return `${items[0]} ${word} ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, ${word} ${items[items.length - 1]}`;
}

export function translateReportType(rpt: string): string {
  const parts = splitListItems(rpt);
  if (parts.length > 1) {
    return formatNaturalList(
      parts.map((p) => translateReportType(p)).join(', '),
      'dan'
    );
  }
  switch (rpt.trim()) {
    case 'Daily Report':
      return 'Laporan Harian';
    case 'Weekly Report':
      return 'Laporan Mingguan';
    case 'Weekly Summary Report':
      return 'Laporan Ringkasan Mingguan';
    case 'DQP Assessment':
      return 'Penilaian DQP';
    case '12-Hourly Report':
      return 'Laporan 12-Jam';
    default:
      return rpt;
  }
}

export function translateReportTypeZh(rpt: string): string {
  const parts = splitListItems(rpt);
  if (parts.length > 1) {
    return parts.map((p) => translateReportTypeZh(p)).join('及');
  }
  switch (rpt.trim()) {
    case 'Daily Report':
      return '每日报告';
    case 'Weekly Report':
      return '每周报告';
    case 'Weekly Summary Report':
      return '每周汇总报告';
    case 'DQP Assessment':
      return 'DQP评估报告';
    case '12-Hourly Report':
      return '12小时报告';
    default:
      return rpt;
  }
}

export function translateUnableReasonZh(reason: string): string {
  const parts = splitListItems(reason);
  if (parts.length > 1) {
    return parts.map((p) => translateUnableReasonZh(p)).join('及');
  }
  switch (reason.trim()) {
    case 'Link Down':
      return '链路中断 (Link Down)';
    case 'Lost Connection':
      return '连接丢失 (Lost Connection)';
    case 'Insufficient Data':
      return '数据不足 (Insufficient Data)';
    case 'No Live Wall Folder':
      return '无实时监测文件夹 (No Live Wall Folder)';
    default:
      return reason;
  }
}

export function translateMonthName(periodStr: string): string {
  let result = periodStr;
  for (let i = 0; i < 12; i += 1) {
    const regex = new RegExp(ENG_MONTHS[i], 'gi');
    result = result.replace(regex, IND_MONTHS[i]);
  }
  return result;
}

export function formatIsoToPeriodText(isoDate: string): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  const year = m[1];
  const monthIdx = parseInt(m[2], 10) - 1;
  const day = m[3];
  if (monthIdx < 0 || monthIdx > 11) return isoDate;
  return `${day} ${ENG_MONTHS[monthIdx]} ${year}`;
}

export function formatPeriodToChinese(periodStr: string): string {
  const iso = parsePeriodDate(periodStr);
  if (!iso) return periodStr;
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return periodStr;
  return `${m[1]} 年${parseInt(m[2], 10)}月${parseInt(m[3], 10)}日`;
}

export function formatPeriodDdmmyyyy(periodStr: string): string {
  const iso = parsePeriodDate(periodStr);
  if (!iso) return '';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return `${m[3]}${m[2]}${m[1]}`;
}

function buildValidatedIsoDate(yyyy: number, mm: number, dd: number): string | null {
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31 || yyyy < 1990 || yyyy > 2100) {
    return null;
  }
  const dt = new Date(yyyy, mm - 1, dd);
  if (dt.getFullYear() !== yyyy || dt.getMonth() !== mm - 1 || dt.getDate() !== dd) {
    return null;
  }
  return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

export function extractDateFromFileName(fileName: string): string | null {
  // 1. Check 8 contiguous digits (ddmmyyyy primary, yyyymmdd fallback)
  const digitMatches = fileName.match(/\d{8}/g) || [];
  for (const digits of digitMatches) {
    const ddFirst = buildValidatedIsoDate(
      parseInt(digits.slice(4, 8), 10),
      parseInt(digits.slice(2, 4), 10),
      parseInt(digits.slice(0, 2), 10)
    );
    if (ddFirst) return ddFirst;

    const yyyyFirst = buildValidatedIsoDate(
      parseInt(digits.slice(0, 4), 10),
      parseInt(digits.slice(4, 6), 10),
      parseInt(digits.slice(6, 8), 10)
    );
    if (yyyyFirst) return yyyyFirst;
  }

  // 2. Check separated YYYY-MM-DD / YYYY_MM_DD / YYYY.MM.DD
  const ymdMatch = fileName.match(/(?:^|\D)(\d{4})[-_./](\d{2})[-_./](\d{2})(?:\D|$)/);
  if (ymdMatch) {
    const iso = buildValidatedIsoDate(
      parseInt(ymdMatch[1], 10),
      parseInt(ymdMatch[2], 10),
      parseInt(ymdMatch[3], 10)
    );
    if (iso) return iso;
  }

  // 3. Check separated DD-MM-YYYY / DD_MM_YYYY / DD.MM.YYYY
  const dmyMatch = fileName.match(/(?:^|\D)(\d{2})[-_./](\d{2})[-_./](\d{4})(?:\D|$)/);
  if (dmyMatch) {
    const iso = buildValidatedIsoDate(
      parseInt(dmyMatch[3], 10),
      parseInt(dmyMatch[2], 10),
      parseInt(dmyMatch[1], 10)
    );
    if (iso) return iso;
  }

  return null;
}

export function parsePeriodDate(periodString: string): string | null {
  const trimmed = periodString.trim();
  if (!trimmed) return null;

  // YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) return trimmed;

  // DDMMYYYY
  if (/^\d{8}$/.test(trimmed)) {
    return extractDateFromFileName(trimmed);
  }

  // Translate Indonesian months back to English for parsing if needed
  let normalized = trimmed;
  for (let i = 0; i < 12; i += 1) {
    const re = new RegExp(IND_MONTHS[i], 'gi');
    normalized = normalized.replace(re, ENG_MONTHS[i]);
  }

  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return null;
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(
    parsed.getDate()
  ).padStart(2, '0')}`;
}

export interface FileValidationResult {
  valid: boolean;
  isPdf: boolean;
  radarMatch: boolean;
  dateMatch: boolean;
  expectedRadars: string[];
  matchedRadars: string[];
  fileDateISO: string | null;
  periodDateISO: string | null;
}

export function validateAttachmentFileName(
  fileName: string,
  sensorNum: string,
  periodString = ''
): FileValidationResult {
  const lower = fileName.toLowerCase();
  const compactLower = lower.replace(/[\s_-]+/g, '');
  const isPdf = lower.endsWith('.pdf');

  const expectedRadars = splitListItems(sensorNum);
  const matchedRadars = expectedRadars.filter((tok) => {
    const tLower = tok.toLowerCase();
    const tCompact = tLower.replace(/[\s_-]+/g, '');
    return lower.includes(tLower) || (tCompact.length > 0 && compactLower.includes(tCompact));
  });

  const radarMatch = expectedRadars.length > 0 ? matchedRadars.length > 0 : true;

  const fileDateISO = extractDateFromFileName(fileName);
  const periodDateISO = parsePeriodDate(periodString);
  const dateMatch =
    periodDateISO !== null && fileDateISO !== null && fileDateISO === periodDateISO;

  return {
    valid: isPdf && radarMatch && dateMatch,
    isPdf,
    radarMatch,
    dateMatch,
    expectedRadars,
    matchedRadars,
    fileDateISO,
    periodDateISO,
  };
}

export interface EmailComposeInput {
  siteName: string;
  sensorNum: string;
  reportType: string;
  period: string;
  picName: string;
  reason: string;
  language: EmailLanguage;
}

export function buildOutlookEmailTemplate(input: EmailComposeInput): {
  subject: string;
  htmlBody: string;
  textBody: string;
} {
  const { siteName, sensorNum, reportType, period, picName, reason, language } = input;
  const isIndo = language === 'Indonesia';
  const isChinese = language === 'Chinese';

  const enReportType = formatNaturalList(reportType, 'and');
  const enSensor = formatNaturalList(sensorNum, 'and');
  const enSite = formatNaturalList(siteName, 'and');
  const enReason = formatNaturalList(reason, 'and');

  const idReportType = translateReportType(reportType);
  const idSensor = formatNaturalList(sensorNum, 'dan');
  const idSite = formatNaturalList(siteName, 'dan');
  const idReason = formatNaturalList(reason, 'dan');

  const zhSensor = formatNaturalList(sensorNum, 'zh');
  const zhSite = formatNaturalList(siteName, 'zh');

  if (reason.trim()) {
    if (isChinese) {
      const zhType = translateReportTypeZh(reportType);
      const zhPeriod = formatPeriodToChinese(period);
      const zhReason = translateUnableReasonZh(reason);
      const ddmmyyyy = formatPeriodDdmmyyyy(period);
      const subject = `${
        ddmmyyyy ? `${ddmmyyyy}_` : ''
      }无法生成 ${enReportType} of ${enSensor} - ${enSite} period of ${period}`;

      const textBody = [
        '尊敬的客户，您好！',
        '',
        `谨此通知，由于${zhReason}，我们无法生成 ${zhSensor} - ${zhSite} ${zhPeriod}的${zhType}。由此带来的不便，敬请谅解，谢谢。`,
        '',
        'Dear Customer,',
        '',
        `We would like to inform you that we are unable to generate the ${enReportType} of ${enSensor} - ${enSite} period of ${period}, due to ${enReason}. Thank you.`,
        '',
        'Regards,',
        picName,
      ].join('\n');

      const htmlBody = `<p>尊敬的客户，您好！</p><p>谨此通知，由于<b>${escapeHtml(
        zhReason
      )}</b>，我们无法生成 <b>${escapeHtml(zhSensor)}</b> - <b>${escapeHtml(
        zhSite
      )}</b> <b>${escapeHtml(zhPeriod)}</b>的${escapeHtml(
        zhType
      )}。由此带来的不便，敬请谅解，谢谢。</p><p>Dear Customer,</p><p>We would like to inform you that we are unable to generate the ${escapeHtml(
        enReportType
      )} of <b>${escapeHtml(enSensor)}</b> - <b>${escapeHtml(
        enSite
      )}</b> period of <b>${escapeHtml(period)}</b>, due to <b>${escapeHtml(
        enReason
      )}</b>. Thank you.</p><p>Regards,<br>${escapeHtml(picName)}</p>`;

      return { subject, htmlBody, textBody };
    }

    if (isIndo) {
      const trPeriod = translateMonthName(period);
      const subject = `Tidak Dapat Memproses ${idReportType} ${idSensor} - ${idSite} Periode ${trPeriod}`;
      const textBody = [
        'Dengan Hormat,',
        '',
        `Kami informasikan bahwa ${idReportType} terhadap analisis data deformasi SSR dan SSR Data Quality Parameter pada ${idSensor} - ${idSite} periode ${trPeriod} tidak dapat dibuat dikarenakan ${idReason}. Kami mohon maaf atas ketidaknyamanannya. Terima kasih.`,
        '',
        'Salam,',
        picName,
      ].join('\n');
      const htmlBody = `<p>Dengan Hormat,</p><p>Kami informasikan bahwa ${escapeHtml(
        idReportType
      )} terhadap analisis data deformasi SSR dan SSR Data Quality Parameter pada <b>${escapeHtml(
        idSensor
      )}</b> - <b>${escapeHtml(idSite)}</b> periode <b>${escapeHtml(
        trPeriod
      )}</b> tidak dapat dibuat dikarenakan <b>${escapeHtml(
        idReason
      )}</b>. Kami mohon maaf atas ketidaknyamanannya. Terima kasih.</p><p>Salam,<br>${escapeHtml(
        picName
      )}</p>`;
      return { subject, htmlBody, textBody };
    }

    const subject = `Unable to Generate the ${enReportType} of ${enSensor} - ${enSite} period of ${period}`;
    const textBody = [
      'Dear All,',
      '',
      `We would like to inform you that we are unable to generate the ${enReportType} of ${enSensor} - ${enSite} period of ${period}, due to ${enReason}. Thank you.`,
      '',
      'Regards,',
      picName,
    ].join('\n');
    const htmlBody = `<p>Dear All,</p><p>We would like to inform you that we are unable to generate the ${escapeHtml(
      enReportType
    )} of <b>${escapeHtml(enSensor)}</b> - <b>${escapeHtml(enSite)}</b> period of <b>${escapeHtml(
      period
    )}</b>, due to <b>${escapeHtml(enReason)}</b>. Thank you.</p><p>Regards,<br>${escapeHtml(
      picName
    )}</p>`;
    return { subject, htmlBody, textBody };
  }

  if (isChinese) {
    const zhType = translateReportTypeZh(reportType);
    const zhPeriod = formatPeriodToChinese(period);
    const ddmmyyyy = formatPeriodDdmmyyyy(period);
    const subject = `${
      ddmmyyyy ? `${ddmmyyyy}_` : ''
    }${zhType} ${zhSensor} - ${zhSite} | ${enReportType} of ${enSensor} - ${enSite} period of ${period}`;

    const textBody = [
      '尊敬的客户，您好！',
      '',
      `请查看附件中的 ${zhSensor} - ${zhSite} ${zhPeriod}${zhType}。谢谢`,
      '',
      'Dear Customer,',
      '',
      `Please find attached the ${enReportType.toLowerCase()} for ${enSensor} - ${enSite} period ${period}. Thank you.`,
      '',
      'Regards,',
      picName,
    ].join('\n');

    const htmlBody = `<p>尊敬的客户，您好！</p><p>请查看附件中的 <b>${escapeHtml(
      zhSensor
    )}</b> - <b>${escapeHtml(zhSite)}</b> <b>${escapeHtml(zhPeriod)}</b>${escapeHtml(
      zhType
    )}。谢谢</p><p>Dear Customer,</p><p>Please find attached the ${escapeHtml(
      enReportType.toLowerCase()
    )} for <b>${escapeHtml(enSensor)}</b> - <b>${escapeHtml(
      enSite
    )}</b> period <b>${escapeHtml(period)}</b>. Thank you.</p><p>Regards,<br>${escapeHtml(
      picName
    )}</p>`;

    return { subject, htmlBody, textBody };
  }

  if (isIndo) {
    const trPeriod = translateMonthName(period);
    const subject = `${idReportType} ${idSensor} - ${idSite} periode ${trPeriod}`;
    const textBody = [
      'Dengan Hormat,',
      '',
      `Terlampir ${idReportType} terhadap analisis data deformasi dan SSR Data Quality Parameter pada ${idSensor} - ${idSite} periode ${trPeriod}. Terima kasih`,
      '',
      'Salam,',
      picName,
    ].join('\n');
    const htmlBody = `<p>Dengan Hormat,</p><p>Terlampir ${escapeHtml(
      idReportType
    )} terhadap analisis data deformasi dan SSR Data Quality Parameter pada <b>${escapeHtml(
      idSensor
    )}</b> - <b>${escapeHtml(idSite)}</b> periode <b>${escapeHtml(
      trPeriod
    )}</b>. Terima kasih</p><p>Salam,<br>${escapeHtml(picName)}</p>`;
    return { subject, htmlBody, textBody };
  }

  const subject = `${enReportType} of ${enSensor} - ${enSite} period of ${period}`;
  const textBody = [
    'Dear All,',
    '',
    `Please find attached the ${enReportType.toLowerCase()} for ${enSensor} - ${enSite} period ${period}. Thank you.`,
    '',
    'Regards,',
    picName,
  ].join('\n');
  const htmlBody = `<p>Dear All,</p><p>Please find attached the ${escapeHtml(
    enReportType.toLowerCase()
  )} for <b>${escapeHtml(enSensor)}</b> - <b>${escapeHtml(enSite)}</b> period <b>${escapeHtml(
    period
  )}</b>. Thank you.</p><p>Regards,<br>${escapeHtml(picName)}</p>`;
  return { subject, htmlBody, textBody };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildMailtoHref(params: {
  to: string;
  cc: string;
  subject: string;
  bodyText: string;
}): string {
  const query: string[] = [];
  if (params.cc.trim()) {
    query.push(`cc=${encodeURIComponent(params.cc.trim())}`);
  }
  query.push(`subject=${encodeURIComponent(params.subject)}`);
  query.push(`body=${encodeURIComponent(params.bodyText)}`);
  return `mailto:${encodeURIComponent(params.to.trim())}?${query.join('&')}`;
}

export function buildOutlookWebHref(params: {
  to: string;
  cc: string;
  subject: string;
  bodyText: string;
}): string {
  const sp = new URLSearchParams();
  if (params.to.trim()) sp.set('to', params.to.trim());
  if (params.cc.trim()) sp.set('cc', params.cc.trim());
  sp.set('subject', params.subject);
  sp.set('body', params.bodyText);
  return `https://outlook.office.com/mail/deeplink/compose?${sp.toString()}`;
}

function uint8ToBase64Lines(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk);
    binary += String.fromCharCode(...slice);
  }
  const b64 = btoa(binary);
  return b64.match(/.{1,76}/g)?.join('\r\n') || b64;
}

function utf8ToBase64Lines(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return uint8ToBase64Lines(bytes);
}

function encodeRfc2047(text: string): string {
  if (/^[\x20-\x7E]*$/.test(text)) return text;
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

export async function createEmlDraftBlob(params: {
  to: string;
  cc: string;
  subject: string;
  htmlBody: string;
  files: File[];
}): Promise<Blob> {
  const mixedBoundary = `----=_iAssign_Mixed_${Date.now()}`;
  const altBoundary = `----=_iAssign_Alt_${Date.now()}`;
  const lines: string[] = [
    `Date: ${new Date().toUTCString()}`,
    `To: ${params.to.trim()}`,
  ];
  if (params.cc.trim()) {
    lines.push(`Cc: ${params.cc.trim()}`);
  }
  lines.push(
    `Subject: ${encodeRfc2047(params.subject)}`,
    'X-Unsent: 1',
    'MIME-Version: 1.0'
  );

  if (params.files.length === 0) {
    lines.push(
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      utf8ToBase64Lines(params.htmlBody)
    );
  } else {
    lines.push(
      `Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
      '',
      `--${mixedBoundary}`,
      `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
      '',
      `--${altBoundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      utf8ToBase64Lines(params.htmlBody),
      '',
      `--${altBoundary}--`
    );

    for (const file of params.files) {
      const buf = await file.arrayBuffer();
      const b64 = uint8ToBase64Lines(new Uint8Array(buf));
      const safeName = file.name.replace(/["\r\n]/g, '_');
      const mime = file.type || 'application/pdf';
      lines.push(
        '',
        `--${mixedBoundary}`,
        `Content-Type: ${mime}; name="${safeName}"`,
        `Content-Disposition: attachment; filename="${safeName}"`,
        'Content-Transfer-Encoding: base64',
        '',
        b64
      );
    }

    lines.push('', `--${mixedBoundary}--`);
  }

  return new Blob([lines.join('\r\n')], { type: 'message/rfc822' });
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
