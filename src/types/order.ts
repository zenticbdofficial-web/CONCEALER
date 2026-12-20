import type { Timestamp } from 'firebase/firestore';

export interface OrderProject {
  id: string;
  ownerId: string;
  name: string;
  boost: string;
  usd: string;
  start: string;
  end: string;
  nextSr: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OrderProjectDraft {
  name: string;
  boost: string;
  usd: string;
  start: string;
  end: string;
}

export interface OrderRow {
  id: string;
  ownerId: string;
  projectId: string;
  sr: number;
  inv: string;
  date: string;
  name: string;
  addr: string;
  cod: string;
  prod: string;
  sell: string;
  cost: string;
  dc: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OrderRowFields {
  inv: string;
  date: string;
  name: string;
  addr: string;
  cod: string;
  prod: string;
  sell: string;
  cost: string;
  dc: string;
}

export type OrderRowEditableKey = keyof OrderRowFields;

export interface ComputedRowMetrics {
  hasData: boolean;
  hasProfit: boolean;
  profit: number;
  runningCod: number;
  runningProfit: number;
  runningDc: number;
}

export interface SheetSummary {
  orders: number;
  totalCod: number;
  totalSell: number;
  totalCost: number;
  totalProfit: number;
  totalDc: number;
  codCharge: number;
  netProfit: number;
}

export interface LegacyLocalChart {
  projects: Array<{
    id?: string;
    name?: string;
    boost?: string;
    usd?: string;
    start?: string;
    end?: string;
    rows?: Array<Partial<OrderRowFields>>;
  }>;
  cur?: string | null;
}

export interface ProjectOverviewItem {
  project: OrderProject;
  summary: SheetSummary;
  rowCount: number;
  rows: OrderRow[];
}
