import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CliqConnection, CliqPostLogRow, CrewAgent, StandingPermission } from '../crewDb';
import { ALERTS_STAY_HOME, standingSentence } from '../helpers';

const henry: CrewAgent = { id: 'a-ops', slug: 'ops_head', name: 'Henry Ashford', title: 'Head of Operations', role: 'ops_head', department: 'Operations', company: 'All', reports_to: null, status: 'idle', activity: '', last_seen_at: null, office_x: null, office_y: null, color: '#c2410c', active: true };
const margaret: CrewAgent = { ...henry, id: 'a-pm', slug: 'people_head', name: 'Margaret Doyle', title: 'Head of People, Tasks & Product', role: 'people_head', department: 'People' };
const channel: CliqConnection = { id: 'c-ops', name: 'Zoho Cliq Operations', kind: 'cliq', status: 'connected', config: { mode: 'api', channel: 'kdsoperations' } };
const webhook: CliqConnection = { id: 'c-hook', name: 'A webhook', kind: 'cliq', status: 'connected', config: { mode: 'webhook' } };
const perm = (over: Partial<StandingPermission> = {}): StandingPermission => ({ id: 'p1', agent_id: 'a-ops', kind: 'cliq_post', connection_id: 'c-ops', enabled: false, max_posts_per_day: 6, allowed_kinds: ['tracking_followup', 'announcement'], created_at: '2026-11-28T10:00:00Z', updated_at: '2026-11-28T10:00:00Z', ...over });
const post = (over: Partial<CliqPostLogRow>): CliqPostLogRow => ({ id: 'l1', agent_id: 'a-ops', kind: 'tracking_followup', body: '@Sam Doe please start your timer', tagged: [{ person_id: 'x', name: 'Sam Doe', tagged: true }], status: 'sent', error: null, created_at: new Date().toISOString(), sent_at: new Date().toISOString(), ...over });

const mocks = vi.hoisted(() => ({
  perms: [] as unknown[], log: [] as unknown[], reads: [] as unknown[], conns: [] as unknown[], save: vi.fn(), kill: vi.fn(), setConn: vi.fn(), test: vi.fn(), loading: false, agents: [] as unknown[],
}));
vi.mock('../useCrew', () => {
  const q = (data: unknown) => ({ data, isLoading: mocks.loading, isError: false });
  return {
    useStandingPermissions: () => q(mocks.perms), useCrewAgents: () => q(mocks.agents), useCliqConnections: () => q(mocks.conns), useCliqPostLog: () => q(mocks.log), useCliqReadLog: () => q(mocks.reads),
    useSetStandingPermission: () => ({ mutate: mocks.save, isPending: false }), useSetCliqConnection: () => ({ mutate: mocks.setConn, isPending: false }), useSendTestPost: () => ({ mutate: mocks.test, isPending: false }), useStandingKillAll: () => ({ mutate: mocks.kill, isPending: false }),
  };
});
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { CliqHub as StandingPermissions } from '../components/CliqHub';

beforeEach(() => { mocks.perms = [perm()]; mocks.log = []; mocks.reads = []; mocks.conns = [channel, webhook]; mocks.save = vi.fn(); mocks.kill = vi.fn(); mocks.setConn = vi.fn(); mocks.test = vi.fn(); mocks.loading = false; mocks.agents = [henry, margaret]; });

describe('the standing-permission sentence', () => {
  it('says who may post what, where, how many a day, and that it is logged', () => {
    expect(standingSentence({ first: 'Henry', channel: 'kdsoperations', max: 6, kinds: ['tracking_followup', 'announcement'] }))
      .toBe('Henry may post tracking follow-ups and announcements in #kdsoperations, up to 6 a day. Everything Henry posts is logged below.');
    expect(standingSentence({ first: 'Henry', channel: null, max: 3, kinds: ['announcement'] })).toBe('Henry may post announcements in the channel you choose, up to 3 a day. Everything Henry posts is logged below.');
    expect(standingSentence({ first: 'Henry', channel: 'x', max: 1, kinds: [] })).toContain('may post nothing');
  });
});

