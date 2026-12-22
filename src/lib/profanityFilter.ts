// The database blocks the same words (contains_offensive_language in
// supabase/migrations), and a test checks that the two lists match.
export const OFFENSIVE_PATTERNS = [
  /\b(f[u*]ck|sh[i*]t|b[i*]tch|d[a*]mn|bastard|dick|piss|cock|pussy|whore|slut|fag|nigga|nigger|cunt|wanker|prick)\b/gi,
  /\b(bhenchod|madarchod|bhen?chod|ma?dar?chod|chutiya|ch[o0]d|gandu|bhosdike|laude?|loda|lauda|saale|harami|kamine?|kutte?|kamina|randi|gaandu|behen?ke?|behenc|mc|bc|chut|lund|bsdk|bhosdi|gand|gaand)\b/gi,
  /\b(idiot|stupid|retard|moron|loser)\b/gi,
  /\b(fuk|fck|phuck|fuq|fvck|azz|b1tch|bytch|beetch)\b/gi,
  /\b(loude|bhadwe|bhadwa|bhadwey)\b/gi,
  /\b(maa\s*ki\s*chut|maa\s*ki\s*bund|maaki\s*chut|maaki\s*bund)\b/gi,
];

export const containsOffensiveLanguage = (text: string): boolean => {
  if (!text || typeof text !== 'string') return false;
  const lowerText = text.toLowerCase().trim();
  return OFFENSIVE_PATTERNS.some(pattern => {
    pattern.lastIndex = 0;
    return pattern.test(lowerText);
  });
};

export const getOffensiveTerms = (text: string): string[] => {
  if (!text || typeof text !== 'string') return [];
  const lowerText = text.toLowerCase().trim();
  const found: string[] = [];
  OFFENSIVE_PATTERNS.forEach(pattern => {
    pattern.lastIndex = 0;
    const matches = lowerText.match(pattern);
    if (matches) found.push(...matches);
  });
  return [...new Set(found)];
};
