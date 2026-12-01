import { describe, expect, it } from 'vitest';
import { restingStatus } from '../crewDb';

const up = { reported: true, seconds_ago: 20, limit: null, agents: [{ slug: 'cfo', state: 'ok' }, { slug: 'ops_head', state: 'rejected' }] };
const a = (slug: string, status: string, extra = {}) => ({ slug, status, active: true, ...extra });

describe('restingStatus: Idle only when the agent really can take work', () => {
  it('shows Idle when the PC reported lately, the key works and there is no limit', () => {
    expect(restingStatus([a('cfo', 'offline')], up)[0].status).toBe('idle');
  });
  it('keeps Idle between two reports (the PC reports every 5 minutes), and shows Offline only after 10 minutes of silence', () => {
    expect(restingStatus([a('cfo', 'idle')], { ...up, seconds_ago: 290 })[0].status).toBe('idle');
    expect(restingStatus([a('cfo', 'offline')], { ...up, seconds_ago: 590 })[0].status).toBe('idle');
    expect(restingStatus([a('cfo', 'idle')], { ...up, seconds_ago: 700 })[0].status).toBe('offline');
    expect(restingStatus([a('cfo', 'idle')], { reported: false })[0].status).toBe('offline');
  });
  it('shows Offline while Claude\'s usage limit is reached', () => {
    expect(restingStatus([a('cfo', 'idle')], { ...up, limit: { text: 'hit your 5-hour limit' } })[0].status).toBe('offline');
  });
  it('shows Offline for an agent whose key is rejected, others stay Idle', () => {
    const r = restingStatus([a('cfo', 'idle'), a('ops_head', 'idle')], up);
    expect(r.map((x) => x.status)).toEqual(['idle', 'offline']);
  });
  it('never touches working or thinking, and keeps paused or retired Offline', () => {
    expect(restingStatus([a('cfo', 'working'), a('cfo', 'thinking')], up).map((x) => x.status)).toEqual(['working', 'thinking']);
    expect(restingStatus([a('cfo', 'idle', { paused: true }), a('cfo', 'idle', { active: false })], up).map((x) => x.status)).toEqual(['offline', 'offline']);
  });
  it('leaves the stored status alone until the report has loaded', () => {
    expect(restingStatus([a('cfo', 'idle')], undefined)[0].status).toBe('idle');
  });
});
