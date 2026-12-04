// Crew HQ's building blocks: the status-ring face, chips, cards and the loading / empty / error states every list uses.
import type { HTMLAttributes, ReactNode } from 'react';
import { AlertTriangle, Inbox } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { ClampedText } from '../components/ClampedText';
import { cn } from '@/lib/utils';
import { AvatarFace } from '@/features/office/AvatarFace';
import { agentAvatar } from '@/features/office/world/agents';
import type { CrewAgent, Risk } from '../crewDb';
import { STATUS_LABEL } from '../orgChart';
import './hq.css';
import './hq-glass.css';

import { statusTone, type Tone } from './tones';

export function Chip({ tone = 'neutral', className, children, ...p }: { tone?: Tone } & HTMLAttributes<HTMLSpanElement>) {
  return <span data-tone={tone} className={cn('hq-chip', className)} {...p}>{children}</span>;
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('hq-eyebrow', className)}>{children}</p>;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="hq-kbd">{children}</kbd>;
}

export function HqCard({ risk, glow, interactive, flat, className, children, ...p }: { risk?: Risk | 'none'; glow?: boolean; interactive?: boolean; flat?: boolean } & HTMLAttributes<HTMLDivElement>) {
  return <div data-risk={risk} className={cn('hq-card', glow && 'hq-glow', interactive && 'hq-interactive', flat && 'hq-card-flat', className)} {...p}>{children}</div>;
}


/** An agent's face inside a ring that shows what they are doing: a turning arc while working, a steady ring otherwise, dimmed when paused. */
export function Face({ agent, size = 40, paused = false, className }: { agent: Pick<CrewAgent, 'slug' | 'color' | 'status' | 'name'>; size?: number; paused?: boolean; className?: string }) {
  return (
    <span className={cn('hq-face', className)} data-status={paused ? 'paused' : agent.status} role="img" aria-label={`${agent.name}, ${paused ? 'paused' : STATUS_LABEL[agent.status] ?? agent.status}`}>
      <AvatarFace avatar={agentAvatar(agent)} size={size} dim={paused} />
    </span>
  );
}

export function StatusLine({ agent, paused }: { agent: Pick<CrewAgent, 'status' | 'activity'>; paused?: boolean }) {
  const tone = paused ? 'neutral' : statusTone(agent.status);
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 text-xs text-muted-foreground">
      <span className="hq-dot" data-tone={tone} data-live={!paused && (agent.status === 'working' || agent.status === 'thinking')} aria-hidden />
      <span className="shrink-0 font-medium text-foreground/80">{paused ? 'Paused' : STATUS_LABEL[agent.status] ?? agent.status}</span>
      {!paused && agent.activity ? <span className="min-w-0 truncate">{agent.activity}</span> : null}
    </span>
  );
}

/** A long text: wraps at any width (never cut off), shows at most `lines` lines (default 5) and always has a visible Show more / Show less. */
export function Prose({ text, lines = 5, className }: { text: string; lines?: number; className?: string }) {
  return <ClampedText text={text} lines={lines} className={className} textClassName="hq-body text-foreground/90" buttonClassName="text-[hsl(var(--hq-signal-ink))]" />;
}

export function LoadingRows({ rows = 3, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div className="space-y-3" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-24 w-full rounded-2xl" />)}
      <span className="sr-only">{label}…</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-2xl border border-[hsl(var(--hq-risk)/0.4)] bg-[hsl(var(--hq-risk)/0.07)] p-4 text-sm">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--hq-risk))]" aria-hidden />
      <div className="min-w-0 flex-1"><p className="font-semibold">Could not load this</p><p className="text-muted-foreground [overflow-wrap:anywhere]">{message}</p></div>
      {onRetry ? <button type="button" onClick={onRetry} className="hq-focus shrink-0 rounded-lg px-3 py-1 text-xs font-bold ring-1 ring-border hover:bg-muted">Retry</button> : null}
    </div>
  );
}

/** Every empty state: one line of what it is, optionally one line of why, and at most one action. */
export function EmptyState({ title, children, icon: Icon = Inbox, action, compact }: { title: string; children?: ReactNode; icon?: typeof Inbox; action?: ReactNode; compact?: boolean }) {
  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-border bg-card px-3 py-1.5 text-sm" title={typeof children === 'string' ? children : undefined}>
        <Icon className="h-4 w-4 text-[hsl(var(--hq-signal-ink))]" aria-hidden /><span className="font-semibold">{title}</span><span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{typeof children === 'string' ? children : ''}</span>{action}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border px-6 py-10 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[hsl(var(--hq-signal)/0.12)] text-[hsl(var(--hq-signal-ink))]"><Icon className="h-5 w-5" aria-hidden /></span>
      <p className="font-semibold">{title}</p>
      {children ? <p className="max-w-md text-sm text-muted-foreground">{children}</p> : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}

export function Section({ title, hint, action, children, className }: { title: string; hint?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('space-y-3', className)}>
      <div className="flex items-end justify-between gap-3">
        <div className="hq-section-head min-w-0"><Eyebrow>{title}</Eyebrow>{hint ? <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p> : null}</div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Btn({ tone = 'ghost', className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'go' | 'soft' | 'ghost' | 'danger' }) {
  return (
    <button
      type="button" {...p}
      className={cn('hq-focus inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50',
        tone === 'go' && 'hq-signal-btn shadow-sm disabled:!bg-muted disabled:!text-foreground/60 disabled:!opacity-100 disabled:shadow-none disabled:ring-1 disabled:ring-border', tone === 'soft' && 'hq-btn-soft text-foreground', tone === 'ghost' && 'text-muted-foreground hover:bg-muted hover:text-foreground',
        tone === 'danger' && 'bg-[hsl(var(--hq-risk)/0.12)] text-[hsl(var(--hq-risk))] hover:bg-[hsl(var(--hq-risk)/0.2)]', className)}
    />
  );
}


/** Comfortable or compact, for lists that get long (kept in this browser). */
export function DensityToggle({ value, onChange }: { value: 'comfortable' | 'compact'; onChange: (v: 'comfortable' | 'compact') => void }) {
  return (
    <div className="hq-segment inline-flex rounded-xl p-1" role="group" aria-label="Density">
      {(['comfortable', 'compact'] as const).map((d) => (
        <button key={d} type="button" aria-pressed={value === d} onClick={() => onChange(d)} className={cn('hq-focus rounded-lg px-2.5 py-1.5 text-xs font-bold capitalize transition', value === d ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>{d}</button>
      ))}
    </div>
  );
}
