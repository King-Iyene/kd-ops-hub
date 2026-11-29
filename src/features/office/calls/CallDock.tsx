import { ChevronLeft, ChevronRight, Maximize2, MessageSquare, Hand, Circle, DoorOpen, Headphones, LayoutGrid, Lock, Smile, LockOpen, LogOut, Mic, MicOff, MonitorOff, MonitorUp, Square, Video, VideoOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Tile } from './useCalls';
import { EmojiPicker } from '../EmojiPicker';
import { DeviceMenu } from './DeviceMenu';
import { useEmoteBar } from '../emoji';

interface Props {
  joined: boolean;
  busy: boolean;
  error: string | null;
  micOn: boolean;
  camOn: boolean;
  sharing: boolean;
  onShare: () => void;
  /** what I am sharing and who can see it (shown as a bar while I share) */
  shareBar?: { headline: string; detail: string; preview?: MediaStream | null } | null;
  /** open a shared screen large (the meeting card) */
  onOpenScreen?: () => void;
  /** somebody I could watch is sharing but I have not joined voice yet */
  watchHint?: { names: string; onJoin: () => void } | null;
  onMeeting: () => void;
  /** the chat button: how many messages are waiting, and open it */
  chatUnread: number;
  onChat: () => void;
  /** microphone, speaker and camera choices */
  devices: React.ComponentProps<typeof DeviceMenu>;
  /** send an emoji reaction */
  onEmote: (e: string) => void;
  /** ids of people talking now ('' is me), and my name, for the video tray */
  /** size of the video tiles: 0 small, 1 medium, 2 large */
  tiles: Tile[];
  /** name of the meeting room I am standing in, or null in the open */
  roomName: string | null;
  onJoin: () => void;
  onLeave: () => void;
  onMic: () => void;
  onCam: () => void;
  /** recording: allowed to record, am recording, seconds so far, and a notice when anyone in my room is recording */
  canRecord: boolean;
  recording: boolean;
  recSeconds: number;
  recNotice: string | null;
  recError: string | null;
  unsent: { name: string; blob: Blob }[];
  onRecord: () => void;
  onStopRecord: () => void;
  onDismissUnsent: () => void;
  /** locking: is my meeting room locked, who is knocking, and what I can do about it */
  roomLocked: boolean;
  knocks: { id: string; name: string; room: string }[];
  onToggleLock: () => void;
  onLetIn: (k: { id: string; room: string }) => void;
  onDismissKnock: (id: string) => void;
  /** the profile card shown at the left of the bar */
  leading?: React.ReactNode;
}

function clock(s: number): string {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** What I am sharing, small, so I can see which window or tab it is (not shown for a whole screen: it would show itself inside itself). */
function SharePreview({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (v) { v.srcObject = stream; void v.play().catch(() => undefined); }
  }, [stream]);
  return <video ref={ref} muted playsInline aria-label="What you are sharing" className="h-10 w-16 shrink-0 rounded border border-white/40 bg-black object-cover" />;
}

/** A shared screen, shown small at the corner; click to open it large in the meeting card. */
function ScreenTile({ tile, onOpen }: { tile: Tile; onOpen?: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (v) { v.srcObject = tile.stream; void v.play().catch(() => undefined); }
  }, [tile.stream]);
  return (
    <button type="button" onClick={onOpen} aria-label={`Open ${tile.name} large`} title="Open it large" className="group relative h-40 w-64 overflow-hidden rounded-lg border border-border bg-slate-900 shadow-lg">
      <video ref={ref} muted playsInline className="h-full w-full object-contain" />
      <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-2 py-0.5 text-left text-[11px] text-white">{tile.name}</span>
      <span className="absolute right-1.5 top-1.5 rounded bg-black/60 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"><Maximize2 className="h-3.5 w-3.5" /></span>
    </button>
  );
}

/** A person in the video tray: their picture (or an initial), a green frame while they talk, mute, click for the big view. */
/** One small icon button. */
function Btn({ on, ok, danger, label, onClick, disabled, children, emojiToggle }: { on?: boolean; ok?: boolean; danger?: boolean; label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode; emojiToggle?: boolean }) {
  const tone = danger ? 'bg-red-600 text-white hover:bg-red-700' : ok ? 'bg-emerald-500/20 text-emerald-600 ring-1 ring-emerald-500/50 hover:bg-emerald-500/30 dark:text-emerald-400' : on ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'text-foreground hover:bg-muted';
  return (
    <button type="button" {...(emojiToggle ? { 'data-emoji-toggle': true } : {})} onClick={onClick} disabled={disabled} aria-label={label} title={label} className={`flex h-8 min-w-8 items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors disabled:opacity-50 ${tone}`}>
      {children}
    </button>
  );
}

