import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { roleInitiative, promptFor } from './crew-daemon.mjs';

const NEW = ['treasury', 'revenue', 'tasks_head', 'compliance_head', 'product_head'];

describe('the crew v2 specialists', () => {
  it('each has a standing initiative of their own, and it stays short', () => {
    for (const slug of NEW) {
      const t = roleInitiative(slug);
      expect(t.startsWith('YOUR INITIATIVE'), slug).toBe(true);
      expect(t.length, slug).toBeLessThan(1200);
    }
  });
  it('the finance and data people are told how to read mail; the builder never files code', () => {
    const mailTold = (slug) => promptFor({ id: 'x', slug, name: 'Test', role: 'routine', source: 'test', depth: 0, reason: 'hello' }).includes('Zoho MAIL connector');
    for (const slug of ['treasury', 'revenue', 'tasks_head', 'compliance_head']) expect(mailTold(slug), slug).toBe(true);
    expect(mailTold('product_head')).toBe(false);
    expect(roleInitiative('product_head')).toContain('never file code changes');
  });
  it('the migration adds them once, under the right bosses, and never gives them code or people powers', () => {
    const sql = readFileSync('supabase/migrations/20261550000000_crew_v2_initiative_and_new_agents.sql', 'utf8');
    for (const name of ['Eleanor Whitfield', 'Julian Mercer', 'Daniel Okoro', 'Naomi Calloway', 'Imogen Frost']) expect(sql).toContain(name);
    expect(sql).toContain("NOT LIKE 'agent.%' AND x NOT LIKE 'external.%'");
    expect(sql).toContain("position('HUMAN AND PROACTIVE (all agents' IN p.instructions) = 0");
    expect(sql).toContain("lower(name) = lower(r.nm)");
    // no secrets are ever written into the knowledge
    expect(sql).toMatch(/NEVER a password/);
  });
});

describe('a hire that takes a job keeps that job\'s rules (treasury_2 is still treasury)', () => {
  it('finds the initiative, the mail tool and the number-less name', async () => {
    const { baseSlug } = await import('./crew-daemon.mjs');
    expect(baseSlug('treasury_2')).toBe('treasury');
    expect(baseSlug('controller')).toBe('controller');
    expect(roleInitiative('treasury_2')).toBe(roleInitiative('treasury'));
    const mailTold = (slug) => promptFor({ id: 'x', slug, name: 'Test', role: 'routine', source: 'test', depth: 0, reason: 'hello' }).includes('Zoho MAIL connector');
    for (const slug of ['treasury_2', 'revenue_2', 'tasks_head_2', 'compliance_head_2', 'controller_3']) expect(mailTold(slug), slug).toBe(true);
    expect(mailTold('product_head_2')).toBe(false);
  });
});
