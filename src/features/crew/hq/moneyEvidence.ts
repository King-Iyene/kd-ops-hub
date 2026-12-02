// The itemised evidence a money proposal carries (line_items, total_ngn, excluded, assumptions), read for the approval card so the owner sees every
// payee and amount in full, never a shortened line. Pure and forgiving: anything missing or odd is simply left out, nothing is guessed.
export interface MoneyLine { name: string; amount: number | null; basis: string }
export interface MoneyView {
  lines: MoneyLine[];
  total: number | null;
  sum: number;
  mismatch: boolean;
  excluded: { name: string; reason: string }[];
  assumptions: string[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const txt = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const num = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v.replace(/,/g, '')))) return Number(v.replace(/,/g, ''));
  return null;
};

/** Null when the evidence has no itemised list (so the card falls back to the plain evidence rows). */
export function moneyView(evidence: unknown): MoneyView | null {
  if (!isObj(evidence) || !Array.isArray(evidence.line_items) || evidence.line_items.length === 0) return null;
  const lines: MoneyLine[] = evidence.line_items.filter(isObj).map((l) => ({
    name: txt(l.name) || txt(l.payee) || 'Unnamed line',
    amount: num(l.amount_ngn ?? l.amount),
    basis: txt(l.basis),
  }));
  if (lines.length === 0) return null;
  const total = num(evidence.total_ngn);
  const sum = lines.reduce((s, l) => s + (l.amount ?? 0), 0);
  const excluded = (Array.isArray(evidence.excluded) ? evidence.excluded : []).map((e) => (isObj(e) ? { name: txt(e.name) || 'Someone', reason: txt(e.reason) } : { name: txt(e), reason: '' })).filter((e) => e.name);
  const assumptions = (Array.isArray(evidence.assumptions) ? evidence.assumptions : []).map(txt).filter(Boolean);
  return { lines, total, sum, mismatch: total !== null && Math.abs(total - sum) > 0.5, excluded, assumptions };
}

/** The keys moneyView already shows, so the plain rows do not repeat them. */
export const MONEY_KEYS = ['line_items', 'total_ngn', 'excluded', 'assumptions'] as const;

export const naira = (n: number) => `NGN ${n.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
