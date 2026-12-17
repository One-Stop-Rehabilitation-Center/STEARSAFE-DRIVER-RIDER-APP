// Plain-language tip from a driver's own safety check history.
export type CheckRow = { atMs: number; verdict: 'pass' | 'recheck' | 'fail' | string; points: number };

/** Plain tip from the pattern: tired checks clustered late at night, or many rechecks. */
export function historyTip(rows: CheckRow[]): string | null {
  const tired = rows.filter((r) => r.verdict !== 'pass');
  if (rows.length < 3 || tired.length === 0) return null;
  const lateNight = tired.filter((r) => {
    const h = new Date(r.atMs).getHours();
    return h >= 0 && h < 5;
  });
  if (lateNight.length >= 2 && lateNight.length * 2 >= tired.length) {
    return 'Most of your tired checks happen between midnight and 5 AM. If you can, shift some hours earlier, and nap before night shifts.';
  }
  if (tired.length * 3 >= rows.length) {
    return 'About one in three of your checks asked you to rest. Try more sleep before shifts and a 15-minute break every 2 hours.';
  }
  return null;
}


/** Body-clock tip by local hour (old build's fatigue heatmap: highest risk about 2–5 AM, second dip 1–3 PM). */
export function bodyClockTip(hour: number): string | null {
  if (hour >= 2 && hour < 6) return 'It’s the body’s lowest-alert time (about 2–6 AM). Take a short break every hour and stop if you feel drowsy.';
  if (hour >= 13 && hour < 16) return 'Early afternoon is a common drowsy dip. A short walk, water or a 15-minute break helps.';
  return null;
}
