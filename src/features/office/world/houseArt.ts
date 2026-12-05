// The roofs of the houses: pictures of 3D models (public/crew/houses/<zone id>.png, made by tools/houses). Nothing here draws; it only loads a picture the first time it is asked for.
// A missing picture is fine: the caller keeps drawing the plain roof.
const pics = new Map<string, { img: HTMLImageElement | null; failed: boolean }>();

/** The roof picture of a house once it has loaded, otherwise null. Cheap to call every frame. */
export function houseArt(id: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  const key = id.replace(/^house-/, '');
  let e = pics.get(key);
  if (!e) {
    const entry: { img: HTMLImageElement | null; failed: boolean } = { img: null, failed: false };
    const img = new Image();
    img.onload = () => { entry.img = img; };
    img.onerror = () => { entry.failed = true; };
    img.src = `/crew/houses/${key}.png`;
    pics.set(key, entry);
    e = entry;
  }
  return e.failed ? null : e.img;
}
