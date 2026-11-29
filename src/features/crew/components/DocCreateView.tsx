import { useState } from 'react';

const PREVIEW_LINES = 30;

/** Text clamped to its first lines, with a button to see all of it. */
export function ClampedText({ text, lines = PREVIEW_LINES }: { text: string; lines?: number }) {
  const [all, setAll] = useState(false);
  const rows = text.split('\n');
  const long = rows.length > lines;
  return (
    <div>
      <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-xs" data-testid="doc-preview">{all || !long ? text : rows.slice(0, lines).join('\n')}</pre>
      {long ? (
        <button type="button" className="mt-1 text-xs text-muted-foreground underline" onClick={() => setAll((v) => !v)}>
          {all ? 'Show less' : `Show all ${rows.length} lines`}
        </button>
      ) : null}
    </div>
  );
}

export const isZohoWriterCreate = (p: { action: string; payload: Record<string, unknown> }) => p.action === 'drive.create' && p.payload?.provider === 'zoho_writer';

/** What approving a new Zoho Writer document does: its title, where it goes, and the start of its text. Nothing is changed or deleted, a new document is made. */
export function DocCreateView({ proposal }: { proposal: { action: string; payload: Record<string, unknown> } }) {
  if (!isZohoWriterCreate(proposal)) return null;
  const title = typeof proposal.payload.title === 'string' ? proposal.payload.title : '';
  const folder = typeof proposal.payload.folder_id === 'string' && proposal.payload.folder_id ? proposal.payload.folder_id : null;
  const content = typeof proposal.payload.content === 'string' ? proposal.payload.content : '';
  return (
    <div className="mt-2 space-y-2 rounded-md border p-3 text-xs" data-testid="doc-create-view">
      <div className="font-medium">A new Zoho Writer document will be created (nothing existing is changed)</div>
      <dl className="grid grid-cols-[6rem_1fr] gap-y-1">
        <dt className="text-muted-foreground">Title</dt><dd className="font-medium" data-testid="doc-title">{title || '(no title)'}</dd>
        <dt className="text-muted-foreground">Folder</dt><dd data-testid="doc-folder">{folder ? `WorkDrive folder ${folder}` : 'Your default Writer location (no folder given)'}</dd>
        <dt className="text-muted-foreground">Text</dt><dd>{content.length.toLocaleString()} characters</dd>
      </dl>
      <ClampedText text={content} />
    </div>
  );
}
