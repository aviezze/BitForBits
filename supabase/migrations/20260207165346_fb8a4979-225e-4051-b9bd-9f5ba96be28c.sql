
-- Create profiles table
CREATE TABLE public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'authority', 'operator')),
  full_name TEXT,
  student_hostel TEXT,
  authority_role TEXT,
  authority_hostel TEXT,
  notifications_enabled BOOLEAN DEFAULT true,
  event_reminders_enabled BOOLEAN DEFAULT true,
  complaint_updates_enabled BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- Create complaints table
CREATE TABLE public.complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  student_hostel TEXT NOT NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in-progress', 'resolved')),
  assigned_authority_role TEXT,
  assigned_hostel TEXT,
  ai_classification_confidence INTEGER,
  ai_reasoning TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- Create complaint_files table
CREATE TABLE public.complaint_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID REFERENCES public.complaints(id) ON DELETE CASCADE NOT NULL,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  file_type TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- Create complaint_updates table
CREATE TABLE public.complaint_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID REFERENCES public.complaints(id) ON DELETE CASCADE NOT NULL,
  authority_id UUID REFERENCES auth.users(id) NOT NULL,
  comment TEXT NOT NULL,
  old_status TEXT,
  new_status TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- Create events table
CREATE TABLE public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  location TEXT NOT NULL,
  event_date TIMESTAMP WITH TIME ZONE NOT NULL,
  created_by UUID REFERENCES auth.users(id) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- Helper functions for RLS
CREATE OR REPLACE FUNCTION public.get_user_role(uid UUID)
RETURNS TEXT AS $$
  SELECT role FROM public.profiles WHERE id = uid;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Operators can view all profiles" ON public.profiles FOR SELECT USING (public.get_user_role(auth.uid()) = 'operator');

-- Complaints policies
CREATE POLICY "Students can view own complaints" ON public.complaints FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Students can create complaints" ON public.complaints FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Authorities can view assigned complaints" ON public.complaints FOR SELECT 
  USING (
    public.get_user_role(auth.uid()) = 'authority' 
    AND assigned_hostel = (SELECT authority_hostel FROM public.profiles WHERE id = auth.uid())
  );
CREATE POLICY "Authorities can update assigned complaints" ON public.complaints FOR UPDATE 
  USING (
    public.get_user_role(auth.uid()) = 'authority' 
    AND assigned_hostel = (SELECT authority_hostel FROM public.profiles WHERE id = auth.uid())
  );
CREATE POLICY "Operators can view all complaints" ON public.complaints FOR SELECT USING (public.get_user_role(auth.uid()) = 'operator');
CREATE POLICY "Operators can update all complaints" ON public.complaints FOR UPDATE USING (public.get_user_role(auth.uid()) = 'operator');

-- Complaint files policies
CREATE POLICY "Users can view files for their complaints" ON public.complaint_files FOR SELECT 
  USING (EXISTS (SELECT 1 FROM public.complaints c WHERE c.id = complaint_id AND c.user_id = auth.uid()));
CREATE POLICY "Users can insert files for their complaints" ON public.complaint_files FOR INSERT 
  WITH CHECK (EXISTS (SELECT 1 FROM public.complaints c WHERE c.id = complaint_id AND c.user_id = auth.uid()));
CREATE POLICY "Operators can view all files" ON public.complaint_files FOR SELECT USING (public.get_user_role(auth.uid()) = 'operator');
CREATE POLICY "Authorities can view assigned files" ON public.complaint_files FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.complaints c 
    WHERE c.id = complaint_id 
    AND c.assigned_hostel = (SELECT authority_hostel FROM public.profiles WHERE id = auth.uid())
  ));

-- Complaint updates policies
CREATE POLICY "Users can view updates for their complaints" ON public.complaint_updates FOR SELECT 
  USING (EXISTS (SELECT 1 FROM public.complaints c WHERE c.id = complaint_id AND c.user_id = auth.uid()));
CREATE POLICY "Authorities can add updates" ON public.complaint_updates FOR INSERT 
  WITH CHECK (auth.uid() = authority_id);
CREATE POLICY "Authorities can view updates for assigned complaints" ON public.complaint_updates FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.complaints c 
    WHERE c.id = complaint_id 
    AND c.assigned_hostel = (SELECT authority_hostel FROM public.profiles WHERE id = auth.uid())
  ));
CREATE POLICY "Operators can view all updates" ON public.complaint_updates FOR SELECT USING (public.get_user_role(auth.uid()) = 'operator');
CREATE POLICY "Operators can add updates" ON public.complaint_updates FOR INSERT WITH CHECK (public.get_user_role(auth.uid()) = 'operator');

-- Events policies
CREATE POLICY "Authenticated users can view events" ON public.events FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Authorities can create events" ON public.events FOR INSERT WITH CHECK (
  public.get_user_role(auth.uid()) IN ('authority', 'operator') AND auth.uid() = created_by
);

-- Updated_at trigger function
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_complaints_updated_at BEFORE UPDATE ON public.complaints FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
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

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Set default authority hostel for designated authority
CREATE OR REPLACE FUNCTION public.set_authority_defaults()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.role = 'authority' AND NEW.email = 'f20251225@pilani.bits-pilani.ac.in' THEN
    NEW.authority_role := 'Warden';
    NEW.authority_hostel := 'Vishwakarma';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER set_authority_defaults_trigger BEFORE INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_authority_defaults();

-- Storage bucket for complaint files
INSERT INTO storage.buckets (id, name, public) VALUES ('complaint-files', 'complaint-files', false);

CREATE POLICY "Users can upload complaint files" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'complaint-files' AND auth.role() = 'authenticated');
CREATE POLICY "Users can view complaint files" ON storage.objects FOR SELECT USING (bucket_id = 'complaint-files' AND auth.role() = 'authenticated');
