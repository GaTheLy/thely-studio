const hours = (h: number) => `${Number.isInteger(h) ? h : h.toFixed(1)} h`;

/** "11 h planned · 12 h available"; `over` drives the accent on the meter. */
export function capacityLabel(planned: number, available: number) {
  return { label: `${hours(planned)} planned · ${hours(available)} available`, over: planned > available };
}
