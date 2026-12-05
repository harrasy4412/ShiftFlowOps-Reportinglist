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
  MINUTES_PER_LOAD: 30,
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
  DS_EARLY_CUTOFF_1: '10:00',
  DS_EARLY_CUTOFF_2: '12:00',
  NS_EARLY_CUTOFF_1: '22:00',
  NS_EARLY_CUTOFF_2: '00:00',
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
  MINUTES_PER_LOAD: 'Minutes of work in 1.0 load (default 30); used to project finish time vs deadline (0 = disable deadline check)',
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
  DS_EARLY_CUTOFF_1: 'Dayshift Dashboard column "Due by" (cutoff 1)',
  DS_EARLY_CUTOFF_2: 'Dayshift Dashboard column "Due by" (cutoff 2)',
  NS_EARLY_CUTOFF_1: 'Nightshift Dashboard column "Due by" (cutoff 1)',
  NS_EARLY_CUTOFF_2: 'Nightshift Dashboard column "Due by" (cutoff 2)',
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
    radar: 35,
    time: 40,
    remark: 25,
  },
  maps: {
    radar: {
      FX: 1.0,
      Omni: 1.0,
      SARX: 1.0,
      XT: 0.4,
    },
    remark: {
      DQP: 1.0,
      'No DQP Check': 0.25,
    },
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
      { topic: 'Assign_To', item: 'Kunci PIC (tetap hitung Load)', fn: 'Pilih AUTO atau nama PIC (misal SR1, OD1, MON1).', detail: 'Report terkunci (FIXED) tidak dipindahkan oleh auto-assignment/rebalance dan tetap menghitung Applied_Load penuh ke workload, utilization, capacity, dan deadline PIC tersebut.' },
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
      { topic: 'LOCKED ASSIGNMENT CONFLICT', item: 'Konflik pada report terkunci (Assign_To)', fn: 'PIC terkunci tidak bertugas/off, melewati deadline, atau over capacity.', detail: 'Report tetap terkunci dengan Applied_Load penuh (tidak dipindah otomatis). Ubah Assign_To ke AUTO / PIC lain atau sesuaikan kapasitas.' },
      { topic: 'NON-PREF ROLE', item: 'Report tidak ke role pilihan', fn: 'Terjadi bila role pilihan penuh, deadline tidak muat, atau tidak bertugas.', detail: 'Naikkan Role_Priority / ROLE_PENALTY atau tambah posisi role tersebut.' },
      { topic: 'Back-to-back reports', item: 'Dua report satu PIC < MIN_GAP_MIN', fn: 'Aturan lunak untuk jeda antar report.', detail: 'Naikkan GAP_PENALTY atau tambah posisi.' },
      { topic: 'Deadline concentration', item: 'Terlalu banyak load jatuh tempo berdekatan', fn: 'Melebihi CONC_WARN_LOAD dalam jendela DEADLINE_WINDOW_MIN.', detail: 'Naikkan W_DEADLINE atau tambah personel shift.' },
    ],
  },
  {
    title: '7. History & Load Matrix (3 Faktor Utama)',
    items: [
      { topic: 'Alur Otomatis', item: 'History -> Load Matrix -> Generate', fn: 'Kunci pencocokan: Site + Sensor + Report_Type == Site + Radar + Frequency.', detail: 'Report dengan jumlah history >= Minimum records memakai Hist_Load; lainnya memakai Manual × Load_Scale.' },
      { topic: '3 Faktor Pembobotan', item: 'Radar Type, Time of Creation, Remark Type', fn: 'Menggabungkan nilai faktor Radar Type, Percentile Rank durasi pengerjaan, dan Remark Type.', detail: 'FX/Omni/SARX > XT pada Radar Type; durasi terbaru & keseluruhan pada Time of Creation; DQP > No DQP Check pada Remark Type.' },
      { topic: 'Hard Report', item: 'Load_Pct >= Hard percentile (0.75)', fn: 'W_HARD menyebar report sulit ke PIC berbeda.', detail: 'HARD_PREF_TYPE + HARD_PREF_WEIGHT mengarahkan report sulit tanpa Preferred_Role.' },
    ],
  },
];

