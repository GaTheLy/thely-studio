/** "00:28" or "3:47": minutes, then seconds under 60. */
export const isTimecode = (s: string) => /^\d{1,3}:[0-5]\d$/.test(s);
