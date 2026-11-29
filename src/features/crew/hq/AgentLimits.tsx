// An agent's effective daily limit, from the same live numbers as the Usage view: runs today against its cap, tokens today and over 7 days, and
// whether it is being held back. (The old per-agent setting on crew_agent_private is not the real limit any more.)
import { useLimits, useUsage } from './queries';
import { agentLimitView } from './limits';
import { agentChip, dayKey, fmtTokens } from './usage';
import { Chip, Eyebrow } from './ui';

/** The "Limits" box in the profile drawer. */
export function AgentLimitBox({ agentId, privateMax, maxPending }: { agentId: string; privateMax: number | null; maxPending: number }) {
  const limits = useLimits();
  const usage = useUsage();
  const v = agentLimitView(limits.status, agentId, privateMax);
  const chip = usage.error || usage.isLoading ? null : agentChip(usage.rows, agentId, dayKey(new Date()));
  return (
    <div className="min-w-0 rounded-xl bg-muted/60 p-3">
      <Eyebrow>Limits</Eyebrow>
      <p className="hq-num mt-1 font-semibold">{v.headline}</p>
      {chip ? <p className="text-xs text-muted-foreground">Tokens today <span className="hq-num font-semibold text-foreground">{fmtTokens(chip.today.tokens)}</span> · 7 days <span className="hq-num font-semibold text-foreground">{fmtTokens(chip.week.tokens)}</span></p> : null}
      <p className={v.state === 'full' ? 'mt-1 text-xs font-semibold text-[hsl(var(--hq-risk))]' : 'mt-1 text-xs text-muted-foreground'} role="status">{v.line}</p>
      <p className="text-xs text-muted-foreground">{maxPending} proposals waiting at most</p>
    </div>
  );
}

/** One short line for an agent's card: runs today of its cap, and a chip when it is held back. */
export function AgentRunsLine({ agentId }: { agentId: string }) {
  const limits = useLimits();
  if (!limits.status) return null;
  const v = agentLimitView(limits.status, agentId);
  if (v.kind === 'off') return null;
  return (
    <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
      <span className="hq-num">{v.headline}</span>
      {v.state === 'full' ? <Chip tone="risk">Held back: daily limit reached</Chip> : null}
    </p>
  );
}
