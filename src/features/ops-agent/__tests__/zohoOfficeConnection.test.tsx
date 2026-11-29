import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { describeAction } from '@/features/crew/orgChart';
import { DocCreateView, isZohoWriterCreate } from '@/features/crew/components/DocCreateView';
import { CONNECTION_PRESETS } from '../connectionPresets';
import { isZohoApi, needsZohoSignIn } from '../zohoOAuth';
import { presetForConnection } from '../tabs/ToolIcon';
import type { AgentConnection } from '../agentDb';

const mocks = vi.hoisted(() => ({ slugs: ['ops_head', 'people_head', 'cfo'] as string[], save: vi.fn(), loading: false }));
vi.mock('@/features/crew/useCrew', () => ({
  useCrewAgents: () => ({ isLoading: false, data: [
    { id: '1', slug: 'ops_head', name: 'Henry Ashford', title: 'Head of Operations', active: true },
    { id: '2', slug: 'people_head', name: 'Margaret Doyle', title: 'Head of People', active: true },
    { id: '3', slug: 'cfo', name: 'Hale Stone', title: 'CFO', active: true },
    { id: '4', slug: 'finance_head', name: 'Charles Bennett', title: 'Head of Finance', active: true },
  ] }),
  useOfficeToolSlugs: () => ({ isLoading: mocks.loading, isError: false, data: mocks.slugs }),
  useSetOfficeToolSlugs: () => ({ mutate: mocks.save, isPending: false }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
import { OfficeAgents } from '../tabs/OfficeAgents';

const conn = (over: Partial<AgentConnection>): AgentConnection => ({ id: 'c1', kind: 'zoho_office', name: 'Zoho', status: 'disconnected', config: { mode: 'api', dc: 'com', client_id: '1000.X' }, vault_secret_names: [], ...over } as AgentConnection);

describe('the Zoho Sheet, Docs and Meeting connection', () => {
  it('is its own preset: Zoho API sign-in, no channel, the four permissions in plain words, and how to reuse the Cliq client', () => {
    const p = CONNECTION_PRESETS.find((x) => x.id === 'zoho-office')!;
    expect(p.name).toBe('Zoho Sheet, Docs and Meeting');
    expect(p.kind).toBe('zoho_office');
    expect(p.mode).toBe('api');
    expect(p.fields.map((f) => f.field)).toEqual(['dc', 'client_id', 'client_secret', 'grant_code', 'refresh_token']);
    const text = p.steps.join(' ');
    for (const scope of ['ZohoSheet.dataAPI.READ', 'ZohoWriter.documentEditor.ALL', 'ZohoMeeting.meeting.READ', 'ZohoMeeting.manageOrg.READ']) expect(text).toContain(scope);
    expect(text).toContain('same Client ID and Client Secret');
    expect(text).toContain('Authorized Redirect URI');
  });

  it('leaves the Cliq presets as they were', () => {
    const cliq = CONNECTION_PRESETS.find((x) => x.id === 'cliq-api')!;
    expect(cliq.fields.map((f) => f.field)).toEqual(['dc', 'client_id', 'client_secret', 'channel', 'grant_code', 'refresh_token']);
    expect(cliq.kind).toBe('cliq');
    expect(presetForConnection({ kind: 'cliq', config: { mode: 'api' } }).id).toBe('cliq-api');
    expect(presetForConnection({ kind: 'cliq', config: { mode: 'webhook' } }).id).toBe('cliq');
  });

  it('is found again from a saved connection and needs the Zoho sign-in until a refresh token is stored', () => {
    expect(presetForConnection({ kind: 'zoho_office', config: {} }).id).toBe('zoho-office');
    expect(needsZohoSignIn(conn({}))).toBe(true);
    expect(needsZohoSignIn(conn({ vault_secret_names: ['agent_conn_abc_refresh'] }))).toBe(false);
    expect(isZohoApi(conn({}))).toBe(true);
    // the Cliq rules are as before
    expect(needsZohoSignIn(conn({ kind: 'cliq', config: { mode: 'api' } as never }))).toBe(true);
    expect(needsZohoSignIn(conn({ kind: 'cliq', config: { mode: 'webhook' } as never }))).toBe(false);
    expect(isZohoApi(conn({ kind: 'slack', config: {} as never }))).toBe(false);
  });
});

describe('who may use it', () => {
  beforeEach(() => { mocks.slugs = ['ops_head', 'people_head', 'cfo']; mocks.save = vi.fn(); mocks.loading = false; });

  it('says who may use it, in first names, and that everyone else is refused', () => {
    render(<OfficeAgents />);
    expect(screen.getByTestId('office-agents-now').textContent).toContain('Who may use it: Henry, Margaret, Hale.');
    expect(screen.getByTestId('office-agents-now').textContent).toContain('this tool is for the operations and task team');
    expect((screen.getByLabelText('Allow Charles to use Zoho Sheet, Docs and Meeting') as HTMLInputElement).checked).toBe(false);
    expect((screen.getByRole('button', { name: 'Save who may use it' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('lets the owner add someone and saves the whole list', () => {
    render(<OfficeAgents />);
    fireEvent.click(screen.getByLabelText('Allow Charles to use Zoho Sheet, Docs and Meeting'));
    fireEvent.click(screen.getByLabelText('Allow Hale to use Zoho Sheet, Docs and Meeting'));
    fireEvent.click(screen.getByRole('button', { name: 'Save who may use it' }));
    expect([...mocks.save.mock.calls[0][0]].sort()).toEqual(['finance_head', 'ops_head', 'people_head']);
  });

  it('stays quiet for anyone who cannot see the list', () => {
    mocks.loading = true;
    const { container } = render(<OfficeAgents />);
    expect(container.textContent).toBe('');
  });
});

describe('approving a new Zoho Writer document', () => {
  const lines = Array.from({ length: 45 }, (_, i) => `Line ${i + 1}`).join('\n');
  const p = { action: 'drive.create', payload: { provider: 'zoho_writer', title: 'Weekly ops notes', folder_id: 'fold1234abcd', content: lines } };

  it('is named plainly', () => {
    expect(describeAction('drive.create', p.payload)).toBe('Create a Zoho Writer document');
    expect(describeAction('drive.create', { provider: 'google_drive' })).toBe('Create a file in Google Drive');
    expect(describeAction('drive.create')).toBe('Create a file in Google Drive');
  });

  it('shows the title, the folder and the first 30 lines, with a way to see all of it', () => {
    render(<DocCreateView proposal={p} />);
    expect(screen.getByTestId('doc-title').textContent).toBe('Weekly ops notes');
    expect(screen.getByTestId('doc-folder').textContent).toContain('fold1234abcd');
    const preview = screen.getByTestId('doc-preview');
    expect(preview.textContent).toContain('Line 30');
    expect(preview.textContent).not.toContain('Line 31');
    fireEvent.click(screen.getByRole('button', { name: 'Show all 45 lines' }));
    expect(screen.getByTestId('doc-preview').textContent).toContain('Line 45');
    expect(screen.getByRole('button', { name: 'Show less' })).toBeTruthy();
  });

  it('says so when there is no folder, and shows nothing for other Drive actions', () => {
    render(<DocCreateView proposal={{ action: 'drive.create', payload: { provider: 'zoho_writer', title: 'T', content: 'x' } }} />);
    expect(screen.getByTestId('doc-folder').textContent).toContain('no folder given');
    expect(isZohoWriterCreate({ action: 'drive.create', payload: { provider: 'google_drive' } })).toBe(false);
    expect(isZohoWriterCreate({ action: 'drive.update', payload: { provider: 'zoho_writer' } })).toBe(false);
    const { container } = render(<DocCreateView proposal={{ action: 'drive.create', payload: { provider: 'google_drive', title: 'T', content: 'x' } }} />);
    expect(container.textContent).toBe('');
  });
});
