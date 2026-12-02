import { describe, expect, it } from 'vitest';
import { buildLinkTopic, googleFileId, linkProblem, slugOf } from '../knowledgeLink';

const SHEET = 'https://docs.google.com/spreadsheets/d/1iuN5sYFVyBr1NYmBQ_bdAQy3iIXi7UKpaTLqmrDcelM/edit?gid=402521834#gid=402521834';

describe('googleFileId', () => {
  it('finds the id in Sheets, Docs, Drive file, folder and open?id links', () => {
    expect(googleFileId(SHEET)).toBe('1iuN5sYFVyBr1NYmBQ_bdAQy3iIXi7UKpaTLqmrDcelM');
    expect(googleFileId('https://docs.google.com/document/d/1abcDEFghij_klmnop/edit')).toBe('1abcDEFghij_klmnop');
    expect(googleFileId('https://drive.google.com/file/d/1KoQcnhY-3xXXQbHpkGkDTa3_NPj1SsaU/view?usp=drivesdk')).toBe('1KoQcnhY-3xXXQbHpkGkDTa3_NPj1SsaU');
    expect(googleFileId('https://drive.google.com/drive/folders/1cT3dT9DQcjporv1mSaYyad0izsdDirjG')).toBe('1cT3dT9DQcjporv1mSaYyad0izsdDirjG');
    expect(googleFileId('https://drive.google.com/open?id=1cT3dT9DQcjporv1mSaYyad0izsdDirjG')).toBe('1cT3dT9DQcjporv1mSaYyad0izsdDirjG');
  });
  it('returns null for a link that is not a Google file', () => {
    expect(googleFileId('https://example.com/page')).toBeNull();
  });
});

describe('slugOf', () => {
  it('makes a lower-case hyphen slug and drops accents and symbols', () => {
    expect(slugOf('  KDS Budget (May-Jul) 2026 ')).toBe('kds-budget-may-jul-2026');
    expect(slugOf('Café & Tax!')).toBe('cafe-tax');
  });
});

describe('linkProblem', () => {
  const ok = { url: SHEET, name: 'KDS budget', note: 'The May to July budget model', audience: 'finance' as const };
  it('accepts a good link', () => expect(linkProblem(ok)).toBeNull());
  it('asks for a full https link', () => {
    expect(linkProblem({ ...ok, url: 'docs.google.com/x' })).toMatch(/https/);
    expect(linkProblem({ ...ok, url: 'http://example.com/x' })).toMatch(/https/);
  });
  it('asks for a name and a reason', () => {
    expect(linkProblem({ ...ok, name: '  ' })).toMatch(/name/);
    expect(linkProblem({ ...ok, note: 'x' })).toMatch(/what it is/);
  });
});

describe('buildLinkTopic', () => {
  it('puts finance-only links under finance/links so only the finance team can open them', () => {
    const t = buildLinkTopic({ url: SHEET, name: 'KDS budget', note: 'The May to July budget model', audience: 'finance' });
    expect(t.topic).toBe('finance/links/kds-budget');
    expect(t.body).toContain('Type: Google Sheet');
    expect(t.body).toContain(`URL: ${SHEET}`);
    expect(t.body).toContain('Google file id: 1iuN5sYFVyBr1NYmBQ_bdAQy3iIXi7UKpaTLqmrDcelM');
    expect(t.body).toContain('read-only');
  });
  it('puts links for everyone under links/', () => {
    const t = buildLinkTopic({ url: 'https://example.com/guide', name: 'Style guide', note: 'How we write to clients', audience: 'everyone' });
    expect(t.topic).toBe('links/style-guide');
    expect(t.body).toContain('Type: Web page');
    expect(t.body).not.toContain('Google file id');
  });
  it('refuses an invalid link', () => {
    expect(() => buildLinkTopic({ url: 'nope', name: 'x', note: 'y', audience: 'everyone' })).toThrow();
  });
});
