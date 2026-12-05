import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  Globe,
  Mail,
  Paperclip,
  Plus,
  RotateCcw,
  Send,
  Settings2,
  Trash2,
  Upload,
} from 'lucide-react';
import { TopScrollContainer } from '../components/TopScrollContainer';
import {
  OUTLOOK_REPORT_TYPES,
  OUTLOOK_UNABLE_REASONS,
  EmailLanguage,
  FileValidationResult,
  buildMailtoHref,
  buildOutlookEmailTemplate,
  buildOutlookWebHref,
  createEmlDraftBlob,
  formatIsoToPeriodText,
  formatPeriodDdmmyyyy,
  splitListItems,
  triggerFileDownload,
  validateAttachmentFileName,
} from '../engine/outlookMail';
import { WordCompileSummary, compileWordDocuments } from '../engine/wordCompiler';
import { minToText } from '../engine/timeUtils';
import {
  GeneratedRun,
  MasterReport,
  ReportQueueEntry,
  RosterEntry,
  SiteEmailConfig,
} from '../types/reporting';

interface OutlookCompilerViewProps {
  master: MasterReport[];
  roster: RosterEntry[];
  run: GeneratedRun | null;
  queue: Record<string, ReportQueueEntry>;
  emailConfigs: SiteEmailConfig[];
  onUpdateEmailConfigs: (configs: SiteEmailConfig[]) => void;
  onUpdateQueueEntry?: (reportId: string, patch: Partial<ReportQueueEntry>) => void;
  onNotify: (tone: 'info' | 'success' | 'warning', message: string) => void;
}

type SubTab = 'compose' | 'word' | 'mapping';

interface AttachedPdfItem {
  id: string;
  file: File;
  validation: FileValidationResult;
}

interface RejectedPdfItem {
  name: string;
  validation: FileValidationResult;
}

interface WordQueueItem {
  id: string;
  file: File;
}

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function mapReportNameToOutlookType(reportName: string, frequency: string): string {
  const n = reportName.toLowerCase();
  if (n.includes('dqp')) return 'DQP Assessment';
  if (n.includes('weekly summary')) return 'Weekly Summary Report';
  if (n.includes('weekly')) return 'Weekly Report';
  if (n.includes('12') && n.includes('hour')) return '12-Hourly Report';
  if (frequency === 'Weekly') return 'Weekly Report';
  return 'Daily Report';
}

function resolveSiteEmailRule(
  configs: SiteEmailConfig[],
  site: string,
  sensor: string
): SiteEmailConfig | null {
  const sNorm = site.trim().toLowerCase();
  const rNorm = sensor.trim().toLowerCase();
  if (!sNorm) return null;

  const exact = configs.find(
    (c) =>
      c.site.trim().toLowerCase() === sNorm &&
      c.sensor.trim().toLowerCase() === rNorm &&
      rNorm !== ''
  );
  if (exact) return exact;

  const siteDefault = configs.find(
    (c) => c.site.trim().toLowerCase() === sNorm && !c.sensor.trim()
  );
  if (siteDefault) return siteDefault;

  return configs.find((c) => c.site.trim().toLowerCase() === sNorm) || null;
}

function inferDefaultSiteLanguage(site: string): EmailLanguage {
  const lower = site.trim().toLowerCase();
  if (lower.includes('hami') || lower.includes('china') || lower.includes('zijin')) {
    return 'Chinese';
  }
  if (
    lower.includes('pama') ||
    lower.includes('freeport') ||
    lower.includes('ptfi') ||
    lower.includes('indonesia') ||
    lower.includes('kpp') ||
    lower.includes('mifa') ||
    lower.includes('sebuku')
  ) {
    return 'Indonesia';
  }
  return 'English';
}

function escapeHtmlParagraphs(text: string): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return escaped
    .split(/\n{2,}/)
    .map((block) => `<p>${block.replace(/\n/g, '<br>')}</p>`)
    .join('');
}

