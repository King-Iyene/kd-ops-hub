/** The checks the database ran, in plain words. Only the ones that say something. */
export function reviewFlags(checks: Record<string, unknown> | null): string[] {
  const c = checks ?? {};
  const out: string[] = [];
  if (Number(c.possible_duplicates) > 0) out.push(`${c.possible_duplicates} similar claim(s) from the same person, same amount, within 3 days`);
  if (Number(c.same_receipt_elsewhere) > 0) out.push('the same receipt is on another claim');
  if (c.has_receipt === false) out.push('no receipt attached');
  if (c.flagged_anomaly === true) out.push('already flagged by the system');
  if (c.needs_second_approver === true) out.push('needs a second approver');
  if (Number(c.times_the_median) >= 2) out.push(`${c.times_the_median}x the usual amount for this category`);
  return out;
}
