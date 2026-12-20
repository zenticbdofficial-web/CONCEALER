import type {
  OrderProject,
  OrderProjectDraft,
  OrderRow,
  OrderRowFields,
} from '../types/order';
import { todayIso } from './format';
import { LIMITS, sanitizeOrderFields, sanitizeProjectDraft } from './validation';

const STORAGE_KEY = 'sk-chart';

export interface LocalStoreState {
  projects: StoredProject[];
  cur: string | null;
}

export interface StoredProject {
  id: string;
  name: string;
  boost: string;
  usd: string;
  start: string;
  end: string;
  nextSr: number;
  rows: StoredRow[];
}

export interface StoredRow extends OrderRowFields {
  id: string;
  sr: number;
}

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  return `${prefix}_${rand}`.slice(0, LIMITS.idMax);
}

export function blankStoredRow(sr: number): StoredRow {
  return {
    id: makeId('ord'),
    sr,
    inv: '',
    date: todayIso(),
    name: '',
    addr: '',
    cod: '',
    prod: '',
    sell: '',
    cost: '',
    dc: '',
  };
}

export function createStoredProject(name: string, rowCount = 10): StoredProject {
  const sanitized = sanitizeProjectDraft({
    name,
    boost: '',
    usd: '',
    start: todayIso(),
    end: '',
  });

  const rows: StoredRow[] = Array.from({ length: rowCount }, (_, i) =>
    blankStoredRow(i + 1)
  );

  return {
    id: makeId('prj'),
    name: sanitized.name,
    boost: sanitized.boost,
    usd: sanitized.usd,
    start: sanitized.start,
    end: sanitized.end,
    nextSr: rows.length + 1,
    rows,
  };
}

function normalizeProject(raw: Partial<StoredProject>): StoredProject {
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : makeId('prj');
  const rawRows = Array.isArray(raw.rows) ? raw.rows : [];
  const rows: StoredRow[] = rawRows.map((r, idx) => {
    const clean = sanitizeOrderFields(r);
    return {
      id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : makeId('ord'),
      sr: typeof r.sr === 'number' && Number.isFinite(r.sr) && r.sr >= 1 ? Math.floor(r.sr) : idx + 1,
      ...clean,
    };
  });

  const maxSr = rows.reduce((max, r) => Math.max(max, r.sr), 0);
  const meta = sanitizeProjectDraft({
    name: raw.name || '1',
    boost: raw.boost || '',
    usd: raw.usd || '',
    start: raw.start || '',
    end: raw.end || '',
  });

  return {
    id,
    ...meta,
    nextSr: Math.max(maxSr + 1, typeof raw.nextSr === 'number' ? raw.nextSr : maxSr + 1),
    rows,
  };
}

export function loadLocalStore(): LocalStoreState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalStoreState>;
      if (parsed && Array.isArray(parsed.projects) && parsed.projects.length > 0) {
        const projects = parsed.projects.map(normalizeProject);
        const cur =
          typeof parsed.cur === 'string' && projects.some((p) => p.id === parsed.cur)
            ? parsed.cur
            : projects[0].id;
        return { projects, cur };
      }
    }
  } catch {
    // Fall through to default initial sheet.
  }

  const starter = createStoredProject('Project 1', 10);
  const initial: LocalStoreState = { projects: [starter], cur: starter.id };
  saveLocalStore(initial);
  return initial;
}

export function saveLocalStore(state: LocalStoreState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors silently to avoid crashing the editor.
  }
}

export function toOrderProject(p: StoredProject): OrderProject {
  return {
    id: p.id,
    ownerId: 'local',
    name: p.name,
    boost: p.boost,
    usd: p.usd,
    start: p.start,
    end: p.end,
    nextSr: p.nextSr,
  };
}

export function toOrderRows(p: StoredProject): OrderRow[] {
  return p.rows.map((r) => ({
    id: r.id,
    ownerId: 'local',
    projectId: p.id,
    sr: r.sr,
    inv: r.inv,
    date: r.date,
    name: r.name,
    addr: r.addr,
    cod: r.cod,
    prod: r.prod,
    sell: r.sell,
    cost: r.cost,
    dc: r.dc,
  }));
}

export function applyProjectPatch(
  project: StoredProject,
  patch: Partial<OrderProjectDraft>
): StoredProject {
  return {
    ...project,
    name: patch.name !== undefined ? patch.name.slice(0, LIMITS.projectNameMax) : project.name,
    boost: patch.boost !== undefined ? patch.boost.slice(0, LIMITS.boostMax) : project.boost,
    usd: patch.usd !== undefined ? patch.usd.slice(0, LIMITS.usdMax) : project.usd,
    start: patch.start !== undefined ? patch.start.slice(0, LIMITS.dateMax) : project.start,
    end: patch.end !== undefined ? patch.end.slice(0, LIMITS.dateMax) : project.end,
  };
}

export function exportBackupJson(state: LocalStoreState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Shaj-Kotha-Backup-${todayIso()}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function parseBackupJson(text: string): LocalStoreState | null {
  try {
    const parsed = JSON.parse(text) as Partial<LocalStoreState>;
    if (!parsed || !Array.isArray(parsed.projects) || parsed.projects.length === 0) {
      return null;
    }
    const projects = parsed.projects.map(normalizeProject);
    const cur =
      typeof parsed.cur === 'string' && projects.some((p) => p.id === parsed.cur)
        ? parsed.cur
        : projects[0].id;
    return { projects, cur };
  } catch {
    return null;
  }
}
