
-- Add new AI analysis columns to complaints
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS ai_summary text;
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS assigned_department text;
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS ai_processed_at timestamp with time zone;

-- Allow operators to delete complaints
CREATE POLICY "Operators can delete complaints"
ON public.complaints
FOR DELETE
USING (get_user_role(auth.uid()) = 'operator'::text);

-- Allow operators to delete events
CREATE POLICY "Operators can delete events"
ON public.events
FOR DELETE
USING (get_user_role(auth.uid()) = 'operator'::text);

-- Allow operators to delete complaint files (cascade cleanup)
CREATE POLICY "Operators can delete files"
ON public.complaint_files
FOR DELETE
USING (get_user_role(auth.uid()) = 'operator'::text);

-- Allow operators to delete complaint updates (cascade cleanup)
CREATE POLICY "Operators can delete updates"
ON public.complaint_updates
FOR DELETE
USING (get_user_role(auth.uid()) = 'operator'::text);

-- Update any complaints that had ANC hostel to flag them
UPDATE public.complaints SET student_hostel = 'Unknown Hostel' WHERE student_hostel = 'ANC';
UPDATE public.complaints SET assigned_hostel = 'Unknown Hostel' WHERE assigned_hostel = 'ANC';
