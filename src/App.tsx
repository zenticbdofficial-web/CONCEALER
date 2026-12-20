import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  Menu,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  applyProjectPatch,
  blankStoredRow,
  createStoredProject,
  exportBackupJson,
  loadLocalStore,
  parseBackupJson,
  saveLocalStore,
  toOrderProject,
  toOrderRows,
  type LocalStoreState,
} from './lib/localStore';
import { computeSheetMetrics } from './lib/format';
import {
  downloadOverviewPdf,
  downloadProjectCsv,
  downloadProjectPdf,
} from './lib/exportTools';
import {
  isRowInputValid,
  LIMITS,
  sanitizeOrderFields,
} from './lib/validation';
import type {
  OrderProject,
  OrderProjectDraft,
  OrderRow,
  OrderRowEditableKey,
  ProjectOverviewItem,
} from './types/order';
import { Sidebar } from './components/Sidebar';
import { OrderGrid } from './components/OrderGrid';
import { SummaryStrip } from './components/SummaryStrip';
import { ProjectsOverview } from './components/ProjectsOverview';
import { DriveBackupModal } from './components/DriveBackupModal';

export default function App() {
  const [store, setStore] = useState<LocalStoreState>(() => loadLocalStore());
  const [viewMode, setViewMode] = useState<'sheet' | 'overview'>('sheet');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [driveModalOpen, setDriveModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [exportingPdfId, setExportingPdfId] = useState<string | null>(null);
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [inlineNewName, setInlineNewName] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const deleteArmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Persist every change automatically to browser localStorage.
  useEffect(() => {
    saveLocalStore(store);
  }, [store]);

  useEffect(() => {
    return () => {
      if (deleteArmTimerRef.current) clearTimeout(deleteArmTimerRef.current);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const flashNotice = useCallback((message: string, autoClearMs = 2600) => {
    setNotice(message);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    if (autoClearMs > 0) {
      noticeTimerRef.current = setTimeout(() => setNotice(null), autoClearMs);
    }
  }, []);

  const sidebarProjects = useMemo<OrderProject[]>(
    () => store.projects.map(toOrderProject),
    [store.projects]
  );

  const activeStoredProject = useMemo(
    () => store.projects.find((p) => p.id === store.cur) ?? store.projects[0] ?? null,
    [store.projects, store.cur]
  );

  const activeProject = useMemo<OrderProject | null>(
    () => (activeStoredProject ? toOrderProject(activeStoredProject) : null),
    [activeStoredProject]
  );

  const activeRows = useMemo<OrderRow[]>(
    () => (activeStoredProject ? toOrderRows(activeStoredProject) : []),
    [activeStoredProject]
  );

  const { byId: metricsById, summary } = useMemo(
    () => computeSheetMetrics(activeRows),
    [activeRows]
  );

  const overviewItems = useMemo<ProjectOverviewItem[]>(
    () =>
      store.projects.map((p) => {
        const orderProject = toOrderProject(p);
        const orderRows = toOrderRows(p);
        const { summary: pSummary } = computeSheetMetrics(orderRows);
        return {
          project: orderProject,
          summary: pSummary,
          rowCount: orderRows.length,
          rows: orderRows,
        };
      }),
    [store.projects]
  );

  const handleSelectProject = useCallback((projectId: string) => {
    setStore((prev) => ({ ...prev, cur: projectId }));
    setViewMode('sheet');
    setSearchQuery('');
    setDeleteArmed(false);
  }, []);

  const handleSelectOverview = useCallback(() => {
    setViewMode('overview');
    setDeleteArmed(false);
  }, []);

  const handleCreateProject = useCallback(
    (rawName: string) => {
      const name = rawName.trim().slice(0, LIMITS.projectNameMax);
      if (!name) return;
      const created = createStoredProject(name, 10);
      setStore((prev) => ({
        projects: [...prev.projects, created],
        cur: created.id,
      }));
      setViewMode('sheet');
      setSearchQuery('');
      setInlineNewName('');
      setDeleteArmed(false);
      flashNotice('Project created');
    },
    [flashNotice]
  );

  const handleMetaChange = useCallback(
    (field: keyof OrderProjectDraft, value: string) => {
      setStore((prev) => {
        const targetId = prev.cur ?? prev.projects[0]?.id;
        if (!targetId) return prev;
        return {
          ...prev,
          projects: prev.projects.map((p) =>
            p.id === targetId ? applyProjectPatch(p, { [field]: value }) : p
          ),
        };
      });
    },
    []
  );

  const handleCellChange = useCallback(
    (rowId: string, key: OrderRowEditableKey, value: string) => {
      if (!isRowInputValid(key, value)) return;
      setStore((prev) => {
        const targetId = prev.cur ?? prev.projects[0]?.id;
        if (!targetId) return prev;
        return {
          ...prev,
          projects: prev.projects.map((p) => {
            if (p.id !== targetId) return p;
            return {
              ...p,
              rows: p.rows.map((r) => (r.id === rowId ? { ...r, [key]: value } : r)),
            };
          }),
        };
      });
    },
    []
  );

  const handleCellBlur = useCallback((rowId: string) => {
    setStore((prev) => {
      const targetId = prev.cur ?? prev.projects[0]?.id;
      if (!targetId) return prev;
      return {
        ...prev,
        projects: prev.projects.map((p) => {
          if (p.id !== targetId) return p;
          return {
            ...p,
            rows: p.rows.map((r) => {
              if (r.id !== rowId) return r;
              const clean = sanitizeOrderFields(r);
              return { ...r, ...clean };
            }),
          };
        }),
      };
    });
    flashNotice('Saved');
  }, [flashNotice]);

  const handleAddRows = useCallback(
    (count: number) => {
      setStore((prev) => {
        const targetId = prev.cur ?? prev.projects[0]?.id;
        if (!targetId) return prev;
        return {
          ...prev,
          projects: prev.projects.map((p) => {
            if (p.id !== targetId) return p;
            const startSr = Math.max(
              p.nextSr || 1,
              p.rows.reduce((max, r) => Math.max(max, r.sr), 0) + 1
            );
            const added = Array.from({ length: count }, (_, idx) =>
              blankStoredRow(startSr + idx)
            );
            return {
              ...p,
              nextSr: startSr + count,
              rows: [...p.rows, ...added],
            };
          }),
        };
      });
      flashNotice(`Added ${count} ${count === 1 ? 'row' : 'rows'}`);
    },
    [flashNotice]
  );

  const handleDeleteRow = useCallback(
    (rowId: string) => {
      setStore((prev) => {
        const targetId = prev.cur ?? prev.projects[0]?.id;
        if (!targetId) return prev;
        return {
          ...prev,
          projects: prev.projects.map((p) =>
            p.id === targetId
              ? { ...p, rows: p.rows.filter((r) => r.id !== rowId) }
              : p
          ),
        };
      });
      flashNotice('Row deleted');
    },
    [flashNotice]
  );

  const handleDeleteProjectClick = useCallback(() => {
    if (!activeStoredProject) return;
    if (!deleteArmed) {
      setDeleteArmed(true);
      if (deleteArmTimerRef.current) clearTimeout(deleteArmTimerRef.current);
      deleteArmTimerRef.current = setTimeout(() => setDeleteArmed(false), 3500);
      return;
    }

    if (deleteArmTimerRef.current) clearTimeout(deleteArmTimerRef.current);
    setDeleteArmed(false);
    setStore((prev) => {
      const remaining = prev.projects.filter((p) => p.id !== activeStoredProject.id);
      return {
        projects: remaining,
        cur: remaining[0]?.id ?? null,
      };
    });
    flashNotice('Project deleted');
  }, [activeStoredProject, deleteArmed, flashNotice]);

  const handleExportProjectPdf = useCallback(
    async (project: OrderProject, projectRows: OrderRow[]) => {
      setExportingPdfId(project.id);
      setErrorBanner(null);
      try {
        await downloadProjectPdf(project, projectRows);
        flashNotice('PDF exported');
      } catch (err) {
        console.error('PDF export failed:', err);
        setErrorBanner('PDF হয়নি, আবার চেষ্টা করুন (Could not export PDF).');
      } finally {
        setExportingPdfId(null);
      }
    },
    [flashNotice]
  );

  const handleExportOverviewPdf = useCallback(async () => {
    if (overviewItems.length === 0) return;
    setExportingPdfId('overview');
    setErrorBanner(null);
    try {
      await downloadOverviewPdf(overviewItems);
      flashNotice('Summary PDF exported');
    } catch (err) {
      console.error('Overview PDF export failed:', err);
      setErrorBanner('PDF হয়নি, আবার চেষ্টা করুন (Could not export PDF).');
    } finally {
      setExportingPdfId(null);
    }
  }, [overviewItems, flashNotice]);

  const handleHeaderExportPdf = useCallback(async () => {
    if (viewMode === 'overview') {
      await handleExportOverviewPdf();
      return;
    }
    if (!activeProject) return;
    await handleExportProjectPdf(activeProject, activeRows);
  }, [viewMode, activeProject, activeRows, handleExportOverviewPdf, handleExportProjectPdf]);

  const handleDownloadCsv = useCallback(() => {
    if (!activeProject) return;
    downloadProjectCsv(activeProject, activeRows);
    flashNotice('CSV exported');
  }, [activeProject, activeRows, flashNotice]);

  const handleExportBackup = useCallback(() => {
    exportBackupJson(store);
    flashNotice('Backup downloaded');
  }, [store, flashNotice]);

  const handleImportBackup = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const parsed = parseBackupJson(text);
        if (!parsed) {
          setErrorBanner('Invalid backup file. Please choose a Shaj Kotha JSON backup.');
          return;
        }
        setStore(parsed);
        setViewMode('sheet');
        setErrorBanner(null);
        flashNotice(`Restored ${parsed.projects.length} project(s)`);
      };
      reader.onerror = () => {
        setErrorBanner('Could not read the selected backup file.');
      };
      reader.readAsText(file);
    },
    [flashNotice]
  );

  const handleRestoreFromDrive = useCallback(
    (restored: LocalStoreState, label: string) => {
      setStore(restored);
      setViewMode('sheet');
      setErrorBanner(null);
      flashNotice(`Restored from ${label}`);
    },
    [flashNotice]
  );

  return (
    <div className="min-h-screen bg-[#12101a] text-[#ece8f5] flex flex-col">
      {/* Top 3-zone header bar */}
      <header className="h-14 sticky top-0 z-30 bg-[#12101a]/95 backdrop-blur border-b border-[#332b47] px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-6">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open projects menu"
            className="lg:hidden p-2 -ml-1 rounded-md text-[#958bab] hover:text-[#ece8f5] hover:bg-[#1a1624] transition-colors shrink-0 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="inline-flex items-center gap-2 text-sm sm:text-base font-bold tracking-tight whitespace-nowrap shrink-0">
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-[#ece8f5] flex items-center justify-center p-0.5 shrink-0">
              <img
                src="/assets/aistudio/9338602_2af4ccc8.png"
                alt="Shaj Kotha"
                className="w-full h-full object-contain"
              />
            </span>
            <span>
              Shaj Kotha <span className="text-[#a78bfa] font-semibold">সাজকথা</span>
            </span>
          </span>
        </div>

        <nav
          className="hidden md:flex items-center gap-6 text-sm font-medium shrink-0"
          aria-label="Primary"
        >
          <button
            type="button"
            onClick={() => setViewMode('sheet')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'sheet'
                ? 'border-[#a78bfa] text-[#ece8f5]'
                : 'border-transparent text-[#958bab] hover:text-[#ece8f5]'
            }`}
          >
            Order Sheet
          </button>
          <button
            type="button"
            onClick={handleSelectOverview}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'overview'
                ? 'border-[#a78bfa] text-[#ece8f5]'
                : 'border-transparent text-[#958bab] hover:text-[#ece8f5]'
            }`}
          >
            All Projects
          </button>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={handleHeaderExportPdf}
            disabled={
              exportingPdfId !== null ||
              (viewMode === 'sheet' ? !activeProject : overviewItems.length === 0)
            }
            className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 rounded-md bg-[#a78bfa] text-[#12101a] text-xs font-semibold hover:bg-[#c4b5fd] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5 shrink-0" />
            {exportingPdfId !== null ? (
              'Exporting…'
            ) : (
              <>
                <span className="hidden sm:inline">Export </span>PDF
              </>
            )}
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        <Sidebar
          projects={sidebarProjects}
          activeProjectId={activeProject?.id ?? null}
          viewMode={viewMode}
          mobileOpen={mobileMenuOpen}
          onSelectProject={handleSelectProject}
          onSelectOverview={handleSelectOverview}
          onCreateProject={handleCreateProject}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onOpenDriveBackup={() => setDriveModalOpen(true)}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 space-y-5">
          {errorBanner && (
            <div className="border border-[#f87171]/40 bg-[#1a1624] rounded-md px-4 py-3 text-sm text-[#f87171] flex items-center justify-between gap-4">
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="text-xs text-[#ece8f5] underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {viewMode === 'overview' ? (
            <ProjectsOverview
              items={overviewItems}
              loading={false}
              exportingPdfId={exportingPdfId}
              onOpenProject={handleSelectProject}
              onExportProjectPdf={(item) => handleExportProjectPdf(item.project, item.rows)}
              onExportOverviewPdf={handleExportOverviewPdf}
              onCreateFirstProject={() => setViewMode('sheet')}
            />
          ) : !activeProject ? (
            <div className="border border-[#332b47] rounded-lg bg-[#1a1624] p-8 sm:p-12 max-w-xl mx-auto text-center space-y-5 mt-6">
              <div className="w-12 h-12 rounded-lg bg-[#2a2240] text-[#a78bfa] flex items-center justify-center mx-auto">
                <FileSpreadsheet className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-bold text-[#ece8f5]">কোনো project নেই</h1>
                <p className="text-sm text-[#958bab] leading-relaxed">
                  Create your first Shaj Kotha order sheet to track COD orders, invoice numbers,
                  profits, delivery charges, and PDF summaries.
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCreateProject(inlineNewName);
                }}
                className="flex flex-col sm:flex-row gap-2.5 max-w-md mx-auto"
              >
                <input
                  type="text"
                  maxLength={LIMITS.projectNameMax}
                  value={inlineNewName}
                  onChange={(e) => setInlineNewName(e.target.value)}
                  placeholder="Project নাম (যেমন: Winter Boost 1)"
                  className="flex-1 px-3.5 py-2.5 rounded-md bg-[#12101a] border border-[#332b47] text-sm text-[#ece8f5] placeholder-[#6f6685] focus:outline-none focus:border-[#a78bfa]"
                />
                <button
                  type="submit"
                  disabled={!inlineNewName.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md bg-[#a78bfa] text-[#12101a] text-sm font-semibold hover:bg-[#c4b5fd] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Create project
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Header row with active project name and quiet notice */}
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-2xl font-bold tracking-tight text-[#ece8f5] truncate">
                    {activeProject.name || '(নামহীন)'}
                  </h1>
                  <p className="text-xs text-[#958bab] mt-0.5">
                    {summary.orders} {summary.orders === 1 ? 'order' : 'orders'} ·{' '}
                    {activeRows.length} {activeRows.length === 1 ? 'row' : 'rows'}
                    {activeProject.boost ? ` · Boost ${activeProject.boost}` : ''}
                    {activeProject.usd ? ` · $${activeProject.usd}` : ''}
                  </p>
                </div>
                {notice && (
                  <span className="text-xs text-[#958bab] whitespace-nowrap shrink-0">
                    {notice}
                  </span>
                )}
              </div>

              {/* Project metadata editor bar */}
              <section
                aria-label="Project details"
                className="bg-[#1a1624] border border-[#332b47] rounded-lg p-3.5"
              >
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  <div>
                    <label
                      htmlFor="meta-name"
                      className="block text-[11px] font-medium text-[#958bab] mb-1"
                    >
                      Project
                    </label>
                    <input
                      id="meta-name"
                      type="text"
                      maxLength={LIMITS.projectNameMax}
                      value={activeProject.name}
                      onChange={(e) => handleMetaChange('name', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-md bg-[#12101a] border border-[#332b47] text-sm text-[#ece8f5] focus:outline-none focus:border-[#a78bfa]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="meta-boost"
                      className="block text-[11px] font-medium text-[#958bab] mb-1"
                    >
                      Boost No
                    </label>
                    <input
                      id="meta-boost"
                      type="text"
                      maxLength={LIMITS.boostMax}
                      value={activeProject.boost}
                      onChange={(e) => handleMetaChange('boost', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-md bg-[#12101a] border border-[#332b47] text-sm font-mono-num text-[#ece8f5] focus:outline-none focus:border-[#a78bfa]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="meta-usd"
                      className="block text-[11px] font-medium text-[#958bab] mb-1"
                    >
                      USD
                    </label>
                    <input
                      id="meta-usd"
                      type="text"
                      maxLength={LIMITS.usdMax}
                      value={activeProject.usd}
                      onChange={(e) => handleMetaChange('usd', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-md bg-[#12101a] border border-[#332b47] text-sm font-mono-num text-[#ece8f5] focus:outline-none focus:border-[#a78bfa]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="meta-start"
                      className="block text-[11px] font-medium text-[#958bab] mb-1"
                    >
                      Start
                    </label>
                    <input
                      id="meta-start"
                      type="date"
                      value={activeProject.start}
                      onChange={(e) => handleMetaChange('start', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-md bg-[#12101a] border border-[#332b47] text-sm font-mono-num text-[#ece8f5] focus:outline-none focus:border-[#a78bfa]"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label
                      htmlFor="meta-end"
                      className="block text-[11px] font-medium text-[#958bab] mb-1"
                    >
                      End
                    </label>
                    <input
                      id="meta-end"
                      type="date"
                      value={activeProject.end}
                      onChange={(e) => handleMetaChange('end', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-md bg-[#12101a] border border-[#332b47] text-sm font-mono-num text-[#ece8f5] focus:outline-none focus:border-[#a78bfa]"
                    />
                  </div>
                </div>
              </section>

              {/* Sheet search toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                  <Search className="w-4 h-4 text-[#958bab] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter by invoice, name, address, or product"
                    aria-label="Filter order rows"
                    className="w-full pl-9 pr-3 py-2 rounded-md bg-[#1a1624] border border-[#332b47] text-sm text-[#ece8f5] placeholder-[#6f6685] focus:outline-none focus:border-[#a78bfa]"
                  />
                </div>
                <div className="flex items-center gap-2 text-xs text-[#958bab]">
                  <span>Press Enter to move down a column</span>
                </div>
              </div>

              {/* 14-column high-density order grid */}
              <OrderGrid
                rows={activeRows}
                metricsById={metricsById}
                searchQuery={searchQuery}
                loading={false}
                onCellChange={handleCellChange}
                onCellBlur={handleCellBlur}
                onDeleteRow={handleDeleteRow}
              />

              {/* Action bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddRows(1)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#a78bfa] text-[#12101a] text-sm font-semibold hover:bg-[#c4b5fd] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add row
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddRows(5)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#1a1624] border border-[#332b47] text-sm font-medium text-[#ece8f5] hover:bg-[#241e34] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    + Add 5 rows
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#1a1624] border border-[#332b47] text-sm font-medium text-[#ece8f5] hover:bg-[#241e34] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-[#a78bfa]" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportProjectPdf(activeProject, activeRows)}
                    disabled={exportingPdfId !== null}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#1a1624] border border-[#a78bfa]/60 text-sm font-medium text-[#ece8f5] hover:bg-[#2a2240] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileDown className="w-4 h-4 text-[#a78bfa]" />
                    {exportingPdfId === activeProject.id ? 'Exporting PDF…' : 'Export PDF'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleDeleteProjectClick}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    deleteArmed
                      ? 'border-[#f87171] bg-[#f87171]/15 text-[#f87171]'
                      : 'border-[#332b47] bg-[#1a1624] text-[#958bab] hover:text-[#f87171] hover:border-[#f87171]/50'
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  {deleteArmed ? 'আবার চাপুন, মুছে যাবে' : 'Delete this project'}
                </button>
              </div>

              {/* Exact 8-metric summary strip */}
              <SummaryStrip summary={summary} />
            </div>
          )}
        </main>
      </div>

      <DriveBackupModal
        open={driveModalOpen}
        store={store}
        onClose={() => setDriveModalOpen(false)}
        onRestoreState={handleRestoreFromDrive}
      />
    </div>
  );
}
