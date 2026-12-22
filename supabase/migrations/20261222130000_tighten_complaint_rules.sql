-- Tighter rules for complaints, attachments, updates and role lookups.
-- Each block closes a way around the app that worked through the API.

-- 1. Creating a complaint: students fill in only what the form sends, in their
--    own hostel. Status, AI results and timestamps come from the database or
--    the AI function, never from the student.
REVOKE INSERT, UPDATE ON public.complaints FROM anon, authenticated;
GRANT INSERT (user_id, title, description, category, student_hostel, assigned_hostel)
  ON public.complaints TO authenticated;

DROP POLICY IF EXISTS "Students can create complaints" ON public.complaints;
CREATE POLICY "Students can create complaints" ON public.complaints FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND student_hostel = (SELECT p.student_hostel FROM public.profiles p WHERE p.id = auth.uid())
    AND assigned_hostel = student_hostel
  );

-- Same limits as the form.
ALTER TABLE public.complaints
  ADD CONSTRAINT complaints_title_length CHECK (char_length(title) <= 100),
  ADD CONSTRAINT complaints_description_length CHECK (char_length(description) <= 1000),
  ADD CONSTRAINT complaints_category_length CHECK (char_length(category) <= 50);

-- At most 10 complaints per student per day, so one account can't use up the
-- Gemini quota.
CREATE OR REPLACE FUNCTION public.limit_daily_complaints()
RETURNS TRIGGER AS $$
BEGIN
  IF (SELECT count(*) FROM public.complaints
      WHERE user_id = NEW.user_id AND created_at > now() - interval '1 day') >= 10 THEN
    RAISE EXCEPTION 'You can file up to 10 complaints a day';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER limit_daily_complaints BEFORE INSERT ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION public.limit_daily_complaints();

-- 2. Editing a complaint: wardens and operators change only its status.
GRANT UPDATE (status) ON public.complaints TO authenticated;

-- Attachments, updates and events are never edited through the app.
REVOKE UPDATE ON public.complaint_files, public.complaint_updates, public.events FROM anon, authenticated;

-- 3. An attachment record must point into its own complaint's folder, and a
--    complaint has at most 5 attachments. A rule can't query its own table, so
--    the counting happens in these helpers. They count only for the
--    complaint's owner, so they reveal nothing about other complaints.
CREATE OR REPLACE FUNCTION public.own_complaint_file_count(cid UUID)
RETURNS INTEGER AS $$
  SELECT count(*)::int FROM public.complaint_files f
  WHERE f.complaint_id = cid
    AND EXISTS (SELECT 1 FROM public.complaints c WHERE c.id = cid AND c.user_id = auth.uid());
$$ LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public;

CREATE OR REPLACE FUNCTION public.own_complaint_upload_count(folder TEXT)
RETURNS INTEGER AS $$
  SELECT count(*)::int FROM storage.objects o
  WHERE o.bucket_id = 'complaint-files'
    AND (storage.foldername(o.name))[1] = folder
    AND EXISTS (SELECT 1 FROM public.complaints c WHERE c.id::text = folder AND c.user_id = auth.uid());
$$ LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public;

REVOKE EXECUTE ON FUNCTION public.own_complaint_file_count(UUID), public.own_complaint_upload_count(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.own_complaint_file_count(UUID), public.own_complaint_upload_count(TEXT) TO authenticated;

DROP POLICY IF EXISTS "Users can insert files for their complaints" ON public.complaint_files;
CREATE POLICY "Users can insert files for their complaints" ON public.complaint_files FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.complaints c WHERE c.id = complaint_id AND c.user_id = auth.uid())
    AND file_path LIKE complaint_id::text || '/%'
    AND public.own_complaint_file_count(complaint_id) < 5
  );

DROP POLICY IF EXISTS "Users can upload files to own complaints" ON storage.objects;
CREATE POLICY "Users can upload files to own complaints" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'complaint-files'
    AND EXISTS (
      SELECT 1 FROM public.complaints c
      WHERE c.id::text = (storage.foldername(name))[1]
        AND c.user_id = (SELECT auth.uid())
    )
    AND public.own_complaint_upload_count((storage.foldername(name))[1]) < 5
  );

-- 4. Operators post updates under their own account only.
DROP POLICY IF EXISTS "Operators can add updates" ON public.complaint_updates;
CREATE POLICY "Operators can add updates" ON public.complaint_updates FOR INSERT
  WITH CHECK (auth.uid() = authority_id AND public.get_user_role(auth.uid()) = 'operator');

-- 5. The role lookup used by these rules answers only about the caller, and
--    signed-out visitors can't call it at all.
CREATE OR REPLACE FUNCTION public.get_user_role(uid UUID)
RETURNS TEXT AS $$
  SELECT role FROM public.profiles WHERE id = uid AND uid = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public;

REVOKE EXECUTE ON FUNCTION public.get_user_role(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_role(UUID) TO authenticated, service_role;
