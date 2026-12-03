import importedMasterJson from './importedMaster.json';
import {
  ConnectionQuality,
  HistoryEntry,
  HistoryReportType,
  MasterReport,
  MatrixSettings,
  PersonnelPosition,
  RosterEntry,
  SystemSettings,
} from '../types/reporting';

export const DEFAULT_SETTINGS: SystemSettings = {
  SHIFT_MAX_LOAD: 10.5,
  OD_MAX_LOAD: 7.5,
  HYBRID_MAX_LOAD: 3.5,
  MIDDAY_MAX_LOAD: 3.5,
  DAY_START_TIME: '06:00',
  NIGHT_START_TIME: '18:00',
  BIWEEKLY_REFERENCE_DATE: '2026-10-19',
  ROLE_PENALTY: 100,
  MINUTES_PER_LOAD: 60,
  DEADLINE_WINDOW_MIN: 90,
  W_TOTAL: 6,
  W_DEADLINE: 3,
  W_COUNT: 3,
  CONT_PENALTY: 5,
  CAP_PENALTY: 100000,
  DEADLINE_PENALTY: 50000,
  REBALANCE_MAX_PASSES: 20,
  WARN_UTIL_PCT: 90,
  CONC_WARN_LOAD: 3,
  EARLY_CUTOFF_1: '10:00',
  EARLY_CUTOFF_2: '12:00',
  MIN_GAP_MIN: 30,
  GAP_PENALTY: 150,
  END_PENALTY: 100000,
  REOPT_PASSES: 60,
  LOAD_MODE: 'History',
  W_HARD: 2,
  HARD_PREF_TYPE: '',
  HARD_PREF_WEIGHT: 1,
};

export const SETTING_DESCRIPTIONS: Record<keyof SystemSettings, string> = {
  SHIFT_MAX_LOAD: 'Default max load of a SHIFT position (× load scale when LOAD_MODE = History)',
  OD_MAX_LOAD: 'Default max load of an OD position (× load scale when LOAD_MODE = History)',
  HYBRID_MAX_LOAD: 'Default max load of a HYBRID position (× load scale when LOAD_MODE = History)',
  MIDDAY_MAX_LOAD: 'Default max load of a MIDDAY position (× load scale when LOAD_MODE = History)',
  DAY_START_TIME: 'Dayshift starts (day = DAY_START_TIME until NIGHT_START_TIME)',
  NIGHT_START_TIME: 'Nightshift starts (night = NIGHT_START_TIME until next DAY_START_TIME)',
  BIWEEKLY_REFERENCE_DATE: 'First day (use a Monday) of a WEEK A. Weeks alternate A/B from here.',
  ROLE_PENALTY: 'Penalty when a report is NOT given to its Preferred_Role',
  MINUTES_PER_LOAD: 'Minutes of work in 1.0 load; used to project finish time vs deadline (0 = disable deadline check)',
  DEADLINE_WINDOW_MIN: 'Window (minutes) used to measure deadline concentration',
  W_TOTAL: 'Weight: total workload balance',
  W_DEADLINE: 'Weight: deadline concentration balance',
  W_COUNT: 'Weight: number-of-reports balance between PICs',
  CONT_PENALTY: 'Penalty per different site a position must cover (continuity)',
  CAP_PENALTY: 'Penalty per 1.0 load above a position maximum',
  DEADLINE_PENALTY: 'Penalty per report projected to finish after its deadline',
  REBALANCE_MAX_PASSES: 'Maximum rebalance passes during Generate',
  WARN_UTIL_PCT: 'Yellow warning when a position reaches this % of capacity',
  CONC_WARN_LOAD: 'Warn when one position has more than this load due inside DEADLINE_WINDOW_MIN',
  EARLY_CUTOFF_1: 'Dashboard column "Load due by" (1)',
  EARLY_CUTOFF_2: 'Dashboard column "Load due by" (2)',
  MIN_GAP_MIN: 'Minimum minutes between the deadlines of two reports of the same PIC (0 = off)',
  GAP_PENALTY: 'Penalty per pair of back-to-back reports of one PIC (closer than MIN_GAP_MIN)',
  END_PENALTY: 'Penalty per hour a position finishes after its Max_End_Time',
  REOPT_PASSES: 'Rebalance passes used by Iterate Again',
  LOAD_MODE: 'History = report load from Load Matrix (capacity follows load scale); Manual = Load column of Master',
  W_HARD: 'Weight: spread hard reports (high matrix score) over different PICs (0 = off)',
  HARD_PREF_TYPE: 'Role type (SHIFT / OD / HYBRID / MIDDAY) preferred by hard reports without Preferred_Role; blank = off',
  HARD_PREF_WEIGHT: 'Multiplier of ROLE_PENALTY for that hard-report preference',
};

