// How long a line stays up: an unhurried read, then a moment to let it settle.
// Words set the pace; each full stop, question or exclamation is a breath, a comma or dash a shorter one,
// and long words take a little longer. Clamped so a bubble is never snatched away nor left hanging.

const BASE = 2400;     // finding the bubble, and the moment after the last word
const WORD = 300;      // about 200 words a minute: slower than skimming
const STOP = 400;      // . ! ? …
const PAUSE = 180;     // , ; : – —
const LONG = 35;       // per letter past seven in a long word
export const MIN = 4800, MAX = 11000;

/** Milliseconds a line should stay on screen. */
export function readMs(text) {
  const s = String(text || '').trim();
  if (!s) return MIN;
  const words = s.split(/\s+/);
  const stops = (s.match(/[.!?…]+(?=\s|$|["”’)])/g) || []).length;
  const pauses = (s.match(/[,;:]|\s[–—-]\s|—/g) || []).length;
  const long = words.reduce((n, w) => n + Math.max(0, w.replace(/[^\p{L}]/gu, '').length - 7), 0);
  const ms = BASE + words.length * WORD + stops * STOP + pauses * PAUSE + long * LONG;
  return Math.round(Math.min(MAX, Math.max(MIN, ms)));
}

/** How long the reply waits: long enough that the first line has mostly been read. */
export function replyDelay(text, soft = false) {
  return Math.round(Math.min(3800, Math.max(soft ? 2200 : 1800, readMs(text) * 0.45)));
}
