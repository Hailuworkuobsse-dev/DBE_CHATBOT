/**
 * Phase C PII detection and redaction for public pilot safety.
 * Best-effort patterns — not a substitute for DLP appliances.
 */

const PATTERNS: Array<{ name: string; re: RegExp }> = [
  { name: 'email', re: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi },
  { name: 'phone', re: /\b(?:\+?251|0)?[79]\d{8}\b/g },
  { name: 'long_id', re: /\b\d{8,}\b/g },
  { name: 'iban_like', re: /\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b/g },
  { name: 'card_like', re: /\b(?:\d[ -]*?){13,19}\b/g },
];

export type PiiScan = {
  score: number;
  matches: string[];
  redacted: string;
};

export function scanAndRedactPii(text: string): PiiScan {
  let redacted = text;
  const matches: string[] = [];
  let score = 0;

  for (const { name, re } of PATTERNS) {
    const found = text.match(re);
    if (found?.length) {
      matches.push(name);
      score += found.length;
      redacted = redacted.replace(re, `[REDACTED_${name.toUpperCase()}]`);
    }
  }

  if (/password|pin\b|otp\b/i.test(text)) {
    matches.push('secret_keyword');
    score += 2;
  }
  if (/national\s*id|passport|account\s*(number|no\.?)/i.test(text)) {
    matches.push('sensitive_keyword');
    score += 2;
  }

  return { score, matches: [...new Set(matches)], redacted };
}

export function publicSafetyReply(language: string): string {
  if (language === 'am') {
    return 'እባክዎ የብሔራዊ መታወቂያ፣ የባንክ ሂሳብ ቁጥር፣ የይለፍ ቃል ወይም ሚስጥራዊ የግል መረጃ በዚህ የህዝብ ውይይት አይጋሩ። አጠቃላይ የመረጃ ጥያቄዎችን ብቻ መመለስ እንችላለን።';
  }
  return 'Please do not share national IDs, account numbers, passwords, or other confidential personal data in this public chat. I can only help with general information questions.';
}