export const DEFAULT_MATRIX_SETTINGS: MatrixSettings = {
  windowDays: 7,
  windowEnd: '',
  weekWeight: 0.7,
  minRecords: 3,
  loadFloor: 0.1,
  hardPercentile: 0.75,
  weights: {
    time: 30,
    status: 15,
    trend: 20,
    conn: 15,
    type: 10,
    diff: 10,
  },
  maps: {
    status: { Done: 1, Unable: 0.3 },
    trend: { 1: 0, 2: 0.33, 3: 0.67, 4: 1 },
    conn: { Poor: 1, Fair: 0.5, Good: 0 },
    type: { Daily: 0.5, Weekly: 0.8, Biweekly: 1 },
    diff: { 1: 0.33, 2: 0.67, 3: 1 },
  },
};

export const SEED_MASTER_REPORTS: MasterReport[] = importedMasterJson as MasterReport[];

export const SEED_PERSONNEL: PersonnelPosition[] = [
  { code: 'SR1', positionName: 'Shift Reporting 1', group: 'Shift Reporting', type: 'SHIFT', maxLoadOverride: null, active: true, startTime: '', maxEndTime: '', loadBias: 0 },
  { code: 'SR2', positionName: 'Shift Reporting 2', group: 'Shift Reporting', type: 'SHIFT', maxLoadOverride: null, active: true, startTime: '', maxEndTime: '', loadBias: 0 },
  { code: 'SR3', positionName: 'Shift Reporting 3', group: 'Shift Reporting', type: 'SHIFT', maxLoadOverride: null, active: true, startTime: '', maxEndTime: '', loadBias: 0 },
  { code: 'OD1', positionName: 'OD ENG 1', group: 'Office Day', type: 'OD', maxLoadOverride: null, active: true, startTime: '07:00', maxEndTime: '15:00', loadBias: 0 },
  { code: 'OD2', positionName: 'OD ENG 2', group: 'Office Day', type: 'OD', maxLoadOverride: null, active: true, startTime: '07:00', maxEndTime: '15:00', loadBias: 0 },
  { code: 'OD3', positionName: 'OD ENG 3', group: 'Office Day', type: 'OD', maxLoadOverride: null, active: true, startTime: '07:00', maxEndTime: '15:00', loadBias: 0 },
  { code: 'OD4', positionName: 'OD ENG 4', group: 'Office Day', type: 'OD', maxLoadOverride: null, active: true, startTime: '07:00', maxEndTime: '15:00', loadBias: 0 },
  { code: 'OD5', positionName: 'OD ENG 5', group: 'Office Day', type: 'OD', maxLoadOverride: null, active: true, startTime: '07:00', maxEndTime: '15:00', loadBias: 0 },
  { code: 'OD6', positionName: 'OD ENG 6', group: 'Office Day', type: 'OD', maxLoadOverride: null, active: true, startTime: '07:00', maxEndTime: '15:00', loadBias: 0 },
  { code: 'OD7', positionName: 'OD ENG 7', group: 'Office Day', type: 'OD', maxLoadOverride: null, active: true, startTime: '07:00', maxEndTime: '15:00', loadBias: 0 },
  { code: 'OD8', positionName: 'OD ENG 8', group: 'Office Day', type: 'OD', maxLoadOverride: null, active: true, startTime: '07:00', maxEndTime: '15:00', loadBias: 0 },
  { code: 'OD9', positionName: 'OD ENG 9', group: 'Office Day', type: 'OD', maxLoadOverride: null, active: false, startTime: '07:00', maxEndTime: '15:00', loadBias: 0 },
  { code: 'ODMid', positionName: 'OD ENG (Mid Day)', group: 'Office Day', type: 'MIDDAY', maxLoadOverride: null, active: true, startTime: '11:00', maxEndTime: '15:00', loadBias: 0 },
  { code: 'ST31', positionName: 'Station 31 (Hybrid)', group: 'Station Support', type: 'HYBRID', maxLoadOverride: null, active: true, startTime: '09:00', maxEndTime: '13:00', loadBias: 0 },
  { code: 'MON1', positionName: 'PIC Monitoring', group: 'Monitoring', type: 'SPECIAL', maxLoadOverride: null, active: true, startTime: '', maxEndTime: '', loadBias: 0 },
  { code: 'SL1', positionName: 'Shift Leader', group: 'Shift Leader', type: 'SPECIAL', maxLoadOverride: null, active: true, startTime: '', maxEndTime: '', loadBias: 0 },
];