describe('Margaret\'s task follow-ups and the channel reads', () => {
  const hers = () => perm({ id: 'p2', agent_id: 'a-pm', allowed_kinds: ['task_followup'] });

  it('shows her permission in plain words, off, for task follow-ups only', () => {
    mocks.perms = [hers()];
    render(<StandingPermissions />);
    expect(screen.getByTestId('standing-sentence').textContent).toBe('Margaret may post task follow-ups in #kdsoperations, up to 6 a day. Everything Margaret posts is logged below.');
    expect((screen.getByLabelText('Allow Margaret to post in Cliq') as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText('Task follow-ups') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText('Announcements') as HTMLInputElement).checked).toBe(false);
  });

  it('saves the task follow-up kind when the owner switches her on', () => {
    mocks.perms = [hers()];
    render(<StandingPermissions />);
    fireEvent.click(screen.getByLabelText('Allow Margaret to post in Cliq'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(mocks.save.mock.calls[0][0]).toEqual({ agent: 'a-pm', connection: 'c-ops', enabled: true, max: 6, kinds: ['task_followup'] });
  });

  it('labels a task follow-up in the log and lists every channel read, with the reason for a refused or failed one', () => {
    mocks.perms = [hers()];
    mocks.log = [post({ id: 'l9', agent_id: 'a-pm', kind: 'task_followup', body: '@Sam Doe where does this task stand?' })];
    const now = new Date().toISOString();
    mocks.reads = [
      { id: 'r1', agent_id: 'a-pm', channel: 'kdsoperations', message_count: 4, status: 'ok', error: null, created_at: now },
      { id: 'r2', agent_id: 'a-pm', channel: 'kdsoperations', message_count: 0, status: 'refused', error: 'the owner must press Reconnect to Zoho', created_at: now },
      { id: 'r3', agent_id: 'a-pm', channel: 'kdsoperations', message_count: 0, status: 'failed', error: 'Zoho Cliq answered HTTP 500', created_at: now },
    ];
    render(<StandingPermissions />);
    expect(within(screen.getByRole('list', { name: /Last posts by/ })).getAllByRole('listitem')[0].textContent).toContain('task follow-up');
    const items = within(screen.getByRole('list', { name: /Times agents read the channel/ })).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0].textContent).toContain('Margaret read 4 messages in #kdsoperations');
    expect(items[1].textContent).toContain('was refused: the owner must press Reconnect to Zoho');
    expect(items[2].textContent).toContain('could not read #kdsoperations: Zoho Cliq answered HTTP 500');
  });

  it('says so when nothing was read', () => {
    render(<StandingPermissions />);
    expect(screen.getByText(/Nothing read yet/)).toBeTruthy();
  });
});

