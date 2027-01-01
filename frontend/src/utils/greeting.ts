/** "Good morning", "Good afternoon" or "Good evening", by the clock of this computer. */
export function greeting(hour = new Date().getHours()): string {
  if (hour < 5 || hour >= 17) return 'Good evening';
  return hour < 12 ? 'Good morning' : 'Good afternoon';
}