const DAY_ROSTER_DEFAULTS: Record<string, string> = {
  SR1: 'Andi',
  SR2: 'Budi',
  SR3: 'Candra',
  OD1: 'Deni',
  OD2: 'Eko',
  OD3: 'Fajar',
  OD4: 'Gani',
  OD5: 'Hadi',
  OD9: 'Oki',
  ODMid: 'Indra',
  ST31: 'Joko',
  MON1: 'Kiki',
  SL1: 'Lina',
};

const NIGHT_ROSTER_DEFAULTS: Record<string, string> = {
  SR1: 'Maya',
  SR2: 'Nanda',
  SR3: 'Omar',
  MON1: 'Putri',
  SL1: 'Qori',
};

export const SEED_ROSTER: RosterEntry[] = SEED_PERSONNEL.map((p) => ({
  code: p.code,
  dayName: DAY_ROSTER_DEFAULTS[p.code] || '',
  nightName: NIGHT_ROSTER_DEFAULTS[p.code] || '',
}));

type CompactHistoryRow = [
  string,
  string,
  number,
  string,
  string,
  string,
  string,
  string,
  number | null,
  string,
  HistoryReportType,
  number,
  1 | 2 | 3 | 4,
  ConnectionQuality,
  1 | 2 | 3,
  string,
];

export function buildSeedHistory(): HistoryEntry[] {
  const preloaded = (
    globalThis as unknown as { __SHIFTFLOW_HISTORY__?: CompactHistoryRow[] }
  ).__SHIFTFLOW_HISTORY__;
  const rows = Array.isArray(preloaded) ? preloaded : [];
  return rows.map((r) => ({
    uid: r[0],
    date: r[1],
    shift: r[2] === 1 ? 'Night' : 'Day',
    position: r[3],
    site: r[4],
    sensor: r[5],
    start: r[6],
    finished: r[7],
    timeOverrideMin: r[8],
    emailSent: r[9],
    reportType: r[10],
    status: r[11] === 1 ? 'Unable' : 'Done',
    eventTrend: r[12],
    connection: r[13],
    difficulty: r[14],
    remark: r[15],
  }));
}

export interface TutorialSection {
  title: string;
  items: Array<{ topic: string; item: string; fn: string; detail: string }>;
}

