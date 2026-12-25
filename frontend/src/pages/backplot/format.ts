/** Remembers a value for the next visit; a program too long for the browser's store is simply not kept. */
export const keep = (key: string, value: string) => {
  try { localStorage.setItem(key, value) } catch { /* full or switched off */ }
}

/** "48.3 s", "2 min 2 s" */
export function fmtDur(s: number) {
  if (s < 60) return `${s.toLocaleString('en', { maximumFractionDigits: 1 })} s`
  const m = Math.floor(s / 60), r = Math.round(s - m * 60)
  return r === 60 ? `${m + 1} min` : `${m} min${r ? ` ${r} s` : ''}`
}
