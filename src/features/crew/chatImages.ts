// Pictures in the chat with the executives: made small in the browser, saved in the private "crew-attachments" bucket, and named on the message.
import { supabase } from '@/lib/supabase';

export interface CrewAttachment { path: string; name: string; type: string; w?: number; h?: number }

export const MAX_PICTURES = 4;
/** The longest side after shrinking. Big enough to read a screenshot's small print, small enough to stay around 100 to 300 KB. */
export const MAX_SIDE = 1600;
const QUALITY = 0.85;

export const isPicture = (f: { type: string }) => /^image\/(jpeg|png|webp|gif)$/.test(f.type);

/** The size a picture is shrunk to: the longest side at most `max`, never enlarged, never zero. */
export function fitSize(w: number, h: number, max = MAX_SIDE): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h, 1));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** Shrinks a picture to a JPEG (white behind any transparency). If the browser cannot decode it, the original is sent as it is. */
export async function shrinkImage(file: File): Promise<{ blob: Blob; w: number; h: number; type: string }> {
  try {
    const bmp = await createImageBitmap(file);
    const { w, h } = fitSize(bmp.width, bmp.height);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', QUALITY));
    if (!blob) throw new Error('no blob');
    return { blob, w, h, type: 'image/jpeg' };
  } catch {
    return { blob: file, w: 0, h: 0, type: file.type };
  }
}

/** Uploads the pictures (shrunk first) into the person's own folder and returns what the message needs to name them. */
export async function uploadChatImages(files: File[]): Promise<CrewAttachment[]> {
  if (files.length === 0) return [];
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error('You are signed out: sign in again to send pictures.');
  const out: CrewAttachment[] = [];
  for (const f of files.slice(0, MAX_PICTURES)) {
    const s = await shrinkImage(f);
    if (s.blob.size > 5 * 1024 * 1024) throw new Error(`${f.name || 'A picture'} is too big even after shrinking (5 MB at most).`);
    const ext = s.type === 'image/jpeg' ? 'jpg' : s.type.split('/')[1] ?? 'jpg';
    const path = `${uid}/${crypto.randomUUID().replace(/-/g, '')}.${ext}`;
    const up = await supabase.storage.from('crew-attachments').upload(path, s.blob, { contentType: s.type });
    if (up.error) throw new Error(`The picture could not be uploaded: ${up.error.message}`);
    out.push({ path, name: (f.name || 'picture').slice(0, 120), type: s.type, w: s.w || undefined, h: s.h || undefined });
  }
  return out;
}
