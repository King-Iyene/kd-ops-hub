import { describe, expect, it } from 'vitest';
import { agentGender } from '../world/agents';

describe('a hire who takes a job keeps its look', () => {
  it('treasury_2 is the same kind of person as treasury', () => {
    expect(agentGender('treasury_2')).toBe(agentGender('treasury'));
    expect(agentGender('treasury_2')).toBe('female');
    expect(agentGender('tasks_head_3')).toBe('male');
    expect(agentGender('nobody_2')).toBeUndefined();
  });
});
