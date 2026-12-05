import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarClock,
  ClipboardList,
  Database,
  Grid3X3,
  History,
  ListChecks,
  LogOut,
  Mail,
  Menu,
  Pause,
  Play,
  RefreshCw,
  Settings,
  TableProperties,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { useReportingStore } from './hooks/useReportingStore';
import { useSupabaseSync } from './hooks/useSupabaseSync';
import { TabView } from './types/reporting';
import { DailyInputView } from './views/DailyInputView';
import { DashboardView } from './views/DashboardView';
import { FinalListView } from './views/FinalListView';
import { HistoryView } from './views/HistoryView';
import { LoginView } from './views/LoginView';
import { MasterView } from './views/MasterView';
import { MatrixView } from './views/MatrixView';
import { OutlookCompilerView } from './views/OutlookCompilerView';
import { PersonnelView } from './views/PersonnelView';
import { PoolTraceView } from './views/PoolTraceView';
import { ReportQueueView } from './views/ReportQueueView';
import { SettingsView } from './views/SettingsView';
import { TutorialView } from './views/TutorialView';

interface NavGroup {
  label: string;
  items: Array<{ id: TabView; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Daily Operations',
    items: [
      { id: 'daily-input', label: 'Daily Input & Roster', icon: CalendarClock },
      { id: 'final-list', label: 'Final Reporting List', icon: ClipboardList },
      { id: 'report-queue', label: 'Report Progress', icon: ListChecks },
      { id: 'outlook-mail', label: 'Compile and Sent', icon: Mail },
      { id: 'dashboard', label: 'Operational Dashboard', icon: BarChart3 },
      { id: 'pool-trace', label: 'Pool & Assignment Trace', icon: TableProperties },
    ],
  },
  {
    label: 'Master & Analytics',
    items: [
      { id: 'master', label: 'Master Reports', icon: Database },
      { id: 'personnel', label: 'Personnel & Positions', icon: Users },
      { id: 'history', label: 'History Log', icon: History },
      { id: 'matrix', label: 'Load Matrix', icon: Grid3X3 },
    ],
  },
  {
    label: 'Configuration',
    items: [
      { id: 'settings', label: 'Settings & Backup', icon: Settings },
      { id: 'tutorial', label: 'Tutorial & Guide', icon: BookOpen },
    ],
  },
];

type PendingConfirm =
  | null
  | { type: 'generate-override' }
  | { type: 'reset-auto' }
  | { type: 'clear-today' }
  | { type: 'factory-reset' };

