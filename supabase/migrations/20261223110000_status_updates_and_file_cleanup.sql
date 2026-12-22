-- 1. Status change and comment in one step. The dashboards used to save the
--    comment and then change the status as two separate requests, so if the
--    second one failed the student saw a comment for a change that never
--    happened. This runs as the caller (SECURITY INVOKER), so the usual rules
--    still decide who may update which complaint, and if any part fails
--    nothing is saved.
ALTER TABLE public.complaint_updates
  ADD CONSTRAINT complaint_updates_comment_length CHECK (char_length(comment) <= 1000);

CREATE OR REPLACE FUNCTION public.add_complaint_update(p_complaint_id UUID, p_new_status TEXT, p_comment TEXT)
RETURNS public.complaint_updates AS $$
DECLARE
  v_old TEXT;
  v_update public.complaint_updates;
BEGIN
  IF coalesce(trim(p_comment), '') = '' THEN
    RAISE EXCEPTION 'Please add a comment';
  END IF;

  SELECT status INTO v_old FROM public.complaints WHERE id = p_complaint_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Complaint not found';
  END IF;

  UPDATE public.complaints SET status = p_new_status WHERE id = p_complaint_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'You cannot update this complaint';
  END IF;

  INSERT INTO public.complaint_updates (complaint_id, authority_id, comment, old_status, new_status)
  VALUES (p_complaint_id, auth.uid(), trim(p_comment), v_old, p_new_status)
  RETURNING * INTO v_update;
  RETURN v_update;
END;
$$ LANGUAGE plpgsql SECURITY INVOKER SET search_path = public;

REVOKE EXECUTE ON FUNCTION public.add_complaint_update(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_complaint_update(UUID, TEXT, TEXT) TO authenticated;

-- 2. Deleting a complaint used to leave its attachments in storage. The
--    operator page now removes the complaint's folder first, which needs these
--    two rules. Seeing the whole bucket also covers files whose upload worked
--    but whose record didn't save.
DROP POLICY IF EXISTS "Operators can see all complaint files" ON storage.objects;
CREATE POLICY "Operators can see all complaint files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'complaint-files' AND public.get_user_role(auth.uid()) = 'operator');

DROP POLICY IF EXISTS "Operators can delete complaint files" ON storage.objects;
CREATE POLICY "Operators can delete complaint files" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'complaint-files' AND public.get_user_role(auth.uid()) = 'operator');
