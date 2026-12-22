-- New Supabase projects no longer give the API roles access to tables in the
-- public schema by default. Grant what the app uses; RLS still decides which
-- rows each user can see or change.

-- Signed-in users. Profiles stay read-only apart from the columns granted in
-- 20261222100000_security_fixes.sql.
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.complaints, public.complaint_files, public.complaint_updates, public.events
  TO authenticated;
GRANT SELECT ON public.profiles TO authenticated;

-- The analyze-complaint function reads complaints and saves the AI results.
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;

-- Signed-out visitors (anon) get nothing: every page with data needs sign-in.
