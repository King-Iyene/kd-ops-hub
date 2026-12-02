// A message body that never hides behind hover or an inner scroll box: at most `lines` lines, and a visible "Show more" / "Show less" when there is more.
import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { RichBody } from '../richText';
import { hasStructure } from '../richTextParse';

/** Is this long enough to need clamping? A guess from the text, for before the box has been measured (and for tests, where nothing has a size). */
function looksLong(text: string, lines: number): boolean {
  return text.length > lines * 70 || text.split('\n').length > lines;
}

export function ClampedText({ text, lines = 5, className, textClassName, buttonClassName, expanded, onToggle }: {
  text: string;
  lines?: number;
  className?: string;
  textClassName?: string;
  buttonClassName?: string;
  /** controlled: let a parent expand several things at once */
  expanded?: boolean;
  onToggle?: () => void;
}) {
  const [own, setOwn] = useState(false);
  const open = expanded ?? own;
  const toggle = onToggle ?? (() => setOwn((v) => !v));
  const ref = useRef<HTMLParagraphElement>(null);
  const richRef = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  // an arranged message (headings, lists, a table of figures) is shown arranged; plain prose stays a plain paragraph
  const rich = hasStructure(text);
  // measured when clamped: the real answer for this width and font
  useLayoutEffect(() => {
    const el = rich ? richRef.current : ref.current;
    if (el && !open) setOverflows(el.scrollHeight > el.clientHeight + 1);
  }, [text, lines, open, rich]);
  const long = open || overflows || looksLong(text, lines);
  return (
    <div className={className}>
      {rich ? (
        <div ref={richRef} data-clamped={long && !open ? 'true' : 'false'} className={textClassName}
          style={long && !open ? { maxHeight: `${lines * 1.6}em`, overflow: 'hidden' } : undefined}><RichBody text={text} /></div>
      ) : (
        <p ref={ref} data-clamped={long && !open ? 'true' : 'false'} className={cn('whitespace-pre-wrap [overflow-wrap:anywhere]', textClassName)}
          style={long && !open ? { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: lines, overflow: 'hidden' } : undefined}>{text}</p>
      )}
      {long ? (
        <button type="button" onClick={toggle} aria-expanded={open} className={cn('hq-focus mt-1 inline-flex items-center gap-1 rounded text-xs font-semibold underline-offset-2 hover:underline', buttonClassName ?? 'text-primary')}>
          {open ? <><ChevronUp className="h-3 w-3" aria-hidden />Show less</> : <><ChevronDown className="h-3 w-3" aria-hidden />Show more</>}
        </button>
      ) : null}
    </div>
  );
}
