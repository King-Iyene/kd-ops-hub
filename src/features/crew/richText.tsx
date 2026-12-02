// Agent messages arrive as plain text. When an agent arranges one (a heading line, a list, a table of figures), show it arranged instead of as one grey paste.
// Safe by construction: only text nodes are ever produced, never HTML, and only a small set of shapes is recognised.
import { Fragment, type ReactNode } from 'react';

import { parseBlocks } from './richTextParse';

/** **bold** inside a line; everything else is literal text. */
function inline(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) => (p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>));
}

const looksNumeric = (s: string) => /^[-+(]?\s*(?:NGN|USD|₦|\$)?\s*[\d,]+(?:\.\d+)?\s*%?\)?$/i.test(s.trim());

/** The arranged body. The parent decides the font size and colour; this decides only the shape. */
export function RichBody({ text }: { text: string }) {
  const blocks = parseBlocks(text);
  return (
    <div className="space-y-2 [overflow-wrap:anywhere]" data-rich="true">
      {blocks.map((b, i) => {
        if (b.kind === 'h') return <p key={i} className="font-bold">{inline(b.text)}</p>;
        if (b.kind === 'p') return <p key={i} className="whitespace-pre-wrap">{b.lines.map((l, j) => <Fragment key={j}>{j ? '\n' : ''}{inline(l)}</Fragment>)}</p>;
        if (b.kind === 'ul') return <ul key={i} className="list-disc space-y-0.5 pl-5">{b.items.map((t, j) => <li key={j}>{inline(t)}</li>)}</ul>;
        if (b.kind === 'ol') return <ol key={i} className="list-decimal space-y-0.5 pl-5">{b.items.map((t, j) => <li key={j}>{inline(t)}</li>)}</ol>;
        return (
          <div key={i} className="max-w-full overflow-x-auto rounded-lg border border-border/70">
            <table className="w-full border-collapse text-[0.92em]">
              <thead className="bg-muted/60"><tr>{b.head.map((c, j) => <th key={j} className="px-2 py-1 text-left font-semibold">{inline(c)}</th>)}</tr></thead>
              <tbody>{b.rows.map((r, j) => <tr key={j} className="border-t border-border/60">{r.map((c, k) => <td key={k} className={looksNumeric(c) ? 'whitespace-nowrap px-2 py-1 text-right tabular-nums' : 'px-2 py-1 align-top'}>{inline(c)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
