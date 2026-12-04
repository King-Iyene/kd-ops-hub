import { describe, expect, it } from 'vitest';
import { agentState, calloutText } from '../AgentOverlay';

describe('agent callouts', () => {
  it('uses the four wing lights', () => {
    expect(agentState({ status: 'offline' })).toBe('offline');
    expect(agentState({ status: 'idle' })).toBe('idle');
    expect(agentState({ status: 'working' })).toBe('working');
    expect(agentState({ status: 'idle' }, { wantsOwner: true })).toBe('needs');
    expect(agentState({ status: 'waiting_approval' })).toBe('needs');
    expect(agentState({ status: 'offline' }, { wantsOwner: true })).toBe('offline');
  });
  it('says what is asked when they need you, else what they are doing, else the state', () => {
    expect(calloutText({ status: 'idle', activity: 'renewals' }, 'needs', { title: 'Approve the live guard' })).toBe('Approve the live guard');
    expect(calloutText({ status: 'working', activity: '  patch   v3 ' }, 'working')).toBe('patch v3');
    expect(calloutText({ status: 'idle', activity: '' }, 'idle')).toBe('standing by');
    expect(calloutText({ status: 'offline', activity: 'old' }, 'offline')).toBe('offline');
  });
});
