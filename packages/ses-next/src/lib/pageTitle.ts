// Google cuts titles off at roughly 60 characters.
const MAX_TITLE_LENGTH = 60;
const SHORT_BRAND = 'SES';

/**
 * Adds a brand suffix to a page title without pushing it past Google's display limit.
 *
 * - Titles that already name the brand are returned unchanged.
 * - The full company name is added when it fits, then the short "SES", then nothing.
 */
export function brandedTitle(title: string, companyName: string): string {
  const trimmed = title.trim();
  const brandPattern = new RegExp(`\\|\\s*(${SHORT_BRAND}|${escapeRegExp(companyName)})\\s*$`, 'i');

  if (brandPattern.test(trimmed)) {
    return trimmed;
  }

  for (const brand of [companyName, SHORT_BRAND]) {
    const candidate = `${trimmed} | ${brand}`;
    if (candidate.length <= MAX_TITLE_LENGTH) {
      return candidate;
    }
  }

  return trimmed;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
