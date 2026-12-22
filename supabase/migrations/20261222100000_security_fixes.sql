-- Security fixes

-- 1. Users may only edit their own name, hostel and notification settings.
--    Before this, any signed-in user could set their own role to 'operator'
--    (or set an authority hostel) through the API.
--    Profiles are created by handle_new_user(), so clients never insert them.
REVOKE INSERT, UPDATE ON public.profiles FROM anon, authenticated;
GRANT UPDATE (full_name, student_hostel, notifications_enabled, event_reminders_enabled, complaint_updates_enabled)
  ON public.profiles TO authenticated;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;

-- 2. Only BITS Pilani emails (and the operator account) can sign up.
--    The sign-up form already checked this, but only in the browser.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.email IS NULL
     OR (lower(NEW.email) NOT LIKE '%@pilani.bits-pilani.ac.in'
         AND lower(NEW.email) <> 'aarceus048@gmail.com') THEN
    RAISE EXCEPTION 'Sign-up is limited to BITS Pilani email addresses';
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

-- 3. Only an authority can post status updates, and only on complaints it can
--    see (operators keep their own policy). Before this, a student could post
--    an "authority" update on any complaint.
DROP POLICY IF EXISTS "Authorities can add updates" ON public.complaint_updates;
CREATE POLICY "Authorities can add updates" ON public.complaint_updates FOR INSERT
  WITH CHECK (
    auth.uid() = authority_id
    AND public.get_user_role(auth.uid()) = 'authority'
    AND EXISTS (SELECT 1 FROM public.complaints c WHERE c.id = complaint_id)
  );

-- 4. Complaint attachments are readable only by people who can see the
--    complaint (its student, the operator, the hostel's authority), and
--    uploads must go into the folder of one of your own complaints.
--    Before this, any signed-in user could list and download every file.
DROP POLICY IF EXISTS "Users can view complaint files" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload complaint files" ON storage.objects;

CREATE POLICY "Users can view files of visible complaints" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'complaint-files'
    AND (
      owner_id = (SELECT auth.uid())::text
      OR EXISTS (SELECT 1 FROM public.complaint_files cf WHERE cf.file_path = storage.objects.name)
    )
  );

CREATE POLICY "Users can upload files to own complaints" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'complaint-files'
    AND EXISTS (
      SELECT 1 FROM public.complaints c
      WHERE c.id::text = (storage.foldername(name))[1]
        AND c.user_id = (SELECT auth.uid())
    )
  );