export interface FormulaItem {
  id: string;
  name: string;
  equation: string;
  variables: string;
  notes: string;
}

export interface FormulaSection {
  title: string;
  subtitle: string;
  items: FormulaItem[];
}

export const FORMULA_SECTIONS: FormulaSection[] = [
  {
    title: 'A. Rumus Pembobotan Load Report Matrix (3 Faktor Utama)',
    subtitle:
      'Semua perhitungan Load Matrix dihitung dari kombinasi data 09_HISTORY + Master Report + bobot & mapping pada Settings.',
    items: [
      {
        id: 'F-KEY',
        name: '1. Kunci Pencocokan History & Durasi Efektif',
        equation:
          'Key(r) = lower(trim(Site)) || lower(trim(Sensor/Radar)) || lower(trim(Report_Type))\nTime_min(h) = TimeOverride_min ?? ((Finished - Start >= 0) ? (Finished - Start) : (Finished - Start + 1440))',
        variables: 'TimeOverride_min = kolom Time_of_Creation_Min dari 09_HISTORY',
        notes: 'Bila Finished lebih kecil dari Start (lewat tengah malam), durasi otomatis ditambah 1440 menit.',
      },
      {
        id: 'F-TIMEBLEND',
        name: '2. Rata-rata Durasi Terbaru, Keseluruhan & Blending (Time_Blend)',
        equation:
          'WindowStart = WindowEnd - (WindowDays - 1)\nTime_all = (1 / N_all) * Sum_{h in Key}(Time_min(h))\nTime_wk  = (1 / N_wk)  * Sum_{h in Key and WindowStart <= Date(h) <= WindowEnd}(Time_min(h))\nTime_Blend = (N_wk > 0) ? (W_wk * Time_wk + (1 - W_wk) * Time_all) : Time_all\nTime_Vs_Base = (Time_wk / Time_all) - 1',
        variables: 'W_wk = weekWeight (default 0.70), WindowDays = 7, WindowEnd = max(Date history) jika kosong',
        notes: 'Menjaga keseimbangan antara tren pengerjaan mingguan terbaru dan baseline keseluruhan history.',
      },
      {
        id: 'F-FACTORS',
        name: '3. Skor 3 Faktor Utama (Radar Score, Time Score, Remark Score)',
        equation:
          'RadarScore(r)  = Map_Radar[ classifyRadar(Radar_r) ]        // SARX, Omni, FX, XT\nTimeScore(r)   = PercentileRank_INC( Sorted(Time_Blend), Time_Blend(r) )\nRemarkScore(r) = Map_Remark[ classifyRemark(Note_r, Remark_r, Name_r) ]  // DQP vs No DQP Check',
        variables:
          'Default Map_Radar: FX=1.00, Omni=1.00, SARX=1.00, XT=0.40 | Default Map_Remark: DQP=1.00, No DQP Check=0.25',
        notes:
          'Radar 2D (FX/Omni/SARX) berbobot lebih tinggi dibanding 3D (XT). Report dengan kata kunci No DQP / Without DQP / Tanpa DQP diklasifikasikan sebagai No DQP Check.',
      },
      {
        id: 'F-PRANK',
        name: '4. Fungsi PercentileRank Inklusif (PercentileRank_INC)',
        equation:
          'Jika n <= 1: P = 0.5\nJika x <= X_0: P = 0 ; Jika x >= X_{n-1}: P = 1\nJika x == X_i: P = i / (n - 1)\nJika X_i < x < X_{i+1}: P = ( i + (x - X_i) / (X_{i+1} - X_i) ) / (n - 1)',
        variables: 'X = array nilai valid terurut menaik (n elemen)',
        notes: 'Digunakan untuk menormalisasi TimeScore dan menghitung Load_Pct dari RawScore agar adil lintas report.',
      },
      {
        id: 'F-RAW-HIST',
        name: '5. Raw Score, Load Percentile & Hist Load',
        equation:
          'RawScore(r) = ( W_R * RadarScore(r) + W_T * TimeScore(r) + W_M * RemarkScore(r) ) / ( W_R + W_T + W_M )\nLoad_Pct(r) = PercentileRank_INC( Sorted(RawScore), RawScore(r) )\nHist_Load(r) = round2( M_LoadMin + (1 - M_LoadMin) * Load_Pct(r) )',
        variables:
          'W_R = weights.radar (default 35), W_T = weights.time (40), W_M = weights.remark (25), M_LoadMin = loadFloor (0.10)',
        notes: 'Skala Hist_Load selalu berada pada rentang [M_LoadMin, 1.00] bila history tersedia.',
      },
      {
        id: 'F-APPLIED',
        name: '6. Load Scale, Applied Load & Hard Flag',
        equation:
          'Eligible(r) = (N_all(r) >= Min_Records) and (Hist_Load(r) != null)\nLoad_Scale_Raw = Sum_{r active, Eligible, Manual > 0}(Hist_Load(r)) / Sum_{r active, Eligible, Manual > 0}(Manual_Load(r))\nLoad_Scale_Applied = (LOAD_MODE == "Manual") ? 1 : Load_Scale_Raw\n\nApplied_Load(r) =\n  - Manual_Load(r)                       jika LOAD_MODE == "Manual"\n  - Hist_Load(r)                         jika LOAD_MODE == "History" & Eligible(r)\n  - Manual_Load(r) * Load_Scale_Applied  jika LOAD_MODE == "History" & !Eligible(r)\n\nHard_Flag(r) = Eligible(r) and (Load_Pct(r) >= Hard_Percentile)',
        variables: 'Min_Records = 3, Hard_Percentile = 0.75, LOAD_MODE = History | Manual',
        notes:
          'Load Scale menyelaraskan kapasitas PIC agar tetap proporsional terhadap perubahan skala beban dari history.',
      },
    ],
  },
  {
    title: 'B. Pengurutan PIC, Penyusunan Pool & Kendala Waktu',
    subtitle: 'Aturan penyaringan report per shift, skala kapasitas PIC, dan proyeksi keterlambatan waktu pengerjaan.',
    items: [
      {
        id: 'F-PIC-CAP-SORT',
        name: '1. Kapasitas Efektif & Pengurutan PIC (sortPersonnel)',
        equation:
          'Max_Load(p) = Max_Load_Override(p) ?? ( Role_Base_Max(Type_p) * Load_Scale_Applied )\nroleRank(Type): SHIFT=1 < OD=2 < MIDDAY=3 < HYBRID=4 < SPECIAL=5\nUrutan PIC: (roleRank(p) asc) -> (Code(p) asc)',
        variables: 'Base default: SHIFT=10.5, OD=7.5, HYBRID=3.5, MIDDAY=3.5, SPECIAL=0',
        notes: 'Hanya posisi dengan nama terisi pada kolom Day/Night roster yang masuk daftar working personnel.',
      },
      {
        id: 'F-POOL-SORT',
        name: '2. Shift Selection, Relatif Waktu & Pengurutan Report Pool (sortReports)',
        equation:
          'inShift(Day)   <=> DAY_START_TIME < Deadline <= NIGHT_START_TIME\ninShift(Night) <=> Deadline > NIGHT_START_TIME atau Deadline <= DAY_START_TIME\nDeadline_rel   = (isNight and Deadline <= DAY_START_TIME) ? (Deadline + 1440) : Deadline\nUrutan Report: (Deadline_rel asc) -> (Applied_Load desc) -> (Report_ID asc)',
        variables: 'DAY_START_TIME = 06:00 (360m), NIGHT_START_TIME = 18:00 (1080m)',
        notes: 'Report dengan deadline sama diurutkan dari beban terbesar dahulu agar alokasi awal optimal.',
      },
      {
        id: 'F-TIME-ELIG',
        name: '3. Proyeksi Jam Selesai & Batas Waktu (isTimeEligible)',
        equation:
          'Effective_Min_Per_Load = MINUTES_PER_LOAD / Load_Scale_Applied\nCumFinish_j(p) = Start_Min(p) + Sum_{m <= j, assign[m] == p}( Applied_Load_m * Effective_Min_Per_Load )\n\nTimeEligible(p, j) <=> (Deadline_j <= Max_End_Time(p)) and (CumFinish_j(p) <= Deadline_j) and (CumFinish_j(p) <= Max_End_Time(p))',
        variables: 'MINUTES_PER_LOAD default = 30 menit per 1.0 load (0 = nonaktifkan batas deadline)',
        notes:
          'Jika seluruh PIC non-SPECIAL gagal memenuhi TimeEligible (Pass 1), sistem menjalankan Pass 2 fallback berdasarkan delta PersonCost terkecil sehingga tidak pernah ada report AUTO yang unassigned.',
      },
    ],
  },
  {
    title: 'C. Rumus Scoring, Penalti Lengkap & Algoritma Optimasi PIC',
    subtitle: 'Fungsi objektif multi-kriteria yang diminimalkan pada tahap Generate, Rebalance, dan Iterate Again.',
    items: [
      {
        id: 'F-MARGINAL',
        name: '1. Marginal Assignment Score (pickBestPerson)',
        equation:
          'DeltaScore(p, i) = PersonCost(p with report i) - PersonCost(p without report i)\nPilih PIC p* (Role != SPECIAL) = argmin_p DeltaScore(p, i)\nTie-break (|DeltaScore_a - DeltaScore_b| <= 1e-6): pilih argmin_p CurrentLoad(p)',
        variables: 'CurrentLoad(p) = total Applied_Load yang sudah dipegang PIC p saat itu',
        notes: 'Report berstatus FIXED (Assign_To != AUTO) dikunci ke PIC pilihan dan dilewati oleh pickBestPerson.',
      },
      {
        id: 'F-PERSON-COST',
        name: '2. Breakdown Lengkap PersonCost(p)',
        equation:
          'PersonCost(p) = C_Cap + C_Late + C_Tot + C_Dl + C_Role + C_Cont + C_Count + C_Gap + C_End + C_Bias + C_Hard\n\n' +
          '  C_Cap   = (CAP_PENALTY / Load_Scale_Applied) * max(0, LoadSum - Max_Load)\n' +
          '  C_Late  = DEADLINE_PENALTY * LateCount + Sum_{Cum_j > Deadline_j}(Cum_j - Deadline_j)\n' +
          '  C_Tot   = W_TOTAL * 100 * (LoadSum / Max_Load - 0.8)^2\n' +
          '  C_Dl    = (W_DEADLINE * 100 * Sum_{j=0..k-1}( (Sum_{m>=j, Dl_m - Dl_j <= DEADLINE_WINDOW_MIN} Load_m)^2 )) / Max_Load^2\n' +
          '  C_Count = W_COUNT * 100 * ( k / max(1, N_reports * Max_Load / TotalCapNonSpecial) - 1 )^2\n' +
          '  C_Role  = Sum_{!prefOk(j, p)} ( ROLE_PENALTY * PrefWeight_j )\n' +
          '  C_Cont  = CONT_PENALTY * CountDistinct(Site_j)\n' +
          '  C_Gap   = GAP_PENALTY * Sum_{j=1..k-1} [ (Dl_j - Dl_{j-1}) < MIN_GAP_MIN ? 1 : 0 ]\n' +
          '  C_End   = END_PENALTY * max(0, CumLast - Max_End_Time) / 60\n' +
          '  C_Bias  = Load_Bias(p) * LoadSum\n' +
          '  C_Hard  = W_HARD * 100 * (HardLoadSum / Max_Load)^2',
        variables:
          'LoadSum = total Applied_Load pada PIC p; k = jumlah report >0 load pada PIC p; HardLoadSum = total load report Hard_Flag=true pada PIC p',
        notes:
          'Semua parameter bobot dan penalti dapat dikonfigurasi langsung pada tab Settings & Backup.',
      },
      {
        id: 'F-REBALANCE',
        name: '3. Rebalance (1-Move & 2-Swap) & Iterate Again',
        equation:
          '1-Move (AUTO only): pindah report i dari p0 -> q bila (Cost(p0\', q\') - Cost(p0, q)) < -1e-6\n' +
          '2-Swap (AUTO only): tukar report i (p0) <-> report j (q) bila Cost_after < Cost_before - 1e-6\n' +
          'Iterate Again (4 Strategi): uji 4 urutan (Deadline asc, Load desc, Deadline desc, Interleaved Even/Odd) + REOPT_PASSES rebalance\n' +
          'TotalObjective = Sum_{p} PersonCost(p) + 1,000,000 * Count(AUTO & unassigned)',
        variables: 'REBALANCE_MAX_PASSES = 20 (Generate), REOPT_PASSES = 60 (Iterate Again)',
        notes: 'Report FIXED dan MANUAL tidak pernah diubah oleh Rebalance maupun Iterate Again.',
      },
      {
        id: 'F-LOCKED',
        name: '4. Aturan Assign_To (Locked Assignment)',
        equation:
          'FixedTo(r) != "" => Type(r) = FIXED, assign[r] = index(FixedTo)\n' +
          'LoadSum(p) += Applied_Load(r)  // tetap penuh tanpa mengubah nilai Load\n' +
          'Conflict jika: p tidak bertugas di roster | LoadSum(p) > Max_Load(p) | Deadline_r > Max_End(p) | LateMin(r) > 0',
        variables: 'Warning: LOCKED ASSIGNMENT CONFLICT (severity CRITICAL)',
        notes: 'Sistem menampilkan warning konflik tanpa memindahkan report terkunci atau menolkan load.',
      },
    ],
  },
  {
    title: 'D. Early Cutoff (4x per 24 Jam) & Metrik Utilisasi Dashboard',
    subtitle: 'Perhitungan beban awal shift untuk Dayshift (DS) dan Nightshift (NS) serta status kapasitas.',
    items: [
      {
        id: 'F-CUTOFF',
        name: '1. Early Cutoff 2x Dayshift + 2x Nightshift (4x / 24 Jam)',
        equation:
          'Cutoff_1 = isNight ? shiftRel(NS_EARLY_CUTOFF_1) : shiftRel(DS_EARLY_CUTOFF_1)\n' +
          'Cutoff_2 = isNight ? shiftRel(NS_EARLY_CUTOFF_2) : shiftRel(DS_EARLY_CUTOFF_2)\n' +
          'EarlyLoad_k(p) = Sum_{assign[i] == p and Deadline_rel(i) <= Cutoff_k}( Applied_Load_i )',
        variables: 'Default DS: 10:00 & 12:00 | Default NS: 22:00 & 00:00',
        notes: 'Cutoff otomatis berganti mengikuti shift aktif (Dayshift memakai DS, Nightshift memakai NS).',
      },
      {
        id: 'F-UTIL',
        name: '2. Utilisasi, Konsentrasi Deadline & Status PIC',
        equation:
          'Utilization(p) = AssignedLoad(p) / Max_Load(p)\n' +
          'Concentration(p, t) = Sum_{t <= Deadline_i <= t + DEADLINE_WINDOW_MIN}( Applied_Load_i )\n' +
          'Status PIC:\n' +
          '  CRITICAL jika AssignedLoad(p) > Max_Load(p) atau ada report LATE\n' +
          '  WARNING  jika Utilization(p)*100 >= WARN_UTIL_PCT atau max Concentration > CONC_WARN_LOAD * Load_Scale\n' +
          '  OK       selain kondisi di atas',
        variables: 'WARN_UTIL_PCT = 90%, CONC_WARN_LOAD = 3.0, DEADLINE_WINDOW_MIN = 90m',
        notes: 'Status keseluruhan shift (Overall Status) mengikuti tingkat keparahan tertinggi (CRITICAL > WARNING > OK).',
      },
    ],
  },
];