/**
 * The bottom bar: lock, microphone, camera, share, record and leave, all small and together.
 * Cameras show as bubbles above people on the map; this keeps the people you can hear (with a mute each) and shared screens.
 */
export function CallDock({
  joined, busy, error, micOn, camOn, sharing, shareBar, onOpenScreen, watchHint, devices, chatUnread, onChat, onShare, onMeeting, onEmote, tiles, roomName, onJoin, onLeave, onMic, onCam,
  canRecord, recording, recSeconds, recNotice, recError, unsent, onRecord, onStopRecord, onDismissUnsent,
  roomLocked, knocks, onToggleLock, onLetIn, onDismissKnock, leading,
}: Props) {
  const [emoOpen, setEmoOpen] = useState(false);
  // fold the bar down to just you, the mic and the camera
  const [folded, setFolded] = useState(() => { try { return localStorage.getItem('kd:office:bar-folded') === '1'; } catch { return false; } });
  const fold = (v: boolean) => { setFolded(v); setEmoOpen(false); try { localStorage.setItem('kd:office:bar-folded', v ? '1' : '0'); } catch { /* not saved */ } };
  const bar = useEmoteBar();
  const react = (e: string) => { bar.bump(e); onEmote(e); };
  // H raises your hand
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement | null;
      if (ev.key.toLowerCase() !== 'h' || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      react('✋');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onEmote]);
  const screens = tiles.filter((t) => t.screen);
  const people = tiles.filter((t) => !t.screen);
  return (
    <>
      {joined && screens.length > 0 && (
        <div className="absolute right-3 top-3 flex max-h-[75%] flex-col items-end gap-1.5 overflow-y-auto">
          {screens.map((t) => <ScreenTile key={t.id} tile={t} onOpen={onOpenScreen} />)}
        </div>
      )}
      {joined && sharing && shareBar && (
        <div role="status" className="pointer-events-auto absolute left-1/2 top-3 z-30 flex max-w-[92%] -translate-x-1/2 items-center gap-3 rounded-xl border border-emerald-500/50 bg-emerald-600 px-3 py-2 text-white shadow-lg">
          {shareBar.preview ? <SharePreview stream={shareBar.preview} /> : <MonitorUp className="h-5 w-5 shrink-0" />}
          <span className="min-w-0 text-xs leading-tight"><strong className="block text-sm">{shareBar.headline}</strong><span className="block truncate opacity-90">{shareBar.detail}</span></span>
          <button type="button" onClick={onShare} className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-white/90">Stop sharing</button>
        </div>
      )}
      {!joined && watchHint && (
        <div role="status" className="pointer-events-auto absolute left-1/2 top-3 z-30 flex max-w-[92%] -translate-x-1/2 items-center gap-3 rounded-xl border border-border bg-background px-3 py-2 text-xs shadow-lg">
          <MonitorUp className="h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0"><strong>{watchHint.names}</strong> {watchHint.names.includes(' and ') || watchHint.names.includes(',') ? 'are' : 'is'} sharing a screen. Join voice to watch.</span>
          <button type="button" onClick={watchHint.onJoin} className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90">Join and watch</button>
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-2 flex flex-col items-center gap-1 px-3">
        {error && <p className="pointer-events-auto rounded-md bg-destructive px-2.5 py-0.5 text-[11px] text-destructive-foreground shadow">{error}</p>}
        {knocks.map((k) => (
          <div key={k.id} className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] shadow-lg">
            <DoorOpen className="h-3.5 w-3.5 text-primary" />
            <span><strong>{k.name}</strong> is knocking</span>
            <button type="button" className="rounded bg-primary px-1.5 py-0.5 font-medium text-primary-foreground" onClick={() => onLetIn(k)}>Let in</button>
            <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => onDismissKnock(k.id)} aria-label="Ignore">✕</button>
          </div>
        ))}
        {recNotice && (
          <p className="pointer-events-auto flex items-center gap-1.5 rounded-md bg-red-600 px-2.5 py-0.5 text-[11px] font-medium text-white shadow">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />{recNotice}
          </p>
        )}
        {recError && (
          <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-md bg-destructive px-2.5 py-0.5 text-[11px] text-destructive-foreground shadow">
            <span>{recError}</span>
            {unsent.map((u) => <button key={u.name} type="button" className="underline" onClick={() => downloadBlob(u.name, u.blob)}>Download {u.name}</button>)}
            <button type="button" className="opacity-80" onClick={onDismissUnsent} aria-label="Dismiss">✕</button>
          </div>
        )}
        {emoOpen && <EmojiPicker quick={bar.quick} freq={bar.freq} onPick={react} onQuick={bar.setQuick} onClose={() => setEmoOpen(false)} />}
        <div className="pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-2xl border border-white/15 bg-slate-900/45 p-1 text-white shadow-[0_10px_40px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] backdrop-blur-2xl backdrop-saturate-150 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {leading && (
            <>
              {leading}
              <span className="mx-0.5 h-5 w-px bg-border" />
            </>
          )}
          {!folded && roomName && (
            <>
              <Btn on={roomLocked} label={roomLocked ? 'Unlock the room' : 'Lock the room so nobody else can walk in'} onClick={onToggleLock}>
                {roomLocked ? <Lock className="h-4 w-4" /> : <LockOpen className="h-4 w-4" />}
              </Btn>
              <span className="mx-0.5 h-5 w-px bg-border" />
            </>
          )}
          {!folded && <>
          <Btn label={chatUnread > 0 ? `Chat (${chatUnread} unread)` : 'Chat'} onClick={onChat}>
            <span className="relative flex">
              <MessageSquare className="h-4 w-4" />
              {chatUnread > 0 && <span className="absolute -right-2.5 -top-2 min-w-4 rounded-full bg-red-500 px-1 text-center text-[9px] font-bold leading-4 text-white">{chatUnread > 9 ? '9+' : chatUnread}</span>}
            </span>
          </Btn>
          <Btn label="More emotes" emojiToggle onClick={() => setEmoOpen((o) => !o)} on={emoOpen}><Smile className="h-4 w-4" /></Btn>
          {bar.quick.map((e) => (
            <button key={e} type="button" title={`React ${e}`} aria-label={`React ${e}`} onClick={() => react(e)} className="flex h-8 w-8 items-center justify-center rounded-lg text-lg transition-transform hover:scale-125 hover:bg-muted">{e}</button>
          ))}
          <Btn label="Raise hand (H)" onClick={() => react('✋')}><Hand className="h-4 w-4" /></Btn>
          </>}
          {!joined ? (
            <Btn label="Join voice and video" onClick={onJoin} disabled={busy}><Headphones className="h-4 w-4" />{busy ? 'Starting…' : 'Join voice'}</Btn>
          ) : (
            <>
              <Btn ok={micOn} danger={!micOn} label={micOn ? 'Microphone is ON: click to mute' : 'Microphone is OFF: click to turn on'} onClick={onMic}>{micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}</Btn>
              <Btn ok={camOn} danger={!camOn} label={camOn ? 'Camera is ON: click to turn off' : 'Camera is OFF: click to turn on'} onClick={onCam}>{camOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}</Btn>
              {!folded && <>
              <Btn on={sharing} label={sharing ? 'Stop sharing your screen' : 'Share your screen, a window or a tab'} onClick={onShare}>{sharing ? <MonitorOff className="h-4 w-4" /> : <MonitorUp className="h-4 w-4" />}</Btn>
              <Btn label="Meeting view: everyone large, like a meeting" onClick={onMeeting}><LayoutGrid className="h-4 w-4" /></Btn>
              {canRecord && roomName && (
                recording
                  ? <Btn danger label="Stop recording" onClick={onStopRecord}><Square className="h-3 w-3 fill-current" />{clock(recSeconds)}</Btn>
                  : <Btn label="Record this meeting (everyone in the room is told)" onClick={onRecord}><Circle className="h-3.5 w-3.5 fill-red-500 text-red-500" /></Btn>
              )}
              <span className="mx-0.5 h-5 w-px bg-border" />
              <DeviceMenu {...devices} />
              <Btn label="Leave voice" onClick={onLeave}><LogOut className="h-4 w-4" /></Btn>
              </>}
            </>
          )}
          <span className="mx-0.5 h-5 w-px bg-border" />
          <Btn label={folded ? 'Show all controls' : 'Fold the bar down'} onClick={() => fold(!folded)}>{folded ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</Btn>
        </div>
      </div>
    </>
  );
}
