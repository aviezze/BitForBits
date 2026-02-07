const ALLOWED_EMAILS = ['aarceus048@gmail.com', 'f20251225@pilani.bits-pilani.ac.in'];
const BITS_EMAIL_PATTERN = /^[a-z0-9._%+-]+@pilani\.bits-pilani\.ac\.in$/i;

export const isValidEmail = (email: string): boolean => {
  if (ALLOWED_EMAILS.includes(email.toLowerCase())) return true;
  return BITS_EMAIL_PATTERN.test(email);
};

export const getEmailError = (email: string): string | null => {
  if (!email) return "Email is required";
  if (!isValidEmail(email)) return "Please use a valid BITS Pilani email (@pilani.bits-pilani.ac.in)";
  return null;
};

export const getRoleForEmail = (email: string): string => {
  const lower = email.toLowerCase();
  if (lower === 'aarceus048@gmail.com') return 'operator';
  if (lower === 'f20251225@pilani.bits-pilani.ac.in') return 'authority';
  return 'student';
};
