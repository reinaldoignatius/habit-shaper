/** Returns the current local date as YYYY-MM-DD. */
export function localToday(): string {
  return new Intl.DateTimeFormat("en-CA").format(new Date());
}
