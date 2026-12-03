// A one-page-or-more report of one finished (or open) piece of crew work: who asked, who did it, what was decided and the result.
// The builder is pure (it only turns what the screen already holds into lines), so it can be tested; the PDF is drawn from those lines.
import type { CrewAgent, CrewMeeting, CrewOrder, CrewProposal } from '../crewDb';
import { moneyView, naira } from './moneyEvidence';

export interface ReportLine { kind: 'title' | 'heading' | 'text' | 'bullet' | 'meta'; text: string }
export interface Report { title: string; fileName: string; lines: ReportLine[] }

const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');
const name = (a: Pick<CrewAgent, 'name' | 'title'> | undefined) => (a ? `${a.name}, ${a.title}` : 'Unknown');
/** Text for a report: control characters (which a PDF cannot draw) become spaces. */
const clean = (s: unknown) => Array.from(String(s ?? ''), (ch) => { const c = ch.charCodeAt(0); return (c < 9 || c === 11 || c === 12 || (c > 13 && c < 32)) ? ' ' : ch; }).join('').trim();
/** A file name that is safe on every system. */
export const safeFileName = (s: string) => (clean(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'report');

const head = (title: string, subtitle: string): ReportLine[] => [{ kind: 'title', text: title }, { kind: 'meta', text: subtitle }];

export function proposalReport(p: CrewProposal, agent: CrewAgent | undefined, now = new Date()): Report {
  const lines: ReportLine[] = [...head(clean(p.summary) || 'Proposal', `KDOffice crew report · made ${when(now.toISOString())}`)];
  lines.push({ kind: 'heading', text: 'Who and what' });
  lines.push({ kind: 'bullet', text: `Proposed by: ${name(agent)}` });
  lines.push({ kind: 'bullet', text: `Action: ${p.action} · risk ${p.risk} · needs ${p.requires_approver === 'owner' ? 'the owner' : 'a manager or the owner'}` });
  lines.push({ kind: 'bullet', text: `Proposed: ${when(p.created_at)}` });
  if (p.decided_at) lines.push({ kind: 'bullet', text: `Decided: ${when(p.decided_at)} (${p.status})` });
  else lines.push({ kind: 'bullet', text: `Status: ${p.status}` });
  if (p.executed_at) lines.push({ kind: 'bullet', text: `Carried out: ${when(p.executed_at)}` });
  if (clean(p.rationale)) { lines.push({ kind: 'heading', text: 'Why' }); lines.push({ kind: 'text', text: clean(p.rationale) }); }
  const money = moneyView(p.evidence);
  if (money) {
    lines.push({ kind: 'heading', text: 'Every line' });
    for (const l of money.lines) lines.push({ kind: 'bullet', text: `${l.name}: ${l.amount === null ? 'amount missing' : naira(l.amount)}${l.basis ? ` (${l.basis})` : ''}` });
    lines.push({ kind: 'text', text: `Total stated: ${money.total === null ? 'none' : naira(money.total)} · sum of the lines: ${naira(money.sum)}${money.mismatch ? ' · DO NOT MATCH' : ''}` });
    if (money.excluded.length) { lines.push({ kind: 'heading', text: 'Left out' }); for (const e of money.excluded) lines.push({ kind: 'bullet', text: `${e.name}${e.reason ? `: ${e.reason}` : ''}` }); }
    if (money.assumptions.length) { lines.push({ kind: 'heading', text: 'Assumptions' }); for (const a of money.assumptions) lines.push({ kind: 'bullet', text: a }); }
  }
  if (p.endorsements?.length) { lines.push({ kind: 'heading', text: 'Colleagues' }); for (const e of p.endorsements) lines.push({ kind: 'bullet', text: `${e.stance === 'support' ? 'Supports' : 'Opposes'}${e.note ? `: ${clean(e.note)}` : ''}` }); }
  if (clean(p.decision_note)) { lines.push({ kind: 'heading', text: 'Decision note' }); lines.push({ kind: 'text', text: clean(p.decision_note) }); }
  if (p.error) { lines.push({ kind: 'heading', text: 'Could not be applied' }); lines.push({ kind: 'text', text: clean(p.error) }); }
  const result = p.result && Object.keys(p.result).length ? JSON.stringify(p.result) : '';
  if (result) { lines.push({ kind: 'heading', text: 'Result' }); lines.push({ kind: 'text', text: result.slice(0, 1500) }); }
  return { title: clean(p.summary) || 'Proposal', fileName: `proposal-${safeFileName(p.summary)}-${p.id.slice(0, 6)}.pdf`, lines };
}

export function orderReport(o: CrewOrder, agent: CrewAgent | undefined, now = new Date()): Report {
  const lines: ReportLine[] = [...head(`Order: ${clean(o.text).slice(0, 90)}`, `KDOffice crew report · made ${when(now.toISOString())}`)];
  lines.push({ kind: 'heading', text: 'Who and when' });
  lines.push({ kind: 'bullet', text: `Given to: ${name(agent)}` });
  lines.push({ kind: 'bullet', text: `Given: ${when(o.created_at)} · status ${o.status}` });
  if (o.responded_at) lines.push({ kind: 'bullet', text: `Answered: ${when(o.responded_at)}` });
  if (o.resolved_at) lines.push({ kind: 'bullet', text: `Resolved: ${when(o.resolved_at)}` });
  lines.push({ kind: 'heading', text: 'The order' });
  lines.push({ kind: 'text', text: clean(o.text) });
  if (clean(o.challenge)) { lines.push({ kind: 'heading', text: 'Their challenge' }); lines.push({ kind: 'text', text: clean(o.challenge) }); }
  if (clean(o.owner_response)) { lines.push({ kind: 'heading', text: 'Your answer' }); lines.push({ kind: 'text', text: clean(o.owner_response) }); }
  return { title: 'Order', fileName: `order-${safeFileName(o.text)}-${o.id.slice(0, 6)}.pdf`, lines };
}

export function meetingReport(m: CrewMeeting, byId: Map<string, CrewAgent>, now = new Date()): Report {
  const lines: ReportLine[] = [...head(`Meeting: ${clean(m.topic)}`, `KDOffice crew report · made ${when(now.toISOString())}`)];
  lines.push({ kind: 'heading', text: 'Meeting' });
  lines.push({ kind: 'bullet', text: `Chair: ${name(byId.get(m.chair_agent))}` });
  lines.push({ kind: 'bullet', text: `Opened: ${when(m.created_at)}${m.closed_at ? ` · closed ${when(m.closed_at)}` : ` · ${m.status}`} · round ${m.round} of ${m.max_rounds}` });
  if (clean(m.brief)) { lines.push({ kind: 'heading', text: 'Why it was called' }); lines.push({ kind: 'text', text: clean(m.brief) }); }
  if (m.minutes) {
    lines.push({ kind: 'heading', text: 'Minutes' });
    lines.push({ kind: 'text', text: clean(m.minutes.summary) });
    if (m.minutes.decisions?.length) { lines.push({ kind: 'heading', text: 'Decisions' }); for (const d of m.minutes.decisions) lines.push({ kind: 'bullet', text: clean(d) }); }
    if (m.minutes.needs_owner?.length) { lines.push({ kind: 'heading', text: 'Needs your decision' }); for (const d of m.minutes.needs_owner) lines.push({ kind: 'bullet', text: clean(d) }); }
    if (m.minutes.action_items?.length) { lines.push({ kind: 'heading', text: 'Action items' }); for (const a of m.minutes.action_items) lines.push({ kind: 'bullet', text: `${clean(a.agent)}: ${clean(a.task)}` }); }
  }
  return { title: m.topic, fileName: `meeting-${safeFileName(m.topic)}-${m.id.slice(0, 6)}.pdf`, lines };
}

export function briefReport(author: Pick<CrewAgent, 'name' | 'title'> | undefined, body: string, writtenAt: string, now = new Date()): Report {
  const lines: ReportLine[] = [...head('Daily brief', `${name(author)} · written ${when(writtenAt)} · made ${when(now.toISOString())}`), { kind: 'text', text: clean(body) }];
  return { title: 'Daily brief', fileName: `brief-${writtenAt.slice(0, 10)}.pdf`, lines };
}

/** Draws the lines onto A4 pages (plain text, wrapped, with page breaks) and downloads the file. jsPDF is loaded only when the button is pressed. */
export async function downloadReport(report: Report): Promise<void> {
  const { default: JsPdf } = await import('jspdf');
  const doc = new JsPdf({ unit: 'mm', format: 'a4' });
  const W = 210, M = 16, maxW = W - M * 2;
  let y = M;
  const room = (h: number) => { if (y + h > 297 - M) { doc.addPage(); y = M; } };
  for (const l of report.lines) {
    const size = l.kind === 'title' ? 17 : l.kind === 'heading' ? 12 : l.kind === 'meta' ? 9 : 10.5;
    doc.setFont('helvetica', l.kind === 'title' || l.kind === 'heading' ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(l.kind === 'meta' ? 110 : 20);
    const text = l.kind === 'bullet' ? `•  ${l.text}` : l.text;
    const wrapped = doc.splitTextToSize(text, l.kind === 'bullet' ? maxW - 4 : maxW) as string[];
    const lh = size * 0.42;
    if (l.kind === 'heading') { y += 3; room(lh + 2); }
    for (const w of wrapped) { room(lh); doc.text(w, l.kind === 'bullet' ? M + 4 : M, y + lh * 0.8); y += lh + 0.6; }
    y += l.kind === 'title' ? 2 : l.kind === 'heading' ? 0.5 : 1.2;
  }
  doc.save(report.fileName);
}
