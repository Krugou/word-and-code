export interface ModeStats {
  played: number;
  wins: number;
  streak: number;
  bestStreak: number;
  dailyStreak: number;
  /** Local date (YYYY-MM-DD) of the latest daily win. */
  lastDaily: string;
  /** Ladder: wins at or under par. */
  parWins: number;
  /** Codebreaker: fewest guesses in a win, 0 if none. */
  fewest: number;
}

export interface Result {
  won: boolean;
  /** Local date of the daily puzzle, or null for a random one. */
  daily: string | null;
  atPar?: boolean;
  guesses?: number;
}

export const emptyStats = (): ModeStats => ({
  played: 0, wins: 0, streak: 0, bestStreak: 0, dailyStreak: 0, lastDaily: '', parWins: 0, fewest: 0,
});

export function dateKey(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function dayBefore(key: string): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return dateKey(new Date(y, m - 1, d - 1));
}

export function record(stats: ModeStats, result: Result): ModeStats {
  const next = { ...stats, played: stats.played + 1 };
  if (!result.won) return { ...next, streak: 0 };
  next.wins++;
  next.streak++;
  next.bestStreak = Math.max(next.bestStreak, next.streak);
  if (result.atPar) next.parWins++;
  if (result.guesses) next.fewest = next.fewest ? Math.min(next.fewest, result.guesses) : result.guesses;
  if (result.daily && result.daily > next.lastDaily) {
    next.dailyStreak = next.lastDaily === dayBefore(result.daily) ? next.dailyStreak + 1 : 1;
    next.lastDaily = result.daily;
  }
  return next;
}

/** The daily streak as it stands today: it lapses once a whole day has been missed. */
export const currentDailyStreak = (stats: ModeStats, today: string) =>
  stats.lastDaily >= dayBefore(today) ? stats.dailyStreak : 0;
