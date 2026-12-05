import { useEffect } from 'react';

/**
 * One look for every popup in the office: a refined typeface (Manrope, from Google Fonts), calm frosted surfaces, small
 * caps for labels. Put the class "ko" on a popup's outer element to get the typeface.
 */

/**
 * The Office look, in one static stylesheet (no runtime cost): KD brand colours (the Overlay look: black-green glass, bone text, orange accent, square corners).
 * Every Office popup is a Radix dialog carrying the class "ko", so the dialog selector below re-themes all of them at once:
 * it only swaps the colour variables, so the buttons, inputs and text inside follow without any per-component change.
 */
const KO_CSS = [
  '.ko,.ko *:not(canvas){font-family:\'Bahnschrift SemiLight\',\'Bahnschrift\',\'Segoe UI\',system-ui,sans-serif;letter-spacing:0}',
  '.ko .mono,.ko code{font-family:\'Cascadia Mono\',\'Lucida Console\',monospace}',
  '.ko h1,.ko h2,.ko h3,.ko [role="dialog"] h2{font-family:\'Palatino Linotype\',Palatino,Georgia,serif;font-weight:400;letter-spacing:.01em}',
  '.ko button,.ko [role="tab"],.ko [role="radio"],.ko label{font-family:\'Cascadia Mono\',\'Lucida Console\',monospace;letter-spacing:.04em}',
  '.ko[role="dialog"][data-state]{--background:150 20% 5%;--foreground:60 10% 90%;--card:150 14% 8%;--card-foreground:60 10% 90%;--popover:150 20% 5%;--popover-foreground:60 10% 90%;--muted:150 10% 13%;--muted-foreground:140 8% 62%;--border:60 8% 28%;--input:60 8% 28%;--ring:24 100% 62%;--primary:24 100% 62%;--primary-foreground:20 40% 8%;--secondary:150 10% 14%;--secondary-foreground:60 10% 90%;--accent:24 100% 62%;--accent-foreground:20 40% 8%;color-scheme:dark;color:hsl(var(--foreground));border:1px solid rgba(231,232,224,.28);border-top:2px solid #ff8a3d;border-radius:0;box-shadow:0 30px 80px -20px rgba(0,0,0,.9);background:rgba(8,12,10,.96);-webkit-backdrop-filter:blur(14px) saturate(1.2);backdrop-filter:blur(14px) saturate(1.2)}',
  '.ko[role="dialog"] *{--tw-ring-color:rgba(255,138,61,.5)}',
  '.ko button,.ko input,.ko select,.ko textarea,.ko [role="tab"],.ko [role="tablist"],.ko [role="radiogroup"],.ko [role="switch"]+*{border-radius:0!important}',
  '.ko [role="tablist"],.ko [role="radiogroup"]{background:rgba(231,232,224,.04)!important;border:1px solid rgba(231,232,224,.18)}',
  '.ko [data-state="active"],.ko [data-state="checked"][role="radio"],.ko [aria-checked="true"]:not([role="switch"]){background:#ff8a3d!important;color:#1a1008!important}',
  '.ko [role="switch"]{border-radius:0!important}.ko [role="switch"][data-state="checked"]{background:#ff8a3d!important}.ko [role="switch"] span{border-radius:0!important}',
  '.kd-card{background:rgba(8,12,10,.96);border-radius:0;border:1px solid rgba(231,232,224,.28);border-top:2px solid #ff8a3d;box-shadow:0 18px 44px -12px rgba(0,0,0,.8);font-family:\'Bahnschrift SemiLight\',\'Bahnschrift\',\'Segoe UI\',system-ui,sans-serif}',
  '.kd-card::before{content:none}',
  '.kd-chip{display:inline-flex;align-items:center;gap:.3rem;border-radius:0;padding:.12rem .55rem;font-size:11px;font-family:\'Cascadia Mono\',\'Lucida Console\',monospace;letter-spacing:.06em;text-transform:uppercase;background:none;color:#cfd3c9;box-shadow:inset 0 0 0 1px rgba(231,232,224,.3)}',
  '.kd-gold{background:#ff8a3d;color:#1a1008}',
  '.kd-rise{animation:kd-rise .38s cubic-bezier(.2,.7,.2,1) both;animation-delay:calc(var(--i,0)*45ms)}',
  '@keyframes kd-rise{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}',
  '@media (prefers-reduced-motion:reduce){.kd-rise{animation:none}}',
].join('');

export function useOfficeFont() {
  useEffect(() => {
    if (document.getElementById('ko-font')) return;
    const link = document.createElement('link');
    link.id = 'ko-font';
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap';
    document.head.appendChild(link);
    const style = document.createElement('style');
    style.id = 'ko-style';
    style.textContent = KO_CSS;
    document.head.appendChild(style);
  }, []);
}

/** A frosted floating surface (cards, menus). */
export const SURFACE = 'rounded-none border border-[rgba(231,232,224,0.28)] border-t-2 border-t-[#ff8a3d] bg-popover/95 text-popover-foreground shadow-[0_24px_60px_-18px_rgba(0,0,0,0.7)] ring-1 ring-black/30 backdrop-blur-2xl';

/** Small caps label. */
export const LABEL = 'text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground';

/** A quiet button, and the one that matters. */
export const BTN = 'inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-none px-3 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors disabled:cursor-not-allowed disabled:opacity-40';
export const BTN_QUIET = `${BTN} bg-white/[0.06] text-foreground hover:bg-white/[0.11]`;
export const BTN_MAIN = `${BTN} bg-primary text-primary-foreground shadow-sm hover:brightness-110`;
export const BTN_ICON = 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-none bg-white/[0.06] text-foreground transition-colors hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:opacity-40';
