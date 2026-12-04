// The daily rhythm of the AI executives: when they eat, when they take a coffee break, when they sleep, and what the weather changes.
//
// Pure rules (no canvas, no network, no tokens). Everything is worked out from the clock of the office and a fixed trait of each agent (its id),
// so every browser that looks at the office sees the same people doing the same thing at the same time.

export interface OfficeClock {
  /** hour of the day, 0 to 23 */
  h: number;
  /** minute, 0 to 59 */
  m: number;
  /** whole days since 1970 in the office's own zone: tells yesterday's lunch from today's */
  day: number;
}

export type MealId = 'breakfast' | 'lunch' | 'snack';
export interface Meal {
  id: MealId;
  /** the window in which people go to eat, hours of the day (decimal) */
  from: number; to: number;
  /** how long one meal takes, real seconds [min, max] */
  eat: [number, number];
}

/** Breakfast, lunch and an afternoon snack. Each person starts at their own time inside the window, so the canteen is never one big queue. */
export const MEALS: readonly Meal[] = [
  { id: 'breakfast', from: 7.5, to: 9.5, eat: [50, 85] },
  { id: 'lunch', from: 12, to: 14, eat: [90, 140] },
  { id: 'snack', from: 15.5, to: 16.75, eat: [35, 60] },
];

/** Coffee-and-chat rushes: mid-morning and mid-afternoon, when small groups gather at the coffee machine and the water cooler. */
export const COFFEE_RUSHES: readonly [number, number][] = [[10, 11.25], [14.5, 15.5]];

/** Night: nobody is at work, the quiet ones doze off. Hours of the day. */
export const NIGHT = { from: 22, to: 5 } as const;

const hours = (c: OfficeClock): number => c.h + c.m / 60;

export function idHash(id: string): number {
  let h = 11;
  for (let i = 0; i < id.length; i++) h = (h * 37 + id.charCodeAt(i)) >>> 0;
  return h;
}

/** The meal whose window we are in (whoever you are), or null. */
export function mealWindow(c: OfficeClock): Meal | null {
  const t = hours(c);
  return MEALS.find((m) => t >= m.from && t < m.to) ?? null;
}

/** When this person goes to eat: a fixed point of the window, spread over its first three quarters so everyone is done well before it ends. */
export function mealStart(id: string, meal: Meal): number {
  const spread = (meal.to - meal.from) * 0.75;
  return meal.from + ((idHash(id + meal.id) % 1000) / 1000) * spread;
}

/** The meal this person should go and eat now, with a key that is different every day (so each meal is eaten once a day), or null. */
export function dueMeal(id: string, c: OfficeClock): { meal: Meal; key: string } | null {
  const meal = mealWindow(c);
  if (!meal || hours(c) < mealStart(id, meal)) return null;
  return { meal, key: `${c.day}:${meal.id}` };
}

export function isNight(c: OfficeClock): boolean {
  const t = hours(c);
  return t >= NIGHT.from || t < NIGHT.to;
}

export function isCoffeeRush(c: OfficeClock): boolean {
  const t = hours(c);
  return COFFEE_RUSHES.some(([a, b]) => t >= a && t < b);
}

/** The kinds of short break, and how much each is wanted, for the time of day and the weather. */
export type BreakKind = 'coffee' | 'cooler' | 'toilet' | 'lounge' | 'window';
export function breakWeights(c: OfficeClock | undefined, raining: boolean): Record<BreakKind, number> {
  if (c && isCoffeeRush(c)) return { coffee: 0.38, cooler: 0.3, toilet: 0.1, lounge: 0.07, window: 0.15 };
  if (raining) return { coffee: 0.28, cooler: 0.12, toilet: 0.12, lounge: 0.16, window: 0.32 };   // rain: nobody goes out, and they watch it from the window
  return { coffee: 0.28, cooler: 0.14, toilet: 0.2, lounge: 0.2, window: 0.18 };
}

/** A roll from 0 to 1 against those weights. */
export function pickBreak(roll: number, w: Record<BreakKind, number>): BreakKind {
  const order: BreakKind[] = ['coffee', 'cooler', 'toilet', 'lounge', 'window'];
  let total = 0;
  for (const k of order) total += w[k];
  let r = roll * total;
  for (const k of order) { r -= w[k]; if (r < 0) return k; }
  return 'window';
}

/** What an agent holds in its hand at a spot (drawn by executive.ts): a cup of coffee, a plate of food, a paper cup of water. */
export type Prop = 'cup' | 'food' | 'water';
export function propFor(kind: string): Prop | undefined {
  return kind === 'coffee' ? 'cup' : kind === 'eat' ? 'food' : kind === 'cooler' ? 'water' : undefined;
}
