// No "+" tags: f2025xxxx+1@... reaches the same inbox, so it would let one
// student make many accounts. The database checks this too.
const BITS_EMAIL_PATTERN = /^[a-z0-9._-]+@pilani\.bits-pilani\.ac\.in$/i;

// The admin's own account is created from the Supabase dashboard (see the
// README), so the sign-up form only ever needs BITS addresses.
export const isValidEmail = (email: string): boolean => BITS_EMAIL_PATTERN.test(email);

export const getEmailError = (email: string): string | null => {
  if (!email) return "Email is required";
  if (email.includes("+") && /@pilani\.bits-pilani\.ac\.in$/i.test(email)) return "Use your plain BITS email address, without a + tag";
  if (!isValidEmail(email)) return "Please use a valid BITS Pilani email (@pilani.bits-pilani.ac.in)";
  return null;
};
