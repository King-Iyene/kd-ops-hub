// The shape-finding half of the arranged message renderer: pure text in, blocks out. Kept apart from the components so it can be tested and reused.

export type Block =
  | { kind: 'p'; lines: string[] }
  | { kind: 'h'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] };

const BULLET = /^\s*(?:[-*•])\s+(.*)$/;
const NUMBERED = /^\s*\d{1,2}[.)]\s+(.*)$/;
const HEADING = /^\s*#{1,3}\s+(.*)$/;
const BOLD_LINE = /^\s*\*\*([^*]+)\*\*:?\s*$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

const cells = (line: string): string[] => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

/** Does this text carry any arrangement worth rendering? Plain prose stays plain. */
export function hasStructure(text: string): boolean {
  const lines = text.split('\n');
  return lines.some((l) => BULLET.test(l) || NUMBERED.test(l) || HEADING.test(l) || BOLD_LINE.test(l) || TABLE_ROW.test(l));
}

/** Split text into blocks. Pure and total: anything it does not recognise becomes a paragraph. */
export function parseBlocks(text: string): Block[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out: Block[] = [];
  let i = 0;
  const para: string[] = [];
  const flush = () => { if (para.length) { out.push({ kind: 'p', lines: para.splice(0) }); } };
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { flush(); i++; continue; }
    // a table: at least a header row and a rule row (|---|---|), then any rows after
    if (TABLE_ROW.test(line) && i + 1 < lines.length && TABLE_RULE.test(lines[i + 1])) {
      flush();
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && TABLE_ROW.test(lines[i])) { rows.push(cells(lines[i])); i++; }
      out.push({ kind: 'table', head, rows });
      continue;
    }
    const h = HEADING.exec(line) ?? BOLD_LINE.exec(line);
    if (h) { flush(); out.push({ kind: 'h', text: h[1].trim() }); i++; continue; }
    if (BULLET.test(line)) {
      flush();
      const items: string[] = [];
      while (i < lines.length && BULLET.test(lines[i])) { items.push(BULLET.exec(lines[i])![1]); i++; }
      out.push({ kind: 'ul', items });
      continue;
    }
    if (NUMBERED.test(line)) {
      flush();
      const items: string[] = [];
      while (i < lines.length && NUMBERED.test(lines[i])) { items.push(NUMBERED.exec(lines[i])![1]); i++; }
      out.push({ kind: 'ol', items });
      continue;
    }
    para.push(line);
    i++;
  }
  flush();
  return out;
}
