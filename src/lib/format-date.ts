/**
 * Publication date shown on cards and in the archive's compact read list.
 * Invalid input falls back to the raw string so a bad row never breaks render.
 */
export function formatNewsletterDate(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}
