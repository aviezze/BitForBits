const ALLOWED_EMAILS = ['aarceus048@gmail.com', 'f20251225@pilani.bits-pilani.ac.in'];
// No "+" tags: f2025xxxx+1@... reaches the same inbox, so it would let one
// student make many accounts. The database checks this too.
const BITS_EMAIL_PATTERN = /^[a-z0-9._-]+@pilani\.bits-pilani\.ac\.in$/i;

export const isValidEmail = (email: string): boolean => {
  if (ALLOWED_EMAILS.includes(email.toLowerCase())) return true;
  return BITS_EMAIL_PATTERN.test(email);
};

export const getEmailError = (email: string): string | null => {
  if (!email) return "Email is required";
  if (email.includes("+") && /@pilani\.bits-pilani\.ac\.in$/i.test(email)) return "Use your plain BITS email address, without a + tag";
  if (!isValidEmail(email)) return "Please use a valid BITS Pilani email (@pilani.bits-pilani.ac.in)";
  return null;
};

export const getRoleForEmail = (email: string): string => {
  const lower = email.toLowerCase();
  if (lower === 'aarceus048@gmail.com') return 'operator';
  if (lower === 'f20251225@pilani.bits-pilani.ac.in') return 'authority';
  return 'student';
};
