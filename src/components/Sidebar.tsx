import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Download,
  FolderKanban,
  HardDrive,
  LayoutGrid,
  Plus,
  Upload,
  X,
} from 'lucide-react';
import type { OrderProject } from '../types/order';
import { dmy } from '../lib/format';
import { LIMITS } from '../lib/validation';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarProps {
  projects: OrderProject[];
  activeProjectId: string | null;
  viewMode: 'sheet' | 'overview';
  mobileOpen: boolean;
  onSelectProject: (projectId: string) => void;
  onSelectOverview: () => void;
  onCreateProject: (name: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onOpenDriveBackup: () => void;
  onCloseMobile: () => void;
}

export function Sidebar({
  projects,
  activeProjectId,
  viewMode,
  mobileOpen,
  onSelectProject,
  onSelectOverview,
  onCreateProject,
  onExportBackup,
  onImportBackup,
  onOpenDriveBackup,
  onCloseMobile,
}: SidebarProps) {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreateProject(trimmed);
    setNewName('');
    setAdding(false);
    onCloseMobile();
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      onImportBackup(file);
      onCloseMobile();
    }
    e.target.value = '';
  }

  const content = (
    <div className="flex flex-col h-full bg-[#1a1624] border-r border-[#332b47]">
      <div className="h-14 px-4 flex items-center justify-between border-b border-[#332b47] lg:hidden">
        <span className="inline-flex items-center gap-2 text-sm font-bold text-[#ece8f5] whitespace-nowrap">
          <span className="w-6 h-6 rounded bg-[#ece8f5] flex items-center justify-center p-0.5 shrink-0">
            <img
              src="/assets/aistudio/9338602_2af4ccc8.png"
              alt="Shaj Kotha"
              className="w-full h-full object-contain"
            />
          </span>
          <span>
            Shaj Kotha <span className="text-[#a78bfa]">সাজকথা</span>
          </span>
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="p-2 rounded-md text-[#958bab] hover:text-[#ece8f5] hover:bg-[#2a2240] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3 space-y-1 border-b border-[#332b47]">
        <button
          type="button"
          onClick={() => {
            onSelectOverview();
            onCloseMobile();
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            viewMode === 'overview'
              ? 'bg-[#2a2240] text-[#ece8f5]'
              : 'text-[#958bab] hover:text-[#ece8f5] hover:bg-[#221c33]'
          }`}
        >
          <LayoutGrid className="w-4 h-4 shrink-0" />
          All Projects
          <span className="ml-auto text-xs font-mono-num text-[#958bab]">
            {projects.length}
          </span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto sheet-scroll p-3 space-y-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-medium text-[#958bab]">Order sheets</span>
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-[#a78bfa] hover:bg-[#2a2240] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New
          </button>
        </div>

        {adding && (
          <form onSubmit={handleSubmit} className="space-y-2 px-1">
            <input
              type="text"
              autoFocus
              maxLength={LIMITS.projectNameMax}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Project নাম / name"
              className="w-full px-3 py-2 rounded-md bg-[#12101a] border border-[#332b47] text-sm text-[#ece8f5] placeholder-[#6f6685] focus:outline-none focus:border-[#a78bfa]"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={!newName.trim()}
                className="flex-1 py-1.5 px-3 rounded-md bg-[#a78bfa] text-[#12101a] text-xs font-semibold hover:bg-[#c4b5fd] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdding(false);
                  setNewName('');
                }}
                className="py-1.5 px-3 rounded-md border border-[#332b47] text-xs text-[#958bab] hover:text-[#ece8f5] transition-colors whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {projects.length === 0 ? (
          <p className="px-2 py-4 text-xs text-[#958bab] leading-relaxed">
            No projects yet. Click <span className="text-[#ece8f5]">+ New</span> to create your
            first order sheet.
          </p>
        ) : (
          <nav className="space-y-1" aria-label="Projects">
            {projects.map((p) => {
              const isActive = viewMode === 'sheet' && p.id === activeProjectId;
              const subParts = [
                p.boost ? `Boost ${p.boost}` : '',
                p.start ? dmy(p.start) : '',
              ].filter(Boolean);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSelectProject(p.id);
                    onCloseMobile();
                  }}
                  className={`w-full text-left px-3 py-2 rounded-md transition-colors flex items-start gap-2.5 cursor-pointer ${
                    isActive
                      ? 'bg-[#ece8f5] text-[#12101a]'
                      : 'text-[#ece8f5] hover:bg-[#221c33]'
                  }`}
                >
                  <FolderKanban
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      isActive ? 'text-[#12101a]' : 'text-[#a78bfa]'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">
                      {p.name || '(নামহীন)'}
                    </div>
                    {subParts.length > 0 && (
                      <div
                        className={`text-xs truncate mt-0.5 ${
                          isActive ? 'text-[#3d3356]' : 'text-[#958bab]'
                        }`}
                      >
                        {subParts.join(' · ')}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </nav>
        )}
      </div>

      <div className="p-3 border-t border-[#332b47] space-y-2">
        <PWAInstallButton />
        <button
          type="button"
          onClick={() => {
            onOpenDriveBackup();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-[#2a2240] border border-[#3d3356] text-xs font-semibold text-[#ece8f5] hover:bg-[#352b50] transition-colors whitespace-nowrap cursor-pointer"
        >
          <HardDrive className="w-3.5 h-3.5 text-[#a78bfa]" />
          Google Drive Backup
        </button>
        <div className="text-[11px] text-[#958bab] px-1 pt-1">
          Local JSON backup
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onExportBackup}
            className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#332b47] text-xs font-medium text-[#c6bed9] hover:text-[#ece8f5] hover:bg-[#221c33] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Backup
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#332b47] text-xs font-medium text-[#c6bed9] hover:text-[#ece8f5] hover:bg-[#221c33] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Restore
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 h-[calc(100vh-3.5rem)] sticky top-14">
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full">{content}</aside>
        </div>
      )}
    </>
  );
}
