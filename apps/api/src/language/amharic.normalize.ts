/**
 * Lightweight Amharic / mixed-script normalization for retrieval & evaluation.
 * Not a full morphological analyzer — Phase B quality program foundation.
 */

const FIDEL_RANGE = /[\u1200-\u137F]/;

export function detectLanguageScript(text: string): 'am' | 'en' | 'mixed' {
  const hasFidel = FIDEL_RANGE.test(text);
  const hasLatin = /[A-Za-z]/.test(text);
  if (hasFidel && hasLatin) return 'mixed';
  if (hasFidel) return 'am';
  return 'en';
}

export function normalizeQuery(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\u200b/g, '')
    .replace(/[\u1361\u1362\u1363\u1364\u1365\u1366\u1367\u1368]/g, ' ') // Ethiopic punctuation → space
    .replace(/\s+/g, ' ')
    .trim();
}

/** Map common loanword variants toward canonical English tokens for hybrid retrieval. */
export function expandMixedQuery(text: string): string {
  const n = normalizeQuery(text);
  const expansions: string[] = [n];
  const lower = n.toLowerCase();

  const pairs: Array<[RegExp, string]> = [
    [/ኪራይ/g, 'lease'],
    [/ብድር/g, 'loan'],
    [/ፋይናንስ/g, 'finance'],
    [/ማመልከቻ/g, 'application'],
    [/ሰነድ/g, 'document'],
    [/ወለድ/g, 'interest'],
    [/lease financing/gi, 'ኪራይ ፋይናንስ'],
  ];

  for (const [re, rep] of pairs) {
    if (re.test(n) || re.test(lower)) {
      expansions.push(rep);
    }
  }
  return expansions.join(' ');
}

export function privacyRiskScore(text: string): number {
  let score = 0;
  if (/\b\d{8,}\b/.test(text)) score += 2; // long numeric IDs
  if (/account\s*(number|no\.?)/i.test(text)) score += 2;
  if (/national\s*id/i.test(text)) score += 2;
  if (/passport/i.test(text)) score += 1;
  if (/password|pin\b/i.test(text)) score += 3;
  return score;
}
