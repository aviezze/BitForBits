-- 1. Sign-up: block "+" tags in BITS addresses. Mail to f2025xxxx+1@... and
--    f2025xxxx+2@... lands in the same inbox, so one student could make as many
--    accounts as they liked and get around the daily complaint limit.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.email IS NULL
     OR (lower(NEW.email) NOT LIKE '%@pilani.bits-pilani.ac.in'
         AND lower(NEW.email) <> 'aarceus048@gmail.com') THEN
    RAISE EXCEPTION 'Sign-up is limited to BITS Pilani email addresses';
  END IF;
  IF lower(NEW.email) <> 'aarceus048@gmail.com'
     AND lower(NEW.email) !~ '^[a-z0-9._-]+@pilani\.bits-pilani\.ac\.in$' THEN
    RAISE EXCEPTION 'Use your plain BITS email address, without a + tag';
  END IF;

  INSERT INTO public.profiles (id, email, role)
  VALUES (
    NEW.id,
    NEW.email,
    CASE
      WHEN NEW.email = 'aarceus048@gmail.com' THEN 'operator'
      WHEN NEW.email = 'f20251225@pilani.bits-pilani.ac.in' THEN 'authority'
      ELSE 'student'
    END
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 2. Offensive language: the complaint form already checks this, but only in
--    the browser, so a request straight to the API skipped it. These are the
--    patterns from src/lib/profanityFilter.ts with \b written as \y (Postgres's
--    word boundary). A test in profanityFilter.test.ts keeps the two lists equal.
CREATE OR REPLACE FUNCTION public.contains_offensive_language(t TEXT)
RETURNS BOOLEAN AS $$
  SELECT coalesce(t, '') ~* ANY (ARRAY[
    '\y(f[u*]ck|sh[i*]t|b[i*]tch|d[a*]mn|bastard|dick|piss|cock|pussy|whore|slut|fag|nigga|nigger|cunt|wanker|prick)\y',
    '\y(bhenchod|madarchod|bhen?chod|ma?dar?chod|chutiya|ch[o0]d|gandu|bhosdike|laude?|loda|lauda|saale|harami|kamine?|kutte?|kamina|randi|gaandu|behen?ke?|behenc|mc|bc|chut|lund|bsdk|bhosdi|gand|gaand)\y',
    '\y(idiot|stupid|retard|moron|loser)\y',
    '\y(fuk|fck|phuck|fuq|fvck|azz|b1tch|bytch|beetch)\y',
    '\y(loude|bhadwe|bhadwa|bhadwey)\y',
    '\y(maa\s*ki\s*chut|maa\s*ki\s*bund|maaki\s*chut|maaki\s*bund)\y'
  ]);
$$ LANGUAGE sql IMMUTABLE SET search_path = public;

CREATE OR REPLACE FUNCTION public.block_offensive_complaints()
RETURNS TRIGGER AS $$
BEGIN
  IF public.contains_offensive_language(NEW.title) OR public.contains_offensive_language(NEW.description) THEN
    RAISE EXCEPTION 'Please remove offensive language from your complaint.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS block_offensive_complaints ON public.complaints;
CREATE TRIGGER block_offensive_complaints
  BEFORE INSERT OR UPDATE OF title, description ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION public.block_offensive_complaints();