describe('StandingPermissions card', () => {
  it('ships prepared but off: the sentence, the channel and the cap are shown, the permission is not allowed, and nothing can be saved yet', () => {
    render(<StandingPermissions />);
    expect(screen.getByTestId('standing-sentence').textContent).toBe('Henry may post tracking follow-ups and announcements in #kdsoperations, up to 6 a day. Everything Henry posts is logged below.');
    expect((screen.getByLabelText('Allow Henry to post in Cliq') as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText(/Off: Henry cannot post anything/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /Switch everything off now/ }) as HTMLButtonElement).disabled).toBe(true);   // nothing is on
  });

  it('lists only channels that sign in with Zoho and have a channel', () => {
    render(<StandingPermissions />);
    const select = screen.getByLabelText(/^Zoho Cliq connection/) as HTMLSelectElement;
    const options = [...select.options].map((o) => o.textContent);
    expect(options).toContain('Zoho Cliq Operations (#kdsoperations)');
    expect(options.join(' ')).not.toContain('A webhook');
  });

  it('switching on saves the owner\'s choice: the channel, the daily cap and the kinds', () => {
    render(<StandingPermissions />);
    fireEvent.click(screen.getByLabelText('Allow Henry to post in Cliq'));
    fireEvent.change(screen.getByLabelText(/Most posts a day/), { target: { value: '4' } });
    fireEvent.click(screen.getByLabelText('Announcements'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(mocks.save.mock.calls[0][0]).toEqual({ agent: 'a-ops', connection: 'c-ops', enabled: true, max: 4, kinds: ['tracking_followup'] });
  });

  it('refuses a bad cap, no kind, or "on" with no channel, and says why', () => {
    mocks.perms = [perm({ connection_id: null })];
    render(<StandingPermissions />);
    fireEvent.click(screen.getByLabelText('Allow Henry to post in Cliq'));
    expect(screen.getByText('Choose the connection in part 1 first.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Most posts a day/), { target: { value: '25' } });
    expect(screen.getByText(/whole number from 1 to 20/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Most posts a day/), { target: { value: '0' } });
    expect(screen.getByText(/whole number from 1 to 20/)).toBeTruthy();
  });

  it('warns when the chosen connection is not connected', () => {
    mocks.conns = [{ ...channel, status: 'disconnected' }];
    render(<StandingPermissions />);
    expect(screen.getByTestId('connection-status').textContent).toBe('Not connected (disconnected)');
    expect(screen.getByRole('alert').textContent).toContain('not signed in');
    expect(screen.getByRole('alert').textContent).toContain('Reconnect to Zoho');
  });

  it('has a kill switch that works when something is on', () => {
    mocks.perms = [perm({ enabled: true })];
    render(<StandingPermissions />);
    expect(screen.getByText(/On: they may post as set below/)).toBeTruthy();
    const kill = screen.getByRole('button', { name: /Switch everything off now/ }) as HTMLButtonElement;
    expect(kill.disabled).toBe(false);
    fireEvent.click(kill);
    expect(mocks.kill).toHaveBeenCalledTimes(1);
  });

  it('shows the log: what was posted, who was named (and who had no Cliq id), what was refused and why', () => {
    mocks.log = [
      post({ id: 'l1' }),
      post({ id: 'l2', status: 'refused', error: 'no money amounts in a post', body: 'Salaries go out', tagged: [], kind: 'announcement' }),
      post({ id: 'l3', tagged: [{ person_id: 'y', name: 'Ann Lee', tagged: false }], status: 'failed', error: 'Zoho said no' }),
    ];
    render(<StandingPermissions />);
    const list = screen.getByRole('list', { name: /Last posts by/ });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0].textContent).toContain('Posted');
    expect(items[0].textContent).toContain('Named: Sam Doe');
    expect(items[1].textContent).toContain('Refused by the rules');
    expect(items[1].textContent).toContain('no money amounts in a post');
    expect(items[2].textContent).toContain('Ann Lee (no Cliq id: plain name)');
    expect(items[2].textContent).toContain('Zoho said no');
  });

  it('stays quiet for anyone who cannot see the permissions', () => {
    mocks.loading = true;
    const { container } = render(<StandingPermissions />);
    expect(container.textContent).toBe('');
  });

  it('says so when nothing is set up and nothing was posted', () => {
    mocks.perms = [];
    render(<StandingPermissions />);
    expect(screen.getByText(/No agent may post in Cliq yet/)).toBeTruthy();
  });
});

describe('the Cliq page: the connection, the team, and nothing for the owner', () => {
  it('says plainly that the owner\'s own alerts and approvals stay in KD Ops, and has no controls for them', () => {
    mocks.perms = [perm({ enabled: true })];
    render(<StandingPermissions />);
    expect(screen.getByTestId('alerts-stay-home').textContent).toBe('Your own alerts and approvals stay in KD Ops (the Command Center and the office). Cliq is only used by the team agents you allow below.');
    expect(ALERTS_STAY_HOME).toBe(screen.getByTestId('alerts-stay-home').textContent);
    const text = document.body.textContent ?? '';
    for (const gone of [/Cliq alerts/i, /direct message/i, /approve.*from Cliq/i, /reject/i, /Your alerts/i, /Which messages/i]) expect(gone.test(text)).toBe(false);
    // the only switches on the page are the team agents' and the kill switch
    expect(screen.getAllByRole('checkbox').map((c) => c.getAttribute('aria-label') ?? c.parentElement?.textContent).every((l) => /Allow Henry|follow-ups|Announcements/.test(l ?? ''))).toBe(true);
  });

  it('part 1 shows the connection, whether it is signed in, and who the posts come from', () => {
    render(<StandingPermissions />);
    expect(screen.getByTestId('connection-status').textContent).toBe('Connected');
    expect(screen.getByTestId('posts-as').textContent).toContain('Zoho Cliq Operations');
    expect(screen.getByTestId('posts-as').textContent).toContain('#kdsoperations');
    expect(screen.getByTestId('posts-as').textContent).toContain('Sent via KDOffice');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('part 1 points to Agent > Connections when the connection is signed out', () => {
    mocks.conns = [{ ...channel, status: 'disconnected' }];
    render(<StandingPermissions />);
    const link = screen.getByRole('link', { name: /Agent > Connections/ }) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/agent/connections');
  });

  it('choosing another connection saves it once for every agent', () => {
    const other: CliqConnection = { id: 'c-two', name: 'Hale', kind: 'cliq', status: 'connected', config: { mode: 'api', channel: 'kdsoperations' } };
    mocks.conns = [channel, other, webhook];
    render(<StandingPermissions />);
    const save = screen.getByRole('button', { name: 'Use this connection' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/^Zoho Cliq connection/), { target: { value: 'c-two' } });
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    expect(mocks.setConn.mock.calls[0][0]).toBe('c-two');
  });

  it('each agent card says the no-finance guarantee and shows the channel of the chosen connection', () => {
    mocks.perms = [perm(), perm({ id: 'p2', agent_id: 'a-pm', allowed_kinds: ['task_followup'] })];
    render(<StandingPermissions />);
    const guarantees = screen.getAllByTestId('no-finance');
    expect(guarantees).toHaveLength(2);
    expect(guarantees[0].textContent).toContain('Never money, payroll, invoices, bank details');
    expect(guarantees[0].textContent).toContain('the database refuses');
    expect(screen.getAllByText('#kdsoperations').length).toBeGreaterThanOrEqual(2);
  });

  it('the test post is only possible once the permission is on and saved, and goes to that agent', () => {
    render(<StandingPermissions />);
    const btn = () => screen.getByRole('button', { name: 'Send a test post' }) as HTMLButtonElement;
    expect(btn().disabled).toBe(true);                                             // off
    fireEvent.click(screen.getByLabelText('Allow Henry to post in Cliq'));
    expect(btn().disabled).toBe(true);                                             // switched on but not saved yet
  });

  it('a saved, enabled permission can send a test post', () => {
    mocks.perms = [perm({ enabled: true })];
    render(<StandingPermissions />);
    const btn = screen.getByRole('button', { name: 'Send a test post' }) as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    fireEvent.click(btn);
    expect(mocks.test).toHaveBeenCalledTimes(1);
    expect(mocks.test.mock.calls[0][0]).toBe('a-ops');
    expect(screen.getByText(/one clearly marked line from Henry/)).toBeTruthy();
    expect(screen.getByText(/At most 3 an hour/)).toBeTruthy();
  });

  it('the log of each card shows only that agent\'s posts', () => {
    mocks.perms = [perm(), perm({ id: 'p2', agent_id: 'a-pm', allowed_kinds: ['task_followup'] })];
    mocks.log = [post({ id: 'h1', body: 'from Henry' }), post({ id: 'm1', agent_id: 'a-pm', kind: 'task_followup', body: 'from Margaret' }), post({ id: 't1', kind: 'test', body: 'TEST POST: this only shows how a post from Crew looks here.' })];
    render(<StandingPermissions />);
    const henryItems = within(screen.getByRole('list', { name: 'Last posts by Henry' })).getAllByRole('listitem').map((l) => l.textContent);
    expect(henryItems).toHaveLength(2);
    expect(henryItems.join(' ')).not.toContain('from Margaret');
    expect(henryItems.join(' ')).toContain('test post');
    expect(within(screen.getByRole('list', { name: 'Last posts by Margaret' })).getAllByRole('listitem')).toHaveLength(1);
  });

  it('"Add an agent" offers only active agents without a permission, and adds them switched off', () => {
    mocks.perms = [perm()];
    render(<StandingPermissions />);
    const select = screen.getByLabelText('Add an agent') as HTMLSelectElement;
    const options = [...select.options].map((o) => o.textContent ?? '');
    expect(options.some((o) => o.startsWith('Margaret Doyle'))).toBe(true);
    expect(options.some((o) => o.startsWith('Henry Ashford'))).toBe(false);
    fireEvent.change(select, { target: { value: 'a-pm' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(mocks.save.mock.calls[0][0]).toEqual({ agent: 'a-pm', connection: 'c-ops', enabled: false, max: 3, kinds: ['announcement'] });
  });
});
