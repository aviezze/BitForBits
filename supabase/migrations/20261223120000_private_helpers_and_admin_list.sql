-- Fixes from Supabase's Security Advisor and a security review of the repo.

-- 1. Helpers that only the access rules call move out of the API. The API
--    serves the public schema, so anything SECURITY DEFINER there can be
--    called by signed-in users. Rules point at functions by id, not by name,
--    so they keep working after the move, and nobody needs to look the
--    functions up by name: only the server's own role gets the schema.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO service_role;

ALTER FUNCTION public.get_user_role(UUID) SET SCHEMA private;
ALTER FUNCTION public.own_complaint_file_count(UUID) SET SCHEMA private;
ALTER FUNCTION public.own_complaint_upload_count(TEXT) SET SCHEMA private;

-- These three call the role helper by name, so they need its new address.
CREATE OR REPLACE FUNCTION public.set_warden(p_email TEXT, p_hostel TEXT)
RETURNS VOID AS $$
DECLARE
  target public.profiles%ROWTYPE;
BEGIN
  IF private.get_user_role(auth.uid()) IS DISTINCT FROM 'operator' THEN
    RAISE EXCEPTION 'Only the admin can assign wardens';
  END IF;
  IF p_hostel NOT IN ('Vishwakarma', 'Meera', 'Gandhi', 'Krishna', 'Ram', 'Shankar', 'Vyas',
                      'Budh', 'Malviya', 'Bhagirath', 'Ashok', 'Rana Pratap', 'SR', 'CVR') THEN
    RAISE EXCEPTION 'Unknown hostel: %', p_hostel;
  END IF;

  SELECT * INTO target FROM public.profiles WHERE lower(email) = lower(trim(p_email));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No account for %. They need to sign up first.', p_email;
  END IF;
  IF target.role = 'operator' THEN
    RAISE EXCEPTION 'The admin account cannot be made a warden';
  END IF;

  UPDATE public.profiles
     SET role = 'authority', authority_role = 'Warden', authority_hostel = p_hostel, updated_at = now()
   WHERE id = target.id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.remove_warden(p_email TEXT)
RETURNS VOID AS $$
BEGIN
  IF private.get_user_role(auth.uid()) IS DISTINCT FROM 'operator' THEN
    RAISE EXCEPTION 'Only the admin can remove wardens';
  END IF;
  UPDATE public.profiles
     SET role = 'student', authority_role = NULL, authority_hostel = NULL, updated_at = now()
   WHERE lower(email) = lower(trim(p_email)) AND role = 'authority';
  IF NOT FOUND THEN
    RAISE EXCEPTION '% is not a warden', p_email;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.list_wardens()
RETURNS TABLE (email TEXT, full_name TEXT, authority_hostel TEXT) AS $$
BEGIN
  IF private.get_user_role(auth.uid()) IS DISTINCT FROM 'operator' THEN
    RAISE EXCEPTION 'Only the admin can see the warden list';
  END IF;
  RETURN QUERY
    SELECT p.email, p.full_name, p.authority_hostel
      FROM public.profiles p
     WHERE p.role = 'authority'
     ORDER BY p.authority_hostel, p.email;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 2. Account emails. Roles no longer come from addresses written in this
--    public repo: everyone starts as a student, and the project owner makes
--    the admin from the SQL editor after that person has signed in (see the
--    README). Accounts need a plain BITS address, or one on this private list
--    (for an admin outside BITS). The API can't read or change the list.
CREATE TABLE IF NOT EXISTS private.allowed_emails (
  email TEXT PRIMARY KEY CHECK (email = lower(email))
);
ALTER TABLE private.allowed_emails ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.allowed_emails FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.check_account_email(addr TEXT)
RETURNS VOID AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM private.allowed_emails a WHERE a.email = lower(addr)) THEN
    RETURN;
  END IF;
  IF addr IS NULL OR lower(addr) NOT LIKE '%@pilani.bits-pilani.ac.in' THEN
    RAISE EXCEPTION 'Sign-up is limited to BITS Pilani email addresses';
  END IF;
  -- No "+" tags: f2025xxxx+1@... reaches the same inbox, so it would let one
  -- student make several accounts.
  IF lower(addr) !~ '^[a-z0-9._-]+@pilani\.bits-pilani\.ac\.in$' THEN
    RAISE EXCEPTION 'Use your plain BITS email address, without a + tag';
  END IF;
