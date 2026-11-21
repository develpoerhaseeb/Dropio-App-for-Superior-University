export const CURRENCY = 'PKR';
export const MATCH_RADIUS_KM = 2.0;
export const COST_PER_KM = 30;

/**
 * Format monetary amount into Pakistani Rupees string.
 * Example: 250 -> "Rs. 250"
 */
export function formatPrice(amount: number): string {
  if (typeof amount !== 'number' || isNaN(amount)) {
    return 'Rs. 0';
  }
  return `Rs. ${Math.round(amount)}`;
}

export const ACADEMIC_SUFFIXES = [
  '.edu',
  '.edu.pk',
  '.ac.pk',
  '.ac.uk',
  '.edu.au',
  '.ac.in',
  '.edu.in'
];

/**
 * Derives the university domain from an email address.
 * For 2-part suffixes like .edu.pk or .ac.uk, extracts the last 3 parts (e.g., campus.edu.pk).
 * Otherwise extracts the last 2 parts (e.g., stanford.edu).
 */
export function deriveUniversityDomain(email: string): string {
  if (!email || !email.includes('@')) return '';
  const domain = email.split('@')[1].toLowerCase().trim();
  const parts = domain.split('.');
  if (parts.length <= 2) return domain;
  
  const lastTwo = '.' + parts.slice(-2).join('.');
  const twoPartSuffixes = ['.edu.pk', '.ac.pk', '.ac.uk', '.edu.au', '.ac.in', '.edu.in'];
  if (twoPartSuffixes.includes(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return parts.slice(-2).join('.');
}

