import { describe, expect, it } from 'vitest';
import { OPS, plan } from '../../../../supabase/functions/_shared/crew-gateway-core';

const AGENT = '11111111-1111-4111-8111-111111111111';
const run = (a: Record<string, unknown>) => plan('log_usage', { op: 'log_usage', ...a }, AGENT, async () => null);

describe('gateway op log_usage', () => {
  it('is one of the operations, and plans the service function for the calling agent only', async () => {
    expect(OPS).toContain('log_usage');
    expect(await run({ input_tokens: 9, output_tokens: 111, cache_read_tokens: 5, cache_write_tokens: 60465, cost_usd: 0.1215, turns: 3, duration_ms: 7175, model: 'claude-sonnet-5-5', kind: 'executor' })).toEqual({
      fn: 'crew_log_usage',
      args: { p_agent: AGENT, p_model: 'claude-sonnet-5-5', p_kind: 'executor', p_input: 9, p_output: 111, p_cache_read: 5, p_cache_write: 60465, p_cost: 0.1215, p_turns: 3, p_duration_ms: 7175 },
    });
  });

  it('never takes the agent from the request: an agent id in the body is ignored', async () => {
    const p = await run({ agent_id: '22222222-2222-4222-8222-222222222222', p_agent: '22222222-2222-4222-8222-222222222222' });
    expect(p).toMatchObject({ args: { p_agent: AGENT } });
  });

  it('fills sensible defaults: unknown model, kind other, zeros, and an unknown (null) cost', async () => {
    expect(await run({})).toMatchObject({ args: { p_model: 'unknown', p_kind: 'other', p_input: 0, p_output: 0, p_cache_read: 0, p_cache_write: 0, p_cost: null, p_turns: 0, p_duration_ms: 0 } });
    expect(await run({ cost_usd: null })).toMatchObject({ args: { p_cost: null } });
  });

  it('clamps counts into their bounds instead of failing the run', async () => {
    const p = await run({ input_tokens: -5, output_tokens: 9e15, turns: 999999, duration_ms: 9e12 });
    expect(p).toMatchObject({ args: { p_input: 0, p_output: 1_000_000_000, p_turns: 10_000, p_duration_ms: 86_400_000 } });
  });

  it('refuses values of the wrong type or kind, and a cost that cannot be real', async () => {
    await expect(run({ kind: 'chat' })).rejects.toThrow('kind must be one of');
    await expect(run({ input_tokens: '12' })).rejects.toThrow('input_tokens must be a number');
    await expect(run({ model: 42 })).rejects.toThrow('model must be text');
    await expect(run({ model: 'x'.repeat(81) })).rejects.toThrow('too long');
    await expect(run({ cost_usd: -1 })).rejects.toThrow('cost_usd');
    await expect(run({ cost_usd: 1000 })).rejects.toThrow('cost_usd');
    await expect(run({ cost_usd: '0.1' })).rejects.toThrow('cost_usd');
    await expect(run({ cost_usd: Number.NaN })).rejects.toThrow('cost_usd');
  });

  it('rounds the cost to micro-dollars', async () => {
    expect(await run({ cost_usd: 0.12149399999999999 })).toMatchObject({ args: { p_cost: 0.121494 } });
  });
});
