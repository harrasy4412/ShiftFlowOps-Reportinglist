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

export type EmailLanguage = 'English' | 'Indonesia';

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

export function translateReportType(rpt: string): string {
  switch (rpt.trim()) {
    case 'Daily Report':
      return 'Laporan Harian';
    case 'Weekly Report':
      return 'Laporan Mingguan';
    case 'DQP Assessment':
      return 'Penilaian DQP';
    default:
      return rpt;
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

export function extractDateFromFileName(fileName: string): string | null {
  const match = fileName.match(/\d{8}/);
  if (!match) return null;
  const digits = match[0];
  const dd = parseInt(digits.slice(0, 2), 10);
  const mm = parseInt(digits.slice(2, 4), 10);
  const yyyy = parseInt(digits.slice(4, 8), 10);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31 || yyyy < 1990 || yyyy > 2100) {
    return null;
  }
  const dt = new Date(yyyy, mm - 1, dd);
  if (dt.getFullYear() !== yyyy || dt.getMonth() !== mm - 1 || dt.getDate() !== dd) {
    return null;
  }
  return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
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
  siteMatch: boolean;
  reportMatch: boolean;
  dateMatch: boolean;
  fileDateISO: string | null;
  periodDateISO: string | null;
  reportKeyword: string;
}

export function validateAttachmentFileName(
  fileName: string,
  siteName: string,
  reportType: string,
  periodString: string
): FileValidationResult {
  const lower = fileName.toLowerCase();
  const isPdf = lower.endsWith('.pdf');
  const reportKeyword = reportType.trim();
  const periodDateISO = parsePeriodDate(periodString);
  const fileDateISO = extractDateFromFileName(fileName);

  const siteMatch = siteName.trim()
    ? lower.includes(siteName.trim().toLowerCase())
    : false;
  const reportMatch = reportKeyword
    ? lower.includes(reportKeyword.toLowerCase())
    : false;
  const dateMatch =
    periodDateISO !== null && fileDateISO !== null && fileDateISO === periodDateISO;

  return {
    valid: isPdf && siteMatch && reportMatch && dateMatch,
    isPdf,
    siteMatch,
    reportMatch,
    dateMatch,
    fileDateISO,
    periodDateISO,
    reportKeyword,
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

  if (reason.trim()) {
    if (isIndo) {
      const trType = translateReportType(reportType);
      const trPeriod = translateMonthName(period);
      const subject = `Tidak Dapat Memproses ${trType} ${sensorNum} - ${siteName} Periode ${trPeriod}`;
      const textBody = [
        'Dengan Hormat,',
        '',
        `Kami informasikan bahwa ${trType} terhadap analisis data deformasi SSR dan SSR Data Quality Parameter pada ${sensorNum} - ${siteName} periode ${trPeriod} tidak dapat dibuat dikarenakan ${reason}. Kami mohon maaf atas ketidaknyamanannya. Terima kasih.`,
        '',
        'Salam,',
        picName,
      ].join('\n');
      const htmlBody = `<p>Dengan Hormat,</p><p>Kami informasikan bahwa ${escapeHtml(
        trType
      )} terhadap analisis data deformasi SSR dan SSR Data Quality Parameter pada <b>${escapeHtml(
        sensorNum
      )}</b> - <b>${escapeHtml(siteName)}</b> periode <b>${escapeHtml(
        trPeriod
      )}</b> tidak dapat dibuat dikarenakan <b>${escapeHtml(
        reason
      )}</b>. Kami mohon maaf atas ketidaknyamanannya. Terima kasih.</p><p>Salam,<br>${escapeHtml(
        picName
      )}</p>`;
      return { subject, htmlBody, textBody };
    }

    const subject = `Unable to Generate the ${reportType} of ${sensorNum} - ${siteName} period of ${period}`;
    const textBody = [
      'Dear All,',
      '',
      `We would like to inform you that we are unable to generate the ${reportType} of ${sensorNum} - ${siteName} period of ${period}, due to ${reason}. Thank you.`,
      '',
      'Regards,',
      picName,
    ].join('\n');
    const htmlBody = `<p>Dear All,</p><p>We would like to inform you that we are unable to generate the ${escapeHtml(
      reportType
    )} of <b>${escapeHtml(sensorNum)}</b> - <b>${escapeHtml(siteName)}</b> period of <b>${escapeHtml(
      period
    )}</b>, due to <b>${escapeHtml(reason)}</b>. Thank you.</p><p>Regards,<br>${escapeHtml(
      picName
    )}</p>`;
    return { subject, htmlBody, textBody };
  }

  if (isIndo) {
    const trType = translateReportType(reportType);
    const trPeriod = translateMonthName(period);
    const subject = `${trType} ${sensorNum} - ${siteName} periode ${trPeriod}`;
    const textBody = [
      'Dengan Hormat,',
      '',
      `Terlampir ${trType} terhadap analisis data deformasi dan SSR Data Quality Parameter pada ${sensorNum} - ${siteName} periode ${trPeriod}. Terima kasih`,
      '',
      'Salam,',
      picName,
    ].join('\n');
    const htmlBody = `<p>Dengan Hormat,</p><p>Terlampir ${escapeHtml(
      trType
    )} terhadap analisis data deformasi dan SSR Data Quality Parameter pada <b>${escapeHtml(
      sensorNum
    )}</b> - <b>${escapeHtml(siteName)}</b> periode <b>${escapeHtml(
      trPeriod
    )}</b>. Terima kasih</p><p>Salam,<br>${escapeHtml(picName)}</p>`;
    return { subject, htmlBody, textBody };
  }

  const subject = `${reportType} of ${sensorNum} - ${siteName} period of ${period}`;
  const textBody = [
    'Dear All,',
    '',
    `Please find attached the ${reportType.toLowerCase()} for ${sensorNum} - ${siteName} period ${period}. Thank you.`,
    '',
    'Regards,',
    picName,
  ].join('\n');
  const htmlBody = `<p>Dear All,</p><p>Please find attached the ${escapeHtml(
    reportType.toLowerCase()
  )} for <b>${escapeHtml(sensorNum)}</b> - <b>${escapeHtml(siteName)}</b> period <b>${escapeHtml(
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
  const mixedBoundary = `----=_ShiftFlow_Mixed_${Date.now()}`;
  const altBoundary = `----=_ShiftFlow_Alt_${Date.now()}`;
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
