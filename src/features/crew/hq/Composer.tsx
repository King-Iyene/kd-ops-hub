// The one typing box of Crew HQ: it grows as you write (like a chat app), Enter sends, Shift+Enter is a new line,
// and pictures can be attached (button, paste or drop). Pictures show as small thumbnails so they take little room.
import { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ImagePlus, Send, X } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { MAX_PICTURES, isPicture, type CrewAttachment } from '../chatImages';
import { enterToSend } from '../enterToSend';
import { Btn } from './ui';

const MAX_PX = 240;   // the box stops growing here and scrolls

/** A textarea that grows with what is typed, up to a limit. A drop-in for Textarea. */
export const AutoTextarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { maxPx?: number }>(({ className, maxPx = MAX_PX, value, ...props }, ref) => {
  const inner = useRef<HTMLTextAreaElement | null>(null);
  const fit = useCallback(() => {
    const el = inner.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, maxPx)}px`;
    el.style.overflowY = el.scrollHeight > maxPx ? 'auto' : 'hidden';
  }, [maxPx]);
  useLayoutEffect(fit, [fit, value]);
  return (
    <textarea
      {...props}
      value={value}
      ref={(el) => { inner.current = el; if (typeof ref === 'function') ref(el); else if (ref) ref.current = el; }}
      className={cn('flex min-h-10 w-full resize-none rounded-lg border border-input bg-background px-3 py-2.5 text-sm leading-relaxed placeholder:text-muted-foreground/60 transition-[border-color,box-shadow] duration-150 focus-visible:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-45', className)}
    />
  );
});
AutoTextarea.displayName = 'AutoTextarea';

export function Composer({ value, onChange, onSubmit, placeholder, ariaLabel, sending, autoFocus, pictures = true, className, leading, onEscape, hint = true, sendLabel = 'Send', blockSend = false }: {
  value: string;
  onChange: (v: string) => void;
  /** Called with the text in the box and any pictures; call `done` once the message is sent so the box empties its pictures. */
  onSubmit: (files: File[], done: () => void) => void;
  placeholder?: string;
  ariaLabel: string;
  sending?: boolean;
  autoFocus?: boolean;
  pictures?: boolean;
  className?: string;
  /** Something that belongs at the left of the toolbar, for example who the message is for. */
  leading?: ReactNode;
  onEscape?: () => void;
  hint?: boolean;
  sendLabel?: string;
  /** keeps Send off for a reason the box cannot know (for example nobody is tagged yet) */
  blockSend?: boolean;
}) {
  const [files, setFiles] = useState<{ file: File; url: string }[]>([]);
  const [over, setOver] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const canSend = (value.trim().length > 0 || files.length > 0) && !sending && !blockSend;
  useEffect(() => () => files.forEach((f) => URL.revokeObjectURL(f.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const add = (list: FileList | File[] | null | undefined) => {
    if (!pictures || !list) return;
    const ok = Array.from(list).filter(isPicture);
    if (ok.length === 0) return;
    setFiles((cur) => [...cur, ...ok.map((file) => ({ file, url: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '' }))].slice(0, MAX_PICTURES));
  };
  const remove = (i: number) => setFiles((cur) => { URL.revokeObjectURL?.(cur[i]?.url ?? ''); return cur.filter((_, j) => j !== i); });
  const go = () => {
    if (!canSend) return;
    onSubmit(files.map((f) => f.file), () => { files.forEach((f) => URL.revokeObjectURL?.(f.url)); setFiles([]); });
  };

  return (
    <div
      className={cn('hq-composer rounded-xl border border-input bg-background transition-[border-color,box-shadow] focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/20', over && 'border-primary ring-2 ring-primary/30', className)}
      onDragOver={pictures ? (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } } : undefined}
      onDragLeave={() => setOver(false)}
      onDrop={pictures ? (e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); } : undefined}
    >
      {files.length > 0 ? (
        <ul className="flex flex-wrap gap-2 px-3 pt-3" aria-label="Pictures to send">
          {files.map((f, i) => (
            <li key={f.url || i} className="group relative h-14 w-14 overflow-hidden rounded-lg border border-border bg-muted">
              {f.url ? <img src={f.url} alt={f.file.name || 'picture'} className="h-full w-full object-cover" /> : null}
              <button type="button" onClick={() => remove(i)} aria-label={`Remove ${f.file.name || 'picture'}`} className="hq-focus absolute right-0.5 top-0.5 rounded-full bg-black/70 p-0.5 text-white"><X className="h-3 w-3" /></button>
            </li>
          ))}
        </ul>
      ) : null}
      <AutoTextarea
        aria-label={ariaLabel} value={value} autoFocus={autoFocus} placeholder={placeholder} rows={1}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { enterToSend(go)(e); if (e.key === 'Escape') onEscape?.(); }}
        onPaste={pictures ? (e) => { const imgs = Array.from(e.clipboardData?.files ?? []).filter(isPicture); if (imgs.length) { e.preventDefault(); add(imgs); } } : undefined}
        className="border-0 bg-transparent shadow-none focus-visible:ring-0"
      />
      <div className="flex flex-wrap items-center gap-2 px-2 pb-2">
        {pictures ? (
          <>
            <input ref={pick} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} aria-label="Attach pictures" />
            <button type="button" onClick={() => pick.current?.click()} disabled={files.length >= MAX_PICTURES} aria-label="Attach a picture" title="Attach a picture (or paste or drop one)" className="hq-focus inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"><ImagePlus className="h-4 w-4" /></button>
          </>
        ) : null}
        {leading}
        <span className="min-w-0 flex-1 truncate text-right text-[11px] text-muted-foreground">{hint ? 'Enter sends · Shift+Enter new line' : ''}</span>
        <Btn tone="go" onClick={go} disabled={!canSend} aria-label={sendLabel} className="min-h-8 px-3 py-1"><Send className="h-4 w-4" />{sendLabel}</Btn>
      </div>
    </div>
  );
}

/** A short-lived link to a saved picture (kept for most of an hour, so scrolling does not ask again). */
function usePictureUrl(path: string) {
  return useQuery({
    queryKey: ['crew', 'picture', path], staleTime: 50 * 60_000, retry: 1,
    queryFn: async () => { const { data, error } = await supabase.storage.from('crew-attachments').createSignedUrl(path, 3600); if (error) throw error; return data.signedUrl; },
  });
}

function Thumb({ a }: { a: CrewAttachment }) {
  const { data: url } = usePictureUrl(a.path);
  const [big, setBig] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setBig(true)} disabled={!url} aria-label={`Open ${a.name}`} className="hq-focus h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-border bg-muted">
        {url ? <img src={url} alt={a.name} loading="lazy" className="h-full w-full object-cover" /> : null}
      </button>
      {big && url ? (
        <Dialog open onOpenChange={setBig}>
          <DialogContent className="max-w-[92vw] border-border bg-card p-2 sm:max-w-3xl">
            <DialogTitle className="sr-only">{a.name}</DialogTitle>
            <img src={url} alt={a.name} className="max-h-[80vh] w-full rounded-lg object-contain" />
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

/** The pictures on a message, as small thumbnails you can open. Nothing shows when there are none. */
export function AttachmentThumbs({ items, className }: { items?: CrewAttachment[] | null; className?: string }) {
  if (!items || items.length === 0) return null;
  return <div className={cn('mt-1.5 flex flex-wrap gap-1.5', className)}>{items.map((a) => <Thumb key={a.path} a={a} />)}</div>;
}
