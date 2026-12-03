// Waste check: reads the token usage the daemon already logs and points at where the week's tokens may be going to waste. It only suggests.
// Pure (rows in, findings out). "Week" = the last 7 days including today, compared with the 7 days before.
import { addDays, totalsBetween, type UsageRow } from './usage';

export type WasteKind = 'heavy_runs' | 'surge' | 'dominant' | 'idle' | 'poor_cache';
export interface WasteFinding { kind: WasteKind; agentId: string; severity: 'high' | 'medium' | 'low'; text: string }

const median = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const k = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(Math.round(n)));

export function wasteCheck(rows: readonly UsageRow[], today: string, activeAgentIds: readonly string[]): WasteFinding[] {
  const out: WasteFinding[] = [];
  const from = addDays(today, -6), prevFrom = addDays(today, -13), prevTo = addDays(today, -7);
  const week = totalsBetween(rows, from, today);
  const ids = [...new Set([...rows.map((r) => r.agent_id), ...activeAgentIds])];
  const per = ids.map((id) => ({ id, w: totalsBetween(rows, from, today, id), p: totalsBetween(rows, prevFrom, prevTo, id), all: totalsBetween(rows, prevFrom, today, id) }));
  const avgs = per.filter((x) => x.w.runs >= 5).map((x) => x.w.tokens / x.w.runs);
  const med = median(avgs);
  for (const x of per) {
    if (x.w.runs >= 5 && med > 0 && avgs.length >= 3) {
      const avg = x.w.tokens / x.w.runs;
      if (avg > med * 3 && avg > 20_000) out.push({ kind: 'heavy_runs', agentId: x.id, severity: 'medium', text: `Each run uses about ${k(avg)} tokens, ${(avg / med).toFixed(1)} times the team's usual ${k(med)}. Is it reading too much, or reading the same thing again?` });
    }
    if (x.w.runs >= 20 && x.p.runs > 0 && x.w.runs > x.p.runs * 2) out.push({ kind: 'surge', agentId: x.id, severity: 'medium', text: `${x.w.runs} runs this week against ${x.p.runs} the week before. Something may be waking it too often.` });
    if (week.tokens > 200_000 && x.w.tokens / week.tokens > 0.5 && per.filter((y) => y.w.tokens > 0).length >= 3) out.push({ kind: 'dominant', agentId: x.id, severity: 'low', text: `Used ${Math.round((x.w.tokens / week.tokens) * 100)}% of the week's tokens. Fine if that is where the work is; worth a look if not.` });
    if (x.w.runs >= 10 && x.w.cacheRead + x.w.input > 0 && x.w.cacheRead / (x.w.cacheRead + x.w.input) < 0.3) out.push({ kind: 'poor_cache', agentId: x.id, severity: 'low', text: `Only ${Math.round((x.w.cacheRead / (x.w.cacheRead + x.w.input)) * 100)}% of what it reads comes from the cheap cache. Its prompt may be changing every run.` });
  }
  for (const id of activeAgentIds) {
    const x = per.find((y) => y.id === id);
    if (!x || x.all.runs === 0) out.push({ kind: 'idle', agentId: id, severity: 'low', text: 'No runs in the last 14 days. Is this role carrying any work? If not, fold its job into someone else before hiring more.' });
  }
  const rank = { high: 0, medium: 1, low: 2 } as const;
  return out.sort((a, b) => rank[a.severity] - rank[b.severity] || a.agentId.localeCompare(b.agentId) || a.kind.localeCompare(b.kind));
}
