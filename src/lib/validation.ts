import type { OrderProjectDraft, OrderRowFields } from '../types/order';

/**
 * Validation limits and patterns synchronized verbatim with firebase-blueprint.json
 * and firestore.rules.
 */
export const LIMITS = {
  idMax: 128,
  projectNameMin: 1,
  projectNameMax: 80,
  boostMax: 60,
  usdMax: 40,
  dateMax: 10,
  invMax: 60,
  customerNameMax: 120,
  addrMax: 300,
  numericMax: 20,
  prodMax: 200,
  srMin: 1,
  srMax: 1000000,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const ISO_DATE_PATTERN = /^$|^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const NUMERIC_STRING_PATTERN = /^$|^-?[0-9]{1,12}(\.[0-9]{1,2})?$/;

export function clampText(value: string | undefined | null, maxLength: number): string {
  return String(value ?? '').slice(0, maxLength);
}

export function sanitizeIsoDate(value: string | undefined | null): string {
  const trimmed = String(value ?? '').trim().slice(0, LIMITS.dateMax);
  return ISO_DATE_PATTERN.test(trimmed) ? trimmed : '';
}

/**
 * Converts user-typed numeric strings into Firestore-valid decimal strings
 * (empty string or up to 12 integer digits and 2 fractional digits).
 */
export function sanitizeNumericString(value: string | undefined | null): string {
  const raw = String(value ?? '').trim().replace(/,/g, '');
  if (!raw) return '';
  if (NUMERIC_STRING_PATTERN.test(raw)) return raw;

  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return '';

  const rounded = Math.round(parsed * 100) / 100;
  const clamped = Math.max(-999999999999, Math.min(999999999999, rounded));
  const normalized = Number.isInteger(clamped)
    ? String(clamped)
    : clamped.toFixed(2).replace(/\.?0+$/, '');

  if (normalized.length > LIMITS.numericMax) return '';
  return NUMERIC_STRING_PATTERN.test(normalized) ? normalized : '';
}

export function sanitizeProjectDraft(draft: Partial<OrderProjectDraft>): OrderProjectDraft {
  const name = clampText(draft.name?.trim(), LIMITS.projectNameMax);
  return {
    name: name.length >= LIMITS.projectNameMin ? name : 'Untitled Sheet',
    boost: clampText(draft.boost, LIMITS.boostMax),
    usd: clampText(draft.usd, LIMITS.usdMax),
    start: sanitizeIsoDate(draft.start),
    end: sanitizeIsoDate(draft.end),
  };
}

export function sanitizeOrderFields(fields: Partial<OrderRowFields>): OrderRowFields {
  return {
    inv: clampText(fields.inv, LIMITS.invMax),
    date: sanitizeIsoDate(fields.date),
    name: clampText(fields.name, LIMITS.customerNameMax),
    addr: clampText(fields.addr, LIMITS.addrMax),
    cod: sanitizeNumericString(fields.cod),
    prod: clampText(fields.prod, LIMITS.prodMax),
    sell: sanitizeNumericString(fields.sell),
    cost: sanitizeNumericString(fields.cost),
    dc: sanitizeNumericString(fields.dc),
  };
}

export function sanitizeOrderFieldValue(key: keyof OrderRowFields, value: string): string {
  switch (key) {
    case 'inv':
      return clampText(value, LIMITS.invMax);
    case 'date':
      return sanitizeIsoDate(value);
    case 'name':
      return clampText(value, LIMITS.customerNameMax);
    case 'addr':
      return clampText(value, LIMITS.addrMax);
    case 'prod':
      return clampText(value, LIMITS.prodMax);
    case 'cod':
    case 'sell':
    case 'cost':
    case 'dc':
      return sanitizeNumericString(value);
  }
}

export function isRowInputValid(key: keyof OrderRowFields, value: string): boolean {
  if (key === 'cod' || key === 'sell' || key === 'cost' || key === 'dc') {
    if (value === '') return true;
    return /^-?[0-9]*\.?[0-9]*$/.test(value) && value.length <= LIMITS.numericMax;
  }
  return true;
}