export const TUTORIAL_SECTIONS: TutorialSection[] = [
  {
    title: '1. Alur Kerja Harian',
    items: [
      { topic: 'Langkah 1', item: 'Buka Daily Input & Roster', fn: 'Kosongkan Date dan biarkan Shift = Auto.', detail: 'Shift dideteksi dari jam komputer (06:00-18:00 siang, 18:00-06:00 malam). Isi Date / Shift manual hanya untuk merencanakan shift lain.' },
      { topic: 'Langkah 2', item: 'Isi Roster', fn: 'Ketik NAMA orang pada kolom Day / Night untuk tiap posisi (SR1, OD1, ...).', detail: 'Kosong = posisi tidak bertugas di shift itu. Satu kode posisi boleh punya nama di Day dan di Night (orang berbeda).' },
      { topic: 'Langkah 3', item: 'Tekan Generate Reporting List', fn: 'Sistem menyaring report shift ini, membagi, merapikan (rebalance), lalu membuat warning.', detail: 'Hasil tampil di Final List, Dashboard, Report Pool, dan Assignment Trace.' },
      { topic: 'Langkah 4', item: 'Periksa Hasil', fn: 'Dashboard: hijau = OK, kuning = perhatian, merah = kritis (terlambat / over capacity).', detail: 'Baca daftar Warnings di Dashboard untuk mengetahui penyebabnya.' },
      { topic: 'Langkah 5', item: 'Kurang puas?', fn: 'Tekan Iterate Again, atau ganti PIC pada dropdown PIC di Final List.', detail: 'Baris yang diganti menjadi MANUAL (oranye) dan tidak ditimpa oleh Recalculate / Iterate Again.' },
      { topic: 'Langkah 6', item: 'Tekan Export to Excel', fn: 'Membuat file Excel (.xlsx) baru: tabel ringkasan per posisi + daftar report urut waktu, memakai NAMA PIC.', detail: 'Kolom Remark dan Additional Note ikut tercetak di file unduhan.' },
    ],
  },
  {
    title: '2. Tombol — Kapan Dipakai',
    items: [
      { topic: 'Generate Reporting List', item: 'Pembagian baru dari nol', fn: 'Memakai master report, personnel, roster dan setting terbaru.', detail: 'Pakai setelah mengubah salah satunya, atau saat pergantian shift. Override manual akan terhapus (dengan konfirmasi).' },
      { topic: 'Recalculate', item: 'Hitung ulang tanpa membagi ulang', fn: 'Menghitung ulang workload, jam selesai, warning, dashboard dari pembagian yang ada.', detail: 'Pakai setelah mengganti PIC manual. Override tetap terjaga.' },
      { topic: 'Iterate Again', item: 'Cari hasil yang lebih baik', fn: 'Mencoba 4 urutan pembagian + rebalance lebih panjang (REOPT_PASSES), menyimpan hasil dengan cost terendah.', detail: 'Report MANUAL dan FIXED tidak diubah. Bila tidak ada yang lebih baik, hasil lama dipertahankan.' },
      { topic: 'Reset Auto Assignment', item: 'Bersihkan override', fn: 'Menghapus semua override manual lalu membagi ulang otomatis dari nilai di Daily Input.', detail: 'Pakai untuk mulai bersih.' },
      { topic: 'Clear Today', item: 'Kosongkan hasil', fn: 'Mengosongkan pool, assignment, final list dan dashboard.', detail: 'Roster, master, personnel dan setting tidak berubah.' },
      { topic: 'Refresh Roster', item: 'Tambah posisi baru ke roster', fn: 'Menambah baris roster untuk Code baru di Personnel.', detail: 'Pakai setelah menambah role / posisi, lalu ketik nama di roster.' },
    ],
  },
  {
    title: '3. Refresh / Hitung Ulang — Apa Yang Harus Ditekan',
    items: [
      { topic: 'Ubah Master Report', item: 'Tekan Generate', fn: 'Report baru / dihapus / diubah load, deadline, hari.', detail: 'Hasil lama tidak berubah otomatis sebelum Generate ditekan.' },
      { topic: 'Ubah Personnel', item: 'Tekan Generate', fn: 'Type, Max_Load, Start_Time, Max_End_Time, Load_Bias, Active.', detail: 'Posisi baru: tekan Refresh Roster terlebih dahulu.' },
      { topic: 'Ubah Roster (nama)', item: 'Tekan Generate', fn: 'Siapa bertugas di Day / Night.', detail: 'Hanya posisi yang ada namanya ikut dibagi.' },
      { topic: 'Ubah Settings', item: 'Tekan Generate / Iterate Again', fn: 'Semua parameter bobot dan batas.', detail: 'Recalculate hanya membaca ulang batas dan warning; pembagian tidak berubah.' },
      { topic: 'Ganti PIC manual', item: 'Otomatis / Recalculate', fn: 'Di website ini perubahan dropdown PIC langsung menjalankan Recalculate.', detail: 'Status baris otomatis berubah menjadi MANUAL.' },
      { topic: 'Pergantian shift 06:00 / 18:00', item: 'Tekan Generate (Shift = Auto)', fn: 'Membuat daftar untuk shift yang sedang berjalan.', detail: 'Antara 00:00 dan 06:00 dianggap shift malam yang dimulai kemarin.' },
    ],
  },
  {
    title: '4. Master Report — Penjelasan Kolom',
    items: [
      { topic: 'Report_ID', item: 'Kode unik report', fn: 'Dipakai sebagai kunci.', detail: 'Tidak boleh kembar: baris duplikat diabaikan dengan warning.' },
      { topic: 'Frequency & Schedule_Detail', item: 'Daily / Weekly / Biweekly', fn: 'Every Day | Monday | Monday, Thursday | Monday - Friday | Week A | Week B Friday.', detail: 'Rentang hari (Monday - Friday atau Friday - Monday) membatasi hari aktif. Biweekly dihitung dari BIWEEKLY_REFERENCE_DATE.' },
      { topic: 'Deadline', item: 'Jam kirim paling lambat (HH:MM)', fn: 'Menentukan shift pengerja.', detail: 'Setelah 06:00 sampai 18:00 = Dayshift; setelah 18:00 sampai 06:00 = Nightshift. Tepat 06:00 masuk shift malam.' },
      { topic: 'Load', item: 'Bobot kerja report', fn: 'Contoh 0.5 / 1.0 / 1.5.', detail: 'Load 0 = tidak menambah beban sama sekali.' },
      { topic: 'Preferred_Role & Role_Priority', item: 'Role yang diutamakan + pengali penalti', fn: 'OD, Shift, Hybrid, Midday, atau Code posisi (misal SR1).', detail: 'Role_Priority kosong = 1; 3 = tiga kali lebih kuat; 0 = abaikan preferensi.' },
      { topic: 'Assign_To', item: 'PIC tetap (load 0)', fn: 'Isi Code posisi, misal MON1 atau SL1.', detail: 'Selalu dikerjakan posisi itu dan dihitung Load 0. Bila posisinya libur: UNASSIGNED + warning kritis.' },
    ],
  },
  {
    title: '5. Personnel — Penjelasan Kolom',
    items: [
      { topic: 'Type', item: 'SHIFT / OD / HYBRID / MIDDAY / SPECIAL', fn: 'Menentukan kapasitas default dan target Preferred_Role.', detail: 'SPECIAL tidak pernah menerima report otomatis, hanya report Assign_To.' },
      { topic: 'Max_Load', item: 'Kapasitas maksimum', fn: 'Otomatis = Base × Load_Scale (dari Settings & Load Matrix).', detail: 'Isi angka override untuk menimpa satu posisi.' },
      { topic: 'Start_Time & Max_End_Time', item: 'Jam mulai & selesai maksimal', fn: 'Kosong = awal shift / tanpa batas akhir.', detail: 'Hard rule: deadline report & estimasi selesai tidak boleh melewati Max_End_Time.' },
      { topic: 'Load_Bias', item: 'Beban prioritas per posisi', fn: 'Poin tambahan per 1.0 load pada posisi ini.', detail: '0 = netral. Positif = hindari, Negatif = utamakan.' },
    ],
  },
  {
    title: '6. Membaca Hasil & Mengatasi Masalah',
    items: [
      { topic: 'LATE +n min', item: 'Perkiraan selesai melewati deadline n menit', fn: 'Terlalu banyak report awal pada satu PIC.', detail: 'Tambah posisi di roster, majukan Start_Time, turunkan MINUTES_PER_LOAD, atau tekan Iterate Again.' },
      { topic: 'OVER CAPACITY', item: 'Load melebihi Max_Load', fn: 'Total load melebihi kapasitas posisi bertugas.', detail: 'Tambah posisi bertugas atau naikkan Max_Load.' },
      { topic: 'NON-PREF ROLE', item: 'Report tidak ke role pilihan', fn: 'Terjadi bila role pilihan penuh, deadline tidak muat, atau tidak bertugas.', detail: 'Naikkan Role_Priority / ROLE_PENALTY atau tambah posisi role tersebut.' },
      { topic: 'Back-to-back reports', item: 'Dua report satu PIC < MIN_GAP_MIN', fn: 'Aturan lunak untuk jeda antar report.', detail: 'Naikkan GAP_PENALTY atau tambah posisi.' },
      { topic: 'Deadline concentration', item: 'Terlalu banyak load jatuh tempo berdekatan', fn: 'Melebihi CONC_WARN_LOAD dalam jendela DEADLINE_WINDOW_MIN.', detail: 'Naikkan W_DEADLINE atau tambah personel shift.' },
    ],
  },
  {
    title: '7. History & Load Matrix',
    items: [
      { topic: 'Alur Otomatis', item: 'History -> Load Matrix -> Generate', fn: 'Kunci pencocokan: Site + Sensor + Report_Type == Site + Radar + Frequency.', detail: 'Report dengan jumlah history >= Minimum records memakai Hist_Load; lainnya memakai Manual × Load_Scale.' },
      { topic: 'TARP Event Trend (1-4)', item: 'TARP 1..4', fn: '1 = No sig (0.00), 2 = Linear (0.33), 3 = Progressive (0.67), 4 = Failure pattern (1.00).', detail: 'Skor dapat diubah langsung di tabel mapping pada halaman Load Matrix.' },
      { topic: 'Hard Report', item: 'Load_Pct >= Hard percentile (0.75)', fn: 'W_HARD menyebar report sulit ke PIC berbeda.', detail: 'HARD_PREF_TYPE + HARD_PREF_WEIGHT mengarahkan report sulit tanpa Preferred_Role.' },
    ],
  },
];