export default function App() {
  const [activeTab, setActiveTab] = useState<TabView>('final-list');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<PendingConfirm>(null);

  const {
    state,
    matrixSummary,
    manualOverridesExist,
    currentQueue,
    emailConfigs,
    toast,
    notify,
    dismissToast,
    setManualDate,
    setShiftSelection,
    updateRoster,
    updateMaster,
    updatePersonnel,
    updateHistory,
    updateMatrixSettings,
    updateSettings,
    updateEmailConfigs,
    updateQueueEntry,
    selectQueueShift,
    resetCurrentQueue,
    syncQueueToHistory,
    runGeneration,
    recalculate,
    iterateAgain,
    clearToday,
    refreshRoster,
    exportExcel,
    resetAllSampleData,
    exportBackupJson,
    importBackupJson,
    replaceWorkspaceFromCloud,
  } = useReportingStore();

  const {
    isAuthenticated,
    displayUsername,
    authChecking,
    syncStatus,
    lastSyncedAt,
    lastSyncedBy,
    isBackupPaused,
    toggleBackupPaused,
    signIn,
    pullFromCloud,
    pushToCloud,
    signOut,
  } = useSupabaseSync({
    state,
    replaceWorkspaceFromCloud,
    onNotify: notify,
  });

  const requestGenerate = () => {
    if (manualOverridesExist) {
      setConfirmState({ type: 'generate-override' });
    } else {
      runGeneration();
    }
  };

  const requestResetAuto = () => {
    setConfirmState({ type: 'reset-auto' });
  };

  const requestClearToday = () => {
    setConfirmState({ type: 'clear-today' });
  };

  const handleConfirm = () => {
    if (!confirmState) return;
    if (confirmState.type === 'generate-override' || confirmState.type === 'reset-auto') {
      runGeneration();
    } else if (confirmState.type === 'clear-today') {
      clearToday();
    } else if (confirmState.type === 'factory-reset') {
      resetAllSampleData();
    }
    setConfirmState(null);
  };

  const selectTab = (id: TabView) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-4 text-xs font-medium text-slate-600">
          Memeriksa sesi login...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginView onLogin={signIn} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones with gap-8 */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3 lg:px-6">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            aria-label="Toggle workspace navigation"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <a
            href="#daily-input"
            onClick={(e) => {
              e.preventDefault();
              selectTab('daily-input');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            iAssign
          </a>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {(
            [
              ['daily-input', 'Daily Input'],
              ['final-list', 'Final List'],
              ['report-queue', 'Report Progress'],
              ['outlook-mail', 'Compile and Sent'],
              ['dashboard', 'Dashboard'],
            ] as Array<[TabView, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => selectTab(id)}
              className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors ${
                activeTab === id
                  ? 'border-[#0F4C81] text-slate-900 font-semibold'
                  : 'border-transparent hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => pushToCloud(false)}
            className={`hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              isBackupPaused
                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : syncStatus === 'error' || syncStatus === 'table-missing'
                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : syncStatus === 'synced'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
            title={
              isBackupPaused
                ? 'Backup otomatis ke database dijeda. Klik untuk simpan manual sekarang.'
                : 'Auto-save aktif: Setiap perubahan otomatis tersimpan ke database. Klik untuk simpan manual sekarang.'
            }
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                syncStatus === 'syncing' ? 'animate-spin text-[#0F4C81]' : 'text-current'
              }`}
            />
            <span>
              {syncStatus === 'syncing'
                ? 'Menyimpan...'
                : isBackupPaused
                ? 'Backup Dijeda'
                : syncStatus === 'error'
                ? 'Simpan Ulang'
                : 'Tersimpan otomatis'}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleBackupPaused}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              isBackupPaused
                ? 'border-[#0F4C81] bg-[#0F4C81]/10 text-[#0F4C81] hover:bg-[#0F4C81]/15'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            title={
              isBackupPaused
                ? 'Lanjutkan backup otomatis ke database'
                : 'Jeda backup otomatis ke database sementara'
            }
          >
            {isBackupPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span className="hidden md:inline">
              {isBackupPaused ? 'Lanjutkan Backup' : 'Jeda Backup'}
            </span>
          </button>

          <span className="hidden lg:inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700">
            <UserIcon className="h-3.5 w-3.5 text-[#0F4C81]" />
            <span className="max-w-28 truncate">{displayUsername}</span>
          </span>

          <button
            type="button"
            onClick={requestGenerate}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#0F4C81] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0c3d68] transition-colors"
          >
            <Play className="h-3.5 w-3.5" />
            Generate List
          </button>

          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            title="Keluar dari akun"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </header>

      <div className="flex">
        {/* Desktop Sidebar */}
        <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white lg:block">
          <div className="sticky top-[57px] h-[calc(100vh-57px)] overflow-y-auto px-3 py-5 space-y-6">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                <h2 className="px-3 text-xs font-semibold text-slate-400">
                  {group.label}
                </h2>
                <ul className="mt-2 space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => selectTab(item.id)}
                          className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs transition-colors whitespace-nowrap ${
                            isActive
                              ? 'bg-slate-100 font-semibold text-[#0F4C81]'
                              : 'font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#0F4C81]' : 'text-slate-400'}`} />
                          <span className="truncate">{item.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/35"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-50 w-64 bg-white px-3 py-5 shadow-xl overflow-y-auto">
              <div className="mb-4 flex items-center justify-between px-3">
                <span className="font-display text-base font-bold text-slate-900">Workspace</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-5">
                {NAV_GROUPS.map((group) => (
                  <div key={group.label}>
                    <h2 className="px-3 text-xs font-semibold text-slate-400">
                      {group.label}
                    </h2>
                    <ul className="mt-1.5 space-y-0.5">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const isActive = activeTab === item.id;
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => selectTab(item.id)}
                              className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs whitespace-nowrap ${
                                isActive
                                  ? 'bg-slate-100 font-semibold text-[#0F4C81]'
                                  : 'font-medium text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <Icon className="h-4 w-4 shrink-0" />
                              <span>{item.label}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </aside>
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">
          <div className="mx-auto max-w-[1400px]">
            {toast && (
              <div
                role="status"
                className={`mb-5 flex items-center justify-between gap-4 rounded-md border px-4 py-2.5 text-xs font-medium ${
                  toast.tone === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : toast.tone === 'warning'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-white text-slate-800'
                }`}
              >
                <span>{toast.message}</span>
                <button
                  type="button"
                  onClick={dismissToast}
                  className="rounded p-1 text-slate-500 hover:bg-black/5"
                  aria-label="Dismiss notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {activeTab === 'daily-input' && (
              <DailyInputView
                manualDate={state.manualDate}
                shiftSelection={state.shiftSelection}
                roster={state.roster}
                personnel={state.personnel}
                settings={state.settings}
                matrixSummary={matrixSummary}
                lastRun={state.lastRun}
                onChangeDate={setManualDate}
                onChangeShift={setShiftSelection}
                onUpdateRoster={updateRoster}
                onGenerate={requestGenerate}
                onRecalculate={() => recalculate()}
                onIterateAgain={iterateAgain}
                onResetAuto={requestResetAuto}
                onClearToday={requestClearToday}
                onRefreshRoster={refreshRoster}
                onExportExcel={exportExcel}
              />
            )}

            {activeTab === 'final-list' && (
              <FinalListView
                run={state.lastRun}
                onOverridePic={(reportId, code) => recalculate(reportId, code)}
                onRecalculate={() => recalculate()}
                onIterateAgain={iterateAgain}
                onResetAuto={requestResetAuto}
                onExportExcel={exportExcel}
                onGenerate={requestGenerate}
              />
            )}

            {activeTab === 'report-queue' && (
              <ReportQueueView
                run={state.lastRun}
                queue={currentQueue}
                dayStartTime={state.settings.DAY_START_TIME}
                onUpdateEntry={updateQueueEntry}
                onSelectQueueShift={selectQueueShift}
                onResetQueue={resetCurrentQueue}
                onSyncToHistory={syncQueueToHistory}
                onGenerate={requestGenerate}
                onNotify={notify}
              />
            )}

            {activeTab === 'outlook-mail' && (
              <OutlookCompilerView
                master={state.master}
                roster={state.roster}
                run={state.lastRun}
                queue={currentQueue}
                emailConfigs={emailConfigs}
                onUpdateEmailConfigs={updateEmailConfigs}
                onUpdateQueueEntry={updateQueueEntry}
                onNotify={notify}
              />
            )}

            {activeTab === 'dashboard' && (
              <DashboardView
                run={state.lastRun}
                queue={currentQueue}
                dayStartTime={state.settings.DAY_START_TIME}
                onGenerate={requestGenerate}
                onRecalculate={() => recalculate()}
                onIterateAgain={iterateAgain}
                onOpenQueue={() => selectTab('report-queue')}
              />
            )}

            {activeTab === 'pool-trace' && (
              <PoolTraceView run={state.lastRun} onGenerate={requestGenerate} />
            )}

            {activeTab === 'master' && (
              <MasterView
                reports={state.master}
                personnel={state.personnel}
                roster={state.roster}
                onUpdate={updateMaster}
                onNotify={notify}
              />
            )}

            {activeTab === 'personnel' && (
              <PersonnelView
                personnel={state.personnel}
                settings={state.settings}
                matrixSummary={matrixSummary}
                onUpdate={updatePersonnel}
                onRefreshRoster={refreshRoster}
              />
            )}

            {activeTab === 'history' && (
              <HistoryView
                history={state.history}
                matrixSettings={state.matrixSettings}
                onUpdate={updateHistory}
                onNotify={notify}
              />
            )}

            {activeTab === 'matrix' && (
              <MatrixView
                matrixSettings={state.matrixSettings}
                matrixSummary={matrixSummary}
                settings={state.settings}
                onUpdateMatrixSettings={updateMatrixSettings}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                settings={state.settings}
                matrixSettings={state.matrixSettings}
                onUpdate={updateSettings}
                onUpdateMatrixSettings={updateMatrixSettings}
                onExportBackup={exportBackupJson}
                onImportBackup={importBackupJson}
                onRequestResetWorkspace={() => setConfirmState({ type: 'factory-reset' })}
                cloudUser={displayUsername}
                syncStatus={syncStatus}
                lastSyncedAt={lastSyncedAt}
                lastSyncedBy={lastSyncedBy}
                isBackupPaused={isBackupPaused}
                onToggleBackupPaused={toggleBackupPaused}
                onPullCloud={() => void pullFromCloud(false)}
                onPushCloud={() => void pushToCloud(false)}
              />
            )}

            {activeTab === 'tutorial' && <TutorialView />}
          </div>
        </main>
      </div>

      <ConfirmDialog
        open={confirmState !== null}
        title={
          confirmState?.type === 'generate-override'
            ? 'Manual Overrides Exist'
            : confirmState?.type === 'reset-auto'
            ? 'Reset Auto Assignment'
            : confirmState?.type === 'clear-today'
            ? 'Clear Today Outputs'
            : 'Factory Reset All Data'
        }
        description={
          confirmState?.type === 'generate-override'
            ? 'Manual overrides exist in the current reporting list. Generating a new list will discard them. Continue?'
            : confirmState?.type === 'reset-auto'
            ? 'This removes ALL manual overrides and builds a fresh automatic assignment from Daily Input.'
            : confirmState?.type === 'clear-today'
            ? 'Clear current pool, assignment, final list, and dashboard (including manual overrides)?'
            : 'Restore all Master Reports, Personnel, Roster, History, Matrix, and Settings back to initial sample data?'
        }
        confirmLabel={confirmState?.type === 'factory-reset' ? 'Reset Everything' : 'Continue'}
        destructive={confirmState?.type === 'factory-reset' || confirmState?.type === 'clear-today'}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
