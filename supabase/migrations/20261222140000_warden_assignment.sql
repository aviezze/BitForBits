-- Let the admin (operator) choose a warden for each hostel from the admin page.
-- Profiles can't be edited directly (see 20261222100000_security_fixes.sql),
-- so these functions check that the caller is the operator and then make the change.

CREATE OR REPLACE FUNCTION public.set_warden(p_email TEXT, p_hostel TEXT)
RETURNS VOID AS $$
DECLARE
  target public.profiles%ROWTYPE;
BEGIN
  IF public.get_user_role(auth.uid()) IS DISTINCT FROM 'operator' THEN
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
  IF public.get_user_role(auth.uid()) IS DISTINCT FROM 'operator' THEN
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
  IF public.get_user_role(auth.uid()) IS DISTINCT FROM 'operator' THEN
    RAISE EXCEPTION 'Only the admin can see the warden list';
  END IF;
  RETURN QUERY
    SELECT p.email, p.full_name, p.authority_hostel
      FROM public.profiles p
     WHERE p.role = 'authority'
     ORDER BY p.authority_hostel, p.email;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE EXECUTE ON FUNCTION public.set_warden(TEXT, TEXT), public.remove_warden(TEXT), public.list_wardens() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_warden(TEXT, TEXT), public.remove_warden(TEXT), public.list_wardens() TO authenticated;