END;
$$ LANGUAGE plpgsql STABLE SET search_path = public;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  PERFORM private.check_account_email(NEW.email);
  INSERT INTO public.profiles (id, email, role) VALUES (NEW.id, NEW.email, 'student');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- It only ever runs as the sign-up trigger, so nobody needs to call it.
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- The old trigger that made one hard-coded address the Vishwakarma warden.
DROP TRIGGER IF EXISTS set_authority_defaults_trigger ON public.profiles;
DROP FUNCTION IF EXISTS public.set_authority_defaults();

-- Changing an account's email used to skip these rules, so one inbox could
-- collect several accounts: move the first one to another address, then sign
-- up again. Email changes now go through the same check, and the profile
-- keeps the current address, which the admin page uses to find wardens.
-- Supabase writes the whole row on many updates, so compare old and new.
-- A soft delete scrambles both addresses, and a change of letter case isn't
-- a new address, so neither is checked.
CREATE OR REPLACE FUNCTION private.check_email_change()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.deleted_at IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF NULLIF(NEW.email_change, '') IS NOT NULL AND lower(NEW.email_change) IS DISTINCT FROM lower(OLD.email_change) THEN
    PERFORM private.check_account_email(NEW.email_change);
  END IF;
  IF lower(NEW.email) IS DISTINCT FROM lower(OLD.email) THEN
    PERFORM private.check_account_email(NEW.email);
  END IF;
  IF NEW.email IS DISTINCT FROM OLD.email THEN
    UPDATE public.profiles SET email = NEW.email, updated_at = now() WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS check_email_change ON auth.users;
CREATE TRIGGER check_email_change BEFORE UPDATE OF email, email_change ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.check_email_change();

-- 3. Limits that hold when many requests arrive at once. Each limit counts
--    first and then saves, so two requests at the same moment could both
--    count 9 and both get in. A lock per student (per complaint for files)
--    makes the second request wait until the first one is saved.
CREATE OR REPLACE FUNCTION public.limit_daily_complaints()
RETURNS TRIGGER AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('daily-complaints:' || NEW.user_id::text, 0));
  IF (SELECT count(*) FROM public.complaints
      WHERE user_id = NEW.user_id AND created_at > now() - interval '1 day') >= 10 THEN
    RAISE EXCEPTION 'You can file up to 10 complaints a day';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE OR REPLACE FUNCTION public.limit_complaint_files()
RETURNS TRIGGER AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('complaint-files:' || NEW.complaint_id::text, 0));
  IF (SELECT count(*) FROM public.complaint_files WHERE complaint_id = NEW.complaint_id) >= 5 THEN
    RAISE EXCEPTION 'A complaint can have up to 5 attachments';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS limit_complaint_files ON public.complaint_files;
CREATE TRIGGER limit_complaint_files BEFORE INSERT ON public.complaint_files
  FOR EACH ROW EXECUTE FUNCTION public.limit_complaint_files();

-- Uploads. Supabase Storage checks the upload rule with a trial insert that
-- it rolls back, then saves the real row without the rules, and a signed
-- upload URL is checked once when it's created. So the 5-file limit on a
-- complaint's folder also lives in a trigger, which runs on the real insert
-- however the file arrives, and on a move into another folder. Overwriting a
-- file or renaming it inside its folder doesn't add one. The count runs as
-- the function's owner, which bypasses the access rules on Supabase.
CREATE OR REPLACE FUNCTION private.limit_complaint_uploads()
RETURNS TRIGGER AS $$
DECLARE
  folder TEXT := (storage.foldername(NEW.name))[1];
BEGIN
  IF NEW.bucket_id IS DISTINCT FROM 'complaint-files' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.bucket_id = NEW.bucket_id
     AND (storage.foldername(OLD.name))[1] IS NOT DISTINCT FROM folder THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('complaint-uploads:' || coalesce(folder, ''), 0));
  IF (SELECT count(*) FROM storage.objects o
      WHERE o.bucket_id = 'complaint-files'
        AND (storage.foldername(o.name))[1] = folder
        AND o.name <> NEW.name
        AND o.id IS DISTINCT FROM NEW.id) >= 5 THEN
    RAISE EXCEPTION 'A complaint can have up to 5 attachments';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS limit_complaint_uploads ON storage.objects;
CREATE TRIGGER limit_complaint_uploads BEFORE INSERT OR UPDATE OF bucket_id, name ON storage.objects
  FOR EACH ROW EXECUTE FUNCTION private.limit_complaint_uploads();
