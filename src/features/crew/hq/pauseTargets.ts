/** What "pause all" (or "resume all") should touch: every agent not already in the wanted state. */
export function pauseTargets(agents: { id: string }[], pausedIds: ReadonlySet<string>, pause: boolean): string[] {
  return agents.filter((a) => pausedIds.has(a.id) !== pause).map((a) => a.id);
}
