const FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Formats a UTC timestamp in the viewer's own time zone, or returns the fallback when there is none. */
export function toLocalDateTime(value: string | null | undefined, fallback: string): string {
  const date = new Date(value ?? NaN);
  return Number.isNaN(date.getTime()) ? fallback : FORMAT.format(date);
}