export const OutlookCompilerView: React.FC<OutlookCompilerViewProps> = ({
  master,
  roster,
  run,
  queue,
  emailConfigs,
  onUpdateEmailConfigs,
  onUpdateQueueEntry,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('compose');

  // === Outlook Composer State ===
  const initialDate = run?.shiftDate || getTodayIso();
  const [selectedQueueIds, setSelectedQueueIds] = useState<string[]>([]);
  const [queueSearch, setQueueSearch] = useState<string>('');
  const [reportType, setReportType] = useState<string>('Daily Report');
  const [siteName, setSiteName] = useState<string>('');
  const [sensorNum, setSensorNum] = useState<string>('');
  const [periodIso, setPeriodIso] = useState<string>(initialDate);
  const [periodText, setPeriodText] = useState<string>(() => formatIsoToPeriodText(initialDate));
  const [picName, setPicName] = useState<string>('');
  const [unableReason, setUnableReason] = useState<string>('');
  const [language, setLanguage] = useState<EmailLanguage>('English');
  const [toAddress, setToAddress] = useState<string>('');
  const [ccAddress, setCcAddress] = useState<string>('');
  const [strictPdfValidation, setStrictPdfValidation] = useState<boolean>(true);
  const [clearReasonAfterSend, setClearReasonAfterSend] = useState<boolean>(true);

  const [manualOverrideEmail, setManualOverrideEmail] = useState<boolean>(false);
  const [subject, setSubject] = useState<string>('');
  const [bodyText, setBodyText] = useState<string>('');
  const [htmlBodyPreview, setHtmlBodyPreview] = useState<string>('');

  const [attachedPdfs, setAttachedPdfs] = useState<AttachedPdfItem[]>([]);
  const [rejectedPdfs, setRejectedPdfs] = useState<RejectedPdfItem[]>([]);
  const [pdfDragOver, setPdfDragOver] = useState(false);
  const [creatingDraft, setCreatingDraft] = useState(false);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  // === Word Compiler State ===
  const [wordQueue, setWordQueue] = useState<WordQueueItem[]>([]);
  const [wordDragOver, setWordDragOver] = useState(false);
  const [insertPageBreak, setInsertPageBreak] = useState(true);
  const [compiledFileName, setCompiledFileName] = useState(
    `Compiled_Report_${getTodayIso()}.docx`
  );
  const [compilingWord, setCompilingWord] = useState(false);
  const [wordError, setWordError] = useState<string | null>(null);
  const [wordSummary, setWordSummary] = useState<WordCompileSummary | null>(null);
  const wordInputRef = useRef<HTMLInputElement | null>(null);

  // === Mapping State ===
  const [mappingSearch, setMappingSearch] = useState('');
  const [newSiteRule, setNewSiteRule] = useState<SiteEmailConfig>({
    site: '',
    sensor: '',
    language: 'English',
    to: '',
    cc: '',
  });

  // Unique Sites and Sensors from Master + EmailConfigs
  const siteOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of master) {
      if (r.site.trim()) set.add(r.site.trim());
    }
    for (const c of emailConfigs) {
      if (c.site.trim()) set.add(c.site.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [master, emailConfigs]);

  const sensorOptions = useMemo(() => {
    const target = siteName.trim().toLowerCase();
    const set = new Set<string>();
    for (const r of master) {
      if (!target || r.site.trim().toLowerCase() === target) {
        if (r.radar.trim()) set.add(r.radar.trim());
      }
    }
    for (const c of emailConfigs) {
      if ((!target || c.site.trim().toLowerCase() === target) && c.sensor.trim()) {
        set.add(c.sensor.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [master, emailConfigs, siteName]);

  const rosterPicNames = useMemo(() => {
    const set = new Set<string>();
    for (const entry of roster) {
      if (entry.dayName.trim()) set.add(entry.dayName.trim());
      if (entry.nightName.trim()) set.add(entry.nightName.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [roster]);

  const queueSelectItems = useMemo(() => {
    if (!run) return [];
    const personByCode = new Map(run.personnel.map((p) => [p.code, p]));
    return run.reports.map((rep) => {
      const asg = run.assignments[rep.id];
      const person = asg?.personCode ? personByCode.get(asg.personCode) : undefined;
      const q = queue[rep.id];
      return {
        rep,
        personName: person?.rawName || person?.displayName || '',
        personCode: asg?.personCode || '',
        status: q?.status || 'Not Started',
        unableReason: q?.unableReason || '',
      };
    });
  }, [run, queue]);

  const filteredQueueSelectItems = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    if (!q) return queueSelectItems;
    return queueSelectItems.filter(
      ({ rep, personName, personCode, status }) =>
        rep.id.toLowerCase().includes(q) ||
        rep.site.toLowerCase().includes(q) ||
        rep.radar.toLowerCase().includes(q) ||
        rep.reportName.toLowerCase().includes(q) ||
        personName.toLowerCase().includes(q) ||
        personCode.toLowerCase().includes(q) ||
        status.toLowerCase().includes(q)
    );
  }, [queueSelectItems, queueSearch]);

  // Initialize first site if empty
  useEffect(() => {
    if (!siteName && siteOptions.length > 0) {
      const firstSite = siteOptions[0];
      setSiteName(firstSite);
      const sensors = master
        .filter((r) => r.site.trim().toLowerCase() === firstSite.toLowerCase())
        .map((r) => r.radar.trim())
        .filter(Boolean);
      const firstSensor = sensors[0] || '';
      setSensorNum(firstSensor);
      const rule = resolveSiteEmailRule(emailConfigs, firstSite, firstSensor);
      if (rule) {
        setLanguage(rule.language);
        setToAddress(rule.to);
        setCcAddress(rule.cc);
      }
    }
  }, [siteName, siteOptions, master, emailConfigs]);

  // Sync subject/body from template when fields change and not manually overridden
  const generatedTemplate = useMemo(
    () =>
      buildOutlookEmailTemplate({
        siteName: siteName.trim() || '[Site Name]',
        sensorNum: sensorNum.trim() || '[Sensor]',
        reportType,
        period: periodText.trim() || '[Period]',
        picName: picName.trim() || '[PIC Name]',
        reason: unableReason === 'Other' ? '[Other Reason]' : unableReason,
        language,
      }),
    [siteName, sensorNum, reportType, periodText, picName, unableReason, language]
  );

  useEffect(() => {
    if (!manualOverrideEmail) {
      setSubject(generatedTemplate.subject);
      setBodyText(generatedTemplate.textBody);
      setHtmlBodyPreview(generatedTemplate.htmlBody);
    }
  }, [generatedTemplate, manualOverrideEmail]);

  // Re-evaluate attached PDFs whenever sensorNum or period changes
  useEffect(() => {
    const effectivePeriod = periodText.trim() || periodIso;
    setAttachedPdfs((prev) =>
      prev.map((item) => ({
        ...item,
        validation: validateAttachmentFileName(item.file.name, sensorNum, effectivePeriod),
      }))
    );
  }, [sensorNum, periodText, periodIso]);

  const handleSiteChange = (nextSite: string) => {
    setSiteName(nextSite);
    const matchingSensors = master
      .filter((r) => r.site.trim().toLowerCase() === nextSite.trim().toLowerCase())
      .map((r) => r.radar.trim())
      .filter(Boolean);
    const nextSensor = matchingSensors.includes(sensorNum)
      ? sensorNum
      : matchingSensors[0] || '';
    setSensorNum(nextSensor);

    const rule = resolveSiteEmailRule(emailConfigs, nextSite, nextSensor);
    if (rule) {
      setLanguage(rule.language);
      setToAddress(rule.to);
      setCcAddress(rule.cc);
    } else {
      setLanguage(inferDefaultSiteLanguage(nextSite));
      setToAddress('');
      setCcAddress('');
    }
  };

  const handleSensorChange = (nextSensor: string) => {
    setSensorNum(nextSensor);
    const rule = resolveSiteEmailRule(emailConfigs, siteName, nextSensor);
    if (rule) {
      setLanguage(rule.language);
      setToAddress(rule.to);
      setCcAddress(rule.cc);
    }
  };

  const applyQueueSelection = (nextIds: string[]) => {
    setSelectedQueueIds(nextIds);
    if (nextIds.length === 0) return;

    const selectedSet = new Set(nextIds);
    const selectedItems = queueSelectItems.filter((x) => selectedSet.has(x.rep.id));
    if (selectedItems.length === 0) return;

    const uniqueOrdered = (values: string[]): string[] => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const raw of values) {
        const trimmed = raw.trim();
        if (!trimmed) continue;
        const key = trimmed.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(trimmed);
      }
      return out;
    };

    const uniqueSites = uniqueOrdered(selectedItems.map((x) => x.rep.site));
    const uniqueSensors = uniqueOrdered(selectedItems.map((x) => x.rep.radar));
    const uniqueReportTypes = uniqueOrdered(
      selectedItems.map((x) => mapReportNameToOutlookType(x.rep.reportName, x.rep.frequency))
    );
    const uniquePics = uniqueOrdered(selectedItems.map((x) => x.personName));

    setSiteName(uniqueSites.join(', '));
    setSensorNum(uniqueSensors.join(', '));
    setReportType(uniqueReportTypes.join(', '));

    if (run?.shiftDate) {
      setPeriodIso(run.shiftDate);
      setPeriodText(formatIsoToPeriodText(run.shiftDate));
    }
    if (uniquePics.length > 0) {
      setPicName(uniquePics.join(', '));
    }

    const mappedReasons = uniqueOrdered(
      selectedItems.map((x) =>
        x.unableReason === 'Lost connection' ? 'Lost Connection' : x.unableReason
      )
    );
    const allUnable = selectedItems.every(
      (x) => x.status === 'Unable' || Boolean(x.unableReason.trim())
    );
    if (allUnable && mappedReasons.length > 0) {
      setUnableReason(mappedReasons.join(', '));
    } else if (selectedItems.length === 1 && mappedReasons.length === 1) {
      setUnableReason(mappedReasons[0]);
    } else {
      setUnableReason('');
    }

    const toTokens: string[] = [];
    const ccTokens: string[] = [];
    const languages = new Set<EmailLanguage>();

    for (const item of selectedItems) {
      const rule = resolveSiteEmailRule(emailConfigs, item.rep.site, item.rep.radar);
      if (rule) {
        languages.add(rule.language);
        for (const addr of rule.to.split(/[;,]+/)) {
          if (addr.trim()) toTokens.push(addr.trim());
        }
        for (const addr of rule.cc.split(/[;,]+/)) {
          if (addr.trim()) ccTokens.push(addr.trim());
        }
      } else {
        languages.add(inferDefaultSiteLanguage(item.rep.site));
      }
    }

    if (languages.has('Chinese')) {
      setLanguage('Chinese');
    } else if (languages.has('Indonesia')) {
      setLanguage('Indonesia');
    } else {
      setLanguage('English');
    }

    setToAddress(uniqueOrdered(toTokens).join('; '));
    setCcAddress(uniqueOrdered(ccTokens).join('; '));
    setManualOverrideEmail(false);
  };

  const toggleQueueReport = (reportId: string) => {
    const exists = selectedQueueIds.includes(reportId);
    const nextIds = exists
      ? selectedQueueIds.filter((id) => id !== reportId)
      : [...selectedQueueIds, reportId];
    applyQueueSelection(nextIds);
  };

  const handleAddPdfFiles = (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const accepted: AttachedPdfItem[] = [];
    const rejected: RejectedPdfItem[] = [];

    const effectivePeriod = periodText.trim() || periodIso;
    for (const file of files) {
      const validation = validateAttachmentFileName(file.name, sensorNum, effectivePeriod);
      if (!validation.isPdf) {
        rejected.push({ name: file.name, validation });
        continue;
      }
      if (strictPdfValidation && !validation.valid) {
        rejected.push({ name: file.name, validation });
        continue;
      }
      accepted.push({
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
        file,
        validation,
      });
    }

    if (accepted.length > 0) {
      setAttachedPdfs((prev) => {
        const existingNames = new Set(prev.map((p) => p.file.name));
        const uniqueNew = accepted.filter((a) => !existingNames.has(a.file.name));
        return [...prev, ...uniqueNew];
      });
    }
    setRejectedPdfs(rejected);

    if (rejected.length > 0 && accepted.length === 0) {
      onNotify(
        'warning',
        `${rejected.length} PDF file(s) failed ValidateFileStructure check.`
      );
    } else if (rejected.length > 0) {
      onNotify(
        'warning',
        `Attached ${accepted.length} file(s); ${rejected.length} rejected by filename validation.`
      );
    } else if (accepted.length > 0) {
      onNotify('success', `Attached ${accepted.length} PDF file(s).`);
    }
  };

  const isFormComplete =
    Boolean(reportType.trim()) &&
    Boolean(siteName.trim()) &&
    Boolean(sensorNum.trim()) &&
    Boolean(periodText.trim()) &&
    Boolean(picName.trim());

  const isUnableMode = Boolean(unableReason.trim());

  const handleDownloadEmlDraft = async () => {
    if (!isFormComplete) {
      onNotify(
        'warning',
        isUnableMode
          ? 'Please complete all fields before sending unable notification.'
          : 'Please complete all fields (Report Type, Site, Sensor, Period, PIC) first.'
      );
      return;
    }

    if (unableReason === 'Other') {
      onNotify('warning', 'Silakan isi alasan Unable pada kolom Other terlebih dahulu.');
      return;
    }

    if (!isUnableMode && attachedPdfs.length === 0) {
      onNotify('warning', 'Please attach at least one PDF file for Normal Email Mode.');
      return;
    }

    setCreatingDraft(true);
    try {
      const effectiveTo = toAddress.trim() || siteName.trim();
      const effectiveHtml = manualOverrideEmail
        ? escapeHtmlParagraphs(bodyText)
        : htmlBodyPreview;
      const blob = await createEmlDraftBlob({
        to: effectiveTo,
        cc: ccAddress.trim(),
        subject: subject.trim(),
        htmlBody: effectiveHtml,
        files: isUnableMode ? [] : attachedPdfs.map((a) => a.file),
      });

      const safeSite = siteName.trim().replace(/[^a-z0-9-_]+/gi, '_').slice(0, 40) || 'Site';
      const safeSensor = sensorNum.trim().replace(/[^a-z0-9-_]+/gi, '_').slice(0, 40) || 'Sensor';
      const prefix = isUnableMode ? 'UNABLE_' : '';
      triggerFileDownload(blob, `${prefix}${safeSite}_${safeSensor}_${periodIso || 'report'}.eml`);

      if (isUnableMode && clearReasonAfterSend) {
        setUnableReason('');
      }
      onNotify(
        'success',
        'Outlook draft (.eml) downloaded. Double-click the file to open Outlook Compose with all fields & attachments ready.'
      );
    } catch (err) {
      onNotify(
        'warning',
        err instanceof Error ? err.message : 'Failed to build Outlook .eml draft.'
      );
    } finally {
      setCreatingDraft(false);
    }
  };

  const handleCopyEmailContent = async () => {
    const content = `Subject: ${subject}\n\n${bodyText}`;
    try {
      await navigator.clipboard.writeText(content);
      onNotify('success', 'Subject and email body copied to clipboard.');
    } catch {
      onNotify('warning', 'Clipboard access denied by browser.');
    }
  };

  const handleMarkQueueSent = () => {
    if (selectedQueueIds.length === 0 || !onUpdateQueueEntry) return;
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    for (const reportId of selectedQueueIds) {
      onUpdateQueueEntry(reportId, {
        sentTime: hhmm,
        ...(isUnableMode ? { status: 'Unable' } : { status: 'Done', done: true }),
      });
    }
    onNotify(
      'success',
      `Marked ${selectedQueueIds.length} report(s) Sent Time at ${hhmm} in Report Progress.`
    );
  };

  const mailtoHref = useMemo(
    () =>
      buildMailtoHref({
        to: toAddress.trim() || siteName.trim(),
        cc: ccAddress.trim(),
        subject,
        bodyText,
      }),
    [toAddress, siteName, ccAddress, subject, bodyText]
  );

  const outlookWebHref = useMemo(
    () =>
      buildOutlookWebHref({
        to: toAddress.trim() || siteName.trim(),
        cc: ccAddress.trim(),
        subject,
        bodyText,
      }),
    [toAddress, siteName, ccAddress, subject, bodyText]
  );

  // === Word Compiler handlers ===
  const handleAddWordFiles = (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const validDocs = files.filter((f) => f.name.toLowerCase().endsWith('.docx'));
    const skipped = files.length - validDocs.length;

    if (validDocs.length > 0) {
      setWordQueue((prev) => [
        ...prev,
        ...validDocs.map((file) => ({
          id: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
          file,
        })),
      ]);
      setWordError(null);
      setWordSummary(null);
    }
    if (skipped > 0) {
      onNotify('warning', `Skipped ${skipped} non-.docx file(s). Only .docx files can be merged.`);
    }
  };

  const moveWordItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= wordQueue.length) return;
    setWordQueue((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleCompileWord = async () => {
    if (wordQueue.length === 0) {
      onNotify('warning', 'Add at least one .docx Word file to compile.');
      return;
    }
    setCompilingWord(true);
    setWordError(null);
    try {
      const { blob, summary } = await compileWordDocuments(
        wordQueue.map((w) => w.file),
        { insertPageBreak }
      );
      const outName = compiledFileName.trim().toLowerCase().endsWith('.docx')
        ? compiledFileName.trim()
        : `${compiledFileName.trim() || `Compiled_Report_${getTodayIso()}`}.docx`;
      triggerFileDownload(blob, outName);
      setWordSummary(summary);
      onNotify(
        'success',
        `Compiled ${summary.fileCount} Word file(s) into ${outName} (${summary.paragraphCount} paragraphs).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to compile Word documents.';
      setWordError(msg);
      onNotify('warning', msg);
    } finally {
      setCompilingWord(false);
    }
  };

  // === Mapping Table Handlers ===
  const filteredMappings = useMemo(() => {
    const q = mappingSearch.trim().toLowerCase();
    if (!q) return emailConfigs;
    return emailConfigs.filter(
      (c) =>
        c.site.toLowerCase().includes(q) ||
        c.sensor.toLowerCase().includes(q) ||
        c.to.toLowerCase().includes(q) ||
        c.cc.toLowerCase().includes(q)
    );
  }, [emailConfigs, mappingSearch]);

  const handleSyncMissingSites = () => {
    const existingSites = new Set(
      emailConfigs
        .filter((c) => !c.sensor.trim())
        .map((c) => c.site.trim().toLowerCase())
    );
    const additions: SiteEmailConfig[] = [];
    for (const s of siteOptions) {
      if (!existingSites.has(s.toLowerCase())) {
        existingSites.add(s.toLowerCase());
        additions.push({
          site: s,
          sensor: '',
          language: inferDefaultSiteLanguage(s),
          to: '',
          cc: '',
        });
      }
    }
    if (additions.length === 0) {
      onNotify('info', 'All Master Report sites already exist in Site Email & Language mapping.');
      return;
    }
    onUpdateEmailConfigs(
      [...emailConfigs, ...additions].sort((a, b) => a.site.localeCompare(b.site))
    );
    onNotify('success', `Added ${additions.length} missing site(s) from Master Reports.`);
  };

  const handleAddCustomRule = () => {
    if (!newSiteRule.site.trim()) {
      onNotify('warning', 'Site Name is required to add an email rule.');
      return;
    }
    onUpdateEmailConfigs([
      {
        site: newSiteRule.site.trim(),
        sensor: newSiteRule.sensor.trim(),
        language: newSiteRule.language,
        to: newSiteRule.to.trim(),
        cc: newSiteRule.cc.trim(),
      },
      ...emailConfigs,
    ]);
    setNewSiteRule({ site: '', sensor: '', language: 'English', to: '', cc: '' });
    onNotify('success', 'Site email & language rule added.');
  };

  return (
    <div className="space-y-6">
      {/* Page Header & Sub-tab Switcher */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-slate-900">
            Compile and Sent
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Select single or multiple reports from Report Progress to send via Outlook with PDF validation, bilingual templates, or compile .docx files.
          </p>
        </div>

        <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 self-start">
          {(
            [
              ['compose', 'Outlook Email & PDF', Mail],
              ['word', 'Compile Word (.docx)', FileText],
              ['mapping', 'Site Language & Recipients', Settings2],
            ] as Array<[SubTab, string, React.ComponentType<{ className?: string }>]>
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                subTab === id
                  ? 'bg-[#0F4C81] text-white font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SUB-TAB 1: OUTLOOK EMAIL & PDF ATTACHMENT                             */}
      {/* ===================================================================== */}
      {subTab === 'compose' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left Column: Composer Form + PDF Validation */}
          <div className="space-y-5 xl:col-span-7">
            {/* Multi-Select Reports from Active Report Progress */}
            {queueSelectItems.length > 0 && (
              <section className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-xs font-semibold text-slate-900">
                      Select Reports from Current Shift ({run?.shiftTitle} · {run?.shiftDate})
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Check one or multiple reports to send together — Site, Radar, Report Type, PIC, Recipients, and Language update automatically.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedQueueIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => applyQueueSelection([])}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Clear ({selectedQueueIds.length})
                      </button>
                    )}
                    {selectedQueueIds.length > 0 && onUpdateQueueEntry && (
                      <button
                        type="button"
                        onClick={handleMarkQueueSent}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Sent ({selectedQueueIds.length}) in Progress
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="search"
                    value={queueSearch}
                    onChange={(e) => setQueueSearch(e.target.value)}
                    placeholder="Filter reports by ID, site, radar, PIC, or status..."
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none"
                  />
                  {filteredQueueSelectItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const visibleIds = filteredQueueSelectItems.map((x) => x.rep.id);
                        const allSelected = visibleIds.every((id) =>
                          selectedQueueIds.includes(id)
                        );
                        if (allSelected) {
                          const visibleSet = new Set(visibleIds);
                          applyQueueSelection(
                            selectedQueueIds.filter((id) => !visibleSet.has(id))
                          );
                        } else {
                          const merged = Array.from(
                            new Set([...selectedQueueIds, ...visibleIds])
                          );
                          applyQueueSelection(merged);
                        }
                      }}
                      className="whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Toggle Visible ({filteredQueueSelectItems.length})
                    </button>
                  )}
                </div>

                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 rounded-md border border-slate-200 bg-slate-50/40">
                  {filteredQueueSelectItems.map(
                    ({ rep, personName, personCode, status }) => {
                      const checked = selectedQueueIds.includes(rep.id);
                      return (
                        <label
                          key={rep.id}
                          className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-xs transition-colors ${
                            checked ? 'bg-sky-50/80' : 'hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleQueueReport(rep.id)}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-[#0F4C81] focus:ring-[#0F4C81]"
                            />
                            <span className="font-mono-num font-semibold text-slate-900 shrink-0">
                              {rep.id}
                            </span>
                            <span className="truncate font-medium text-slate-800">
                              {rep.site} · {rep.radar}
                            </span>
                            <span className="hidden sm:inline truncate text-[11px] text-slate-500">
                              ({rep.reportName})
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 text-[11px]">
                            <span className="font-mono-num text-slate-500">
                              {minToText(rep.deadlineMin)}
                            </span>
                            <span className="text-slate-600">
                              {personName ? `${personName} (${personCode})` : 'Unassigned'}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                status === 'Done'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : status === 'Unable'
                                  ? 'bg-red-50 text-red-700 border border-red-200'
                                  : status === 'In Progress'
                                  ? 'bg-sky-50 text-[#0F4C81] border border-sky-200'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {status}
                            </span>
                          </div>
                        </label>
                      );
                    }
                  )}
                  {filteredQueueSelectItems.length === 0 && (
                    <div className="px-3 py-4 text-center text-xs text-slate-500">
                      No matching reports in current shift.
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Main Report & Recipient Form */}
            <section className="rounded-md border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Report Metadata &amp; Outlook Parameters
                </h2>
                <span
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                    isUnableMode
                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                      : 'bg-sky-50 text-[#0F4C81] border border-sky-200'
                  }`}
                >
                  {isUnableMode ? 'Unable Notification Mode' : 'Normal Report Mode (PDF Required)'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Report Type <span className="text-red-600">*</span>
                  </label>
                  <input
                    list="outlook-report-type-options"
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value)}
                    placeholder="Select or type Report Type"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                  />
                  <datalist id="outlook-report-type-options">
                    {OUTLOOK_REPORT_TYPES.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email Language <span className="text-red-600">*</span>
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['English', 'English'],
                        ['Indonesia', 'Indonesia'],
                        ['Chinese', 'China (Bilingual)'],
                      ] as Array<[EmailLanguage, string]>
                    ).map(([lang, label]) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => {
                          setLanguage(lang);
                          setManualOverrideEmail(false);
                        }}
                        className={`inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md border px-2 py-2 text-[11px] font-medium transition-colors ${
                          language === lang
                            ? 'border-[#0F4C81] bg-[#0F4C81]/10 text-[#0F4C81] font-semibold'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Globe className="h-3 w-3 shrink-0" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Site Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    list="outlook-site-options"
                    value={siteName}
                    onChange={(e) => handleSiteChange(e.target.value)}
                    placeholder="Select or type Site Name"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                  />
                  <datalist id="outlook-site-options">
                    {siteOptions.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Sensor / Radar <span className="text-red-600">*</span>
                  </label>
                  <input
                    list="outlook-sensor-options"
                    value={sensorNum}
                    onChange={(e) => handleSensorChange(e.target.value)}
                    placeholder="Select or type Radar ID"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                  />
                  <datalist id="outlook-sensor-options">
                    {sensorOptions.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Report Date Picker
                  </label>
                  <input
                    type="date"
                    value={periodIso}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPeriodIso(val);
                      if (val) setPeriodText(formatIsoToPeriodText(val));
                    }}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-mono-num text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Period Text (in Subject &amp; Body) <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={periodText}
                    onChange={(e) => setPeriodText(e.target.value)}
                    placeholder="e.g. 04 December 2026"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    PIC Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    list="outlook-pic-options"
                    value={picName}
                    onChange={(e) => setPicName(e.target.value)}
                    placeholder="Enter PIC name"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                  />
                  <datalist id="outlook-pic-options">
                    {rosterPicNames.map((n) => (
                      <option key={n} value={n} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Unable to Generate Reason (Optional)
                  </label>
                  {(() => {
                    const isPreset = OUTLOOK_UNABLE_REASONS.includes(
                      unableReason as (typeof OUTLOOK_UNABLE_REASONS)[number]
                    );
                    const isOtherMode = Boolean(unableReason) && !isPreset;
                    return (
                      <div className="space-y-1.5">
                        <select
                          value={isOtherMode ? 'Other' : unableReason}
                          onChange={(e) => setUnableReason(e.target.value)}
                          className={`w-full rounded-md border px-3 py-2 text-xs focus:border-[#0F4C81] focus:outline-none ${
                            isUnableMode
                              ? 'border-amber-300 bg-amber-50/70 text-amber-900 font-semibold'
                              : 'border-slate-300 bg-white text-slate-800'
                          }`}
                        >
                          <option value="">-- Normal Report (Attach PDF) --</option>
                          {OUTLOOK_UNABLE_REASONS.map((r) => (
                            <option key={r} value={r}>
                              Unable: {r}
                            </option>
                          ))}
                          <option value="Other">Unable: Other (isi manual)...</option>
                        </select>
                        {isOtherMode && (
                          <input
                            type="text"
                            value={unableReason === 'Other' ? '' : unableReason}
                            onChange={(e) => setUnableReason(e.target.value || 'Other')}
                            placeholder="Isi alasan unable secara manual..."
                            aria-label="Custom unable reason"
                            className="w-full rounded-md border border-amber-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F4C81] focus:outline-none"
                          />
                        )}
                      </div>
                    );
                  })()}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    To (Recipients)
                  </label>
                  <input
                    type="text"
                    value={toAddress}
                    onChange={(e) => setToAddress(e.target.value)}
                    placeholder={siteName ? `Defaults to "${siteName}" if empty` : 'client@site.com'}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    CC (Recipients)
                  </label>
                  <input
                    type="text"
                    value={ccAddress}
                    onChange={(e) => setCcAddress(e.target.value)}
                    placeholder="team@company.com; site-geotech@client.com"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                  />
                </div>
              </div>

              {isUnableMode && (
                <div className="flex items-center justify-between rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <span>
                    Unable Mode active ({unableReason}): PDF attachment requirement is bypassed and template switches to Unable notification.
                  </span>
                  <label className="inline-flex items-center gap-1.5 whitespace-nowrap ml-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={clearReasonAfterSend}
                      onChange={(e) => setClearReasonAfterSend(e.target.checked)}
                      className="rounded border-amber-400"
                    />
                    <span className="text-[11px]">Clear reason after draft</span>
                  </label>
                </div>
              )}
            </section>

            {/* PDF Attachment & Filename Validation Panel */}
            <section className="rounded-md border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Attach PDF Report File(s) ({attachedPdfs.length})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Checks PDF filename contains at least one selected Radar name and date matching Period (separate files per radar supported).
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={strictPdfValidation}
                      onChange={(e) => setStrictPdfValidation(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Strict filename check</span>
                  </label>
                  {attachedPdfs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setAttachedPdfs([]);
                        setRejectedPdfs([]);
                      }}
                      className="text-xs font-medium text-red-700 hover:underline"
                    >
                      Clear All
                    </button>
                  )}
                </div>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setPdfDragOver(true);
                }}
                onDragLeave={() => setPdfDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setPdfDragOver(false);
                  if (e.dataTransfer.files) {
                    handleAddPdfFiles(e.dataTransfer.files);
                  }
                }}
                onClick={() => pdfInputRef.current?.click()}
                className={`cursor-pointer rounded-md border-2 border-dashed px-4 py-6 text-center transition-colors ${
                  pdfDragOver
                    ? 'border-[#0F4C81] bg-sky-50'
                    : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
                }`}
              >
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) handleAddPdfFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <Paperclip className="mx-auto h-5 w-5 text-slate-400" />
                <p className="mt-1.5 text-xs font-semibold text-slate-700">
                  Click or drop PDF report file(s) here
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  PDF filename must include at least one radar name (e.g.{' '}
                  <span className="font-mono-num">
                    {splitListItems(sensorNum)[0] || 'SSR1003XT'}
                  </span>
                  ) &amp; date (
                  <span className="font-mono-num">
                    {formatPeriodDdmmyyyy(periodText || periodIso) || 'DDMMYYYY'}
                  </span>
                  )
                </p>
              </div>

              {attachedPdfs.length > 0 && (
                <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
                  {attachedPdfs.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {item.validation.valid ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                          )}
                          <span className="truncate font-medium text-slate-900">
                            {item.file.name}
                          </span>
                          <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                            {formatBytes(item.file.size)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-3 pl-6 text-[11px]">
                          <span className={item.validation.isPdf ? 'text-emerald-700' : 'text-amber-700'}>
                            PDF: {item.validation.isPdf ? 'OK' : 'Invalid'}
                          </span>
                          <span className={item.validation.radarMatch ? 'text-emerald-700' : 'text-amber-700'}>
                            Radar:{' '}
                            {item.validation.radarMatch
                              ? item.validation.matchedRadars.length > 0
                                ? `OK (${item.validation.matchedRadars.join(', ')})`
                                : 'OK'
                              : `Mismatch (expected ${item.validation.expectedRadars.join(' / ') || '-'})`}
                          </span>
                          <span className={item.validation.dateMatch ? 'text-emerald-700' : 'text-amber-700'}>
                            Date:{' '}
                            {item.validation.dateMatch
                              ? `OK (${item.validation.fileDateISO})`
                              : item.validation.fileDateISO
                              ? `Mismatch (${item.validation.fileDateISO} != ${item.validation.periodDateISO || '-'})`
                              : `Missing (expected ${item.validation.periodDateISO || '-'})`}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setAttachedPdfs((prev) => prev.filter((p) => p.id !== item.id))
                        }
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                        aria-label={`Remove ${item.file.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {rejectedPdfs.length > 0 && (
                <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-900 space-y-2">
                  <div className="font-semibold">
                    File validation failed ({rejectedPdfs.length} rejected):
                  </div>
                  {rejectedPdfs.map((rej) => (
                    <div key={rej.name} className="border-t border-red-200/70 pt-1.5 text-[11px]">
                      <div className="font-semibold">{rej.name}</div>
                      <div className="mt-0.5 text-red-800">
                        Required: PDF ({String(rej.validation.isPdf)}), Radar from &ldquo;
                        {rej.validation.expectedRadars.join(', ') || sensorNum || '-'}&rdquo; (
                        {rej.validation.radarMatch ? 'OK' : 'not found'}), Date{' '}
                        {rej.validation.periodDateISO || '(unparsed)'} (
                        {rej.validation.fileDateISO
                          ? `found ${rej.validation.fileDateISO}`
                          : 'not found in filename'}
                        ).
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Email Preview + Outlook Launch Actions */}
          <div className="space-y-5 xl:col-span-5">
            <section className="rounded-md border border-slate-200 bg-white p-5 space-y-4 sticky top-[76px]">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Outlook Email Preview &amp; Send
                </h2>
                {manualOverrideEmail && (
                  <button
                    type="button"
                    onClick={() => setManualOverrideEmail(false)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0F4C81] hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset to Template
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => {
                    setManualOverrideEmail(true);
                    setSubject(e.target.value);
                  }}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email Body ({language})
                </label>
                <textarea
                  rows={8}
                  value={bodyText}
                  onChange={(e) => {
                    setManualOverrideEmail(true);
                    setBodyText(e.target.value);
                  }}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                />
              </div>

              {/* Action Buttons */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={creatingDraft}
                  onClick={handleDownloadEmlDraft}
                  className="flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#0F4C81] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0c3d68] disabled:opacity-50 transition-colors"
                >
                  <Send className="h-3.5 w-3.5" />
                  {creatingDraft
                    ? 'Building Outlook Draft...'
                    : isUnableMode
                    ? 'Open & Send Unable Draft in Outlook (.eml)'
                    : `Open & Send in Outlook (.eml + ${attachedPdfs.length} PDF)`}
                </button>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <a
                    href={mailtoHref}
                    className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <Mail className="h-3.5 w-3.5 text-[#0F4C81]" />
                    Outlook App
                  </a>

                  <a
                    href={outlookWebHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-[#0F4C81]" />
                    Outlook Web
                  </a>

                  <button
                    type="button"
                    onClick={handleCopyEmailContent}
                    className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <Copy className="h-3.5 w-3.5 text-slate-600" />
                    Copy Text
                  </button>
                </div>

                <p className="text-[11px] leading-relaxed text-slate-500">
                  Browser security blocks automatic silent attachment to <code className="font-mono-num">mailto:</code>. Use{' '}
                  <strong className="text-slate-700">Open &amp; Send in Outlook (.eml)</strong> to download a ready-to-send Outlook draft containing To, CC, Subject, formatted HTML body, and all attached PDFs.
                </p>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 2: WORD (.DOCX) COMPILER                                      */}
      {/* ===================================================================== */}
      {subTab === 'word' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <section className="rounded-md border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Compile Multiple Word Documents (.docx)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Select and order Word reports to merge paragraphs, tables, styles, and embedded figures into a single .docx file.
                  </p>
                </div>
                {wordQueue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setWordQueue([]);
                      setWordSummary(null);
                      setWordError(null);
                    }}
                    className="text-xs font-medium text-red-700 hover:underline"
                  >
                    Clear List
                  </button>
                )}
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setWordDragOver(true);
                }}
                onDragLeave={() => setWordDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setWordDragOver(false);
                  if (e.dataTransfer.files) {
                    handleAddWordFiles(e.dataTransfer.files);
                  }
                }}
                onClick={() => wordInputRef.current?.click()}
                className={`cursor-pointer rounded-md border-2 border-dashed px-4 py-8 text-center transition-colors ${
                  wordDragOver
                    ? 'border-[#0F4C81] bg-sky-50'
                    : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
                }`}
              >
                <input
                  ref={wordInputRef}
                  type="file"
                  accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) handleAddWordFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <Upload className="mx-auto h-6 w-6 text-slate-400" />
                <p className="mt-2 text-xs font-semibold text-slate-700">
                  Click or drop Word (.docx) files here in any order
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Runs 100% locally in your browser — works offline and on GitHub Pages.
                </p>
              </div>

              {wordQueue.length > 0 && (
                <TopScrollContainer className="overflow-hidden rounded-md border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <tr>
                        <th className="px-3 py-2 w-12">Order</th>
                        <th className="px-3 py-2">Document Filename</th>
                        <th className="px-3 py-2 w-24 text-right">Size</th>
                        <th className="px-3 py-2 w-32 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {wordQueue.map((item, idx) => (
                        <tr key={item.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2 font-mono-num text-slate-500">
                            #{idx + 1}
                          </td>
                          <td className="px-3 py-2 font-medium text-slate-900">
                            <div className="flex items-center gap-2">
                              <FilePlus2 className="h-3.5 w-3.5 text-[#0F4C81] shrink-0" />
                              <span className="truncate max-w-md">{item.file.name}</span>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right font-mono-num text-slate-500">
                            {formatBytes(item.file.size)}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveWordItem(idx, -1)}
                                className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                                title="Move up"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === wordQueue.length - 1}
                                onClick={() => moveWordItem(idx, 1)}
                                className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                                title="Move down"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setWordQueue((prev) => prev.filter((w) => w.id !== item.id))
                                }
                                className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-red-50 hover:text-red-700"
                                title="Remove"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TopScrollContainer>
              )}
            </section>
          </div>

          <div className="space-y-5 lg:col-span-4">
            <section className="rounded-md border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-3">
                Compilation Settings
              </h2>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Output Filename (.docx)
                </label>
                <input
                  type="text"
                  value={compiledFileName}
                  onChange={(e) => setCompiledFileName(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={insertPageBreak}
                  onChange={(e) => setInsertPageBreak(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  <strong className="block text-slate-900">
                    Insert page break between documents
                  </strong>
                  Starts each merged report file cleanly on a new page.
                </span>
              </label>

              <button
                type="button"
                disabled={compilingWord || wordQueue.length === 0}
                onClick={handleCompileWord}
                className="flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#0F4C81] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0c3d68] disabled:opacity-50 transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                {compilingWord
                  ? 'Compiling .docx...'
                  : `Compile & Download (${wordQueue.length} files)`}
              </button>

              {wordError && (
                <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                  {wordError}
                </div>
              )}

              {wordSummary && (
                <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 space-y-2">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    Word Compilation Complete
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono-num text-[11px]">
                    <div>Files merged: {wordSummary.fileCount}</div>
                    <div>Paragraphs: {wordSummary.paragraphCount}</div>
                    <div>Tables: {wordSummary.tableCount}</div>
                    <div>Media items: {wordSummary.mediaCount}</div>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 3: SITE EMAIL & LANGUAGE MAPPING                              */}
      {/* ===================================================================== */}
      {subTab === 'mapping' && (
        <div className="space-y-5">
          <section className="rounded-md border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Site Language &amp; Recipient Rules
                </h2>
                <p className="text-[11px] text-slate-500">
                  Equivalent to the workbook &ldquo;Sensor Data&rdquo; sheet: auto-sets Email Language (English / Indonesia / China Bilingual), To, and CC when choosing a Site or Sensor.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={mappingSearch}
                  onChange={(e) => setMappingSearch(e.target.value)}
                  placeholder="Filter site or email..."
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#0F4C81] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSyncMissingSites}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Sync Sites from Master
                </button>
              </div>
            </div>

            {/* Add Custom Rule Row */}
            <div className="grid grid-cols-1 gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 md:grid-cols-12">
              <input
                type="text"
                value={newSiteRule.site}
                onChange={(e) => setNewSiteRule({ ...newSiteRule, site: e.target.value })}
                placeholder="Site Name *"
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs md:col-span-3"
              />
              <input
                type="text"
                value={newSiteRule.sensor}
                onChange={(e) => setNewSiteRule({ ...newSiteRule, sensor: e.target.value })}
                placeholder="Sensor (blank = all)"
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs md:col-span-2"
              />
              <select
                value={newSiteRule.language}
                onChange={(e) =>
                  setNewSiteRule({
                    ...newSiteRule,
                    language: e.target.value as EmailLanguage,
                  })
                }
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs md:col-span-2"
              >
                <option value="English">English</option>
                <option value="Indonesia">Indonesia</option>
                <option value="Chinese">China (Bilingual)</option>
              </select>
              <input
                type="text"
                value={newSiteRule.to}
                onChange={(e) => setNewSiteRule({ ...newSiteRule, to: e.target.value })}
                placeholder="Default To"
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs md:col-span-2"
              />
              <input
                type="text"
                value={newSiteRule.cc}
                onChange={(e) => setNewSiteRule({ ...newSiteRule, cc: e.target.value })}
                placeholder="Default CC"
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs md:col-span-2"
              />
              <button
                type="button"
                onClick={handleAddCustomRule}
                className="inline-flex items-center justify-center gap-1 rounded bg-[#0F4C81] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3d68] md:col-span-1"
              >
                Add
              </button>
            </div>

            <TopScrollContainer className="overflow-hidden rounded-md border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Site</th>
                    <th className="px-3 py-2 w-36">Sensor</th>
                    <th className="px-3 py-2 w-32">Language</th>
                    <th className="px-3 py-2">To</th>
                    <th className="px-3 py-2">CC</th>
                    <th className="px-3 py-2 w-12 text-right">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMappings.map((rule) => {
                    const realIdx = emailConfigs.indexOf(rule);
                    const updateField = (patch: Partial<SiteEmailConfig>) => {
                      const next = emailConfigs.map((item, idx) =>
                        idx === realIdx ? { ...item, ...patch } : item
                      );
                      onUpdateEmailConfigs(next);
                    };
                    return (
                      <tr key={`${rule.site}-${rule.sensor}-${realIdx}`} className="hover:bg-slate-50/70">
                        <td className="px-3 py-1.5">
                          <input
                            type="text"
                            value={rule.site}
                            onChange={(e) => updateField({ site: e.target.value })}
                            className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-xs font-medium text-slate-900 focus:border-slate-300 focus:bg-white focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <input
                            type="text"
                            value={rule.sensor}
                            placeholder="All sensors"
                            onChange={(e) => updateField({ sensor: e.target.value })}
                            className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-xs text-slate-700 focus:border-slate-300 focus:bg-white focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <select
                            value={rule.language}
                            onChange={(e) =>
                              updateField({ language: e.target.value as EmailLanguage })
                            }
                            className={`w-full rounded border px-2 py-1 text-xs font-medium ${
                              rule.language === 'Indonesia'
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                : rule.language === 'Chinese'
                                ? 'border-amber-300 bg-amber-50 text-amber-900'
                                : 'border-slate-200 bg-white text-slate-800'
                            }`}
                          >
                            <option value="English">English</option>
                            <option value="Indonesia">Indonesia</option>
                            <option value="Chinese">China (Bilingual)</option>
                          </select>
                        </td>
                        <td className="px-3 py-1.5">
                          <input
                            type="text"
                            value={rule.to}
                            placeholder="e.g. site-geotech@client.com"
                            onChange={(e) => updateField({ to: e.target.value })}
                            className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 focus:border-[#0F4C81] focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <input
                            type="text"
                            value={rule.cc}
                            placeholder="e.g. reporting@company.com"
                            onChange={(e) => updateField({ cc: e.target.value })}
                            className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 focus:border-[#0F4C81] focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateEmailConfigs(
                                emailConfigs.filter((_, idx) => idx !== realIdx)
                              )
                            }
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                            title="Delete rule"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TopScrollContainer>
          </section>
        </div>
      )}
    </div>
  );
};
