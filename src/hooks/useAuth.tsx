import { createContext, useContext, useEffect, useRef, useState, ReactNode } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

interface Profile {
  id: string;
  email: string;
  role: string;
  full_name: string | null;
  student_hostel: string | null;
  authority_role: string | null;
  authority_hostel: string | null;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType>({ user: null, session: null, profile: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  // Whose profile is loaded (or loading), so token refreshes don't fetch it again.
  const profileOwner = useRef<string | null>(null);

  // loading stays true until the profile has arrived too. Pages decide where
  // to send the user from their role, so a refresh used to land a warden or
  // admin on the wrong page while the profile was still on its way.
  useEffect(() => {
    // Fires once straight away with the saved session, then on every change.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => {
      const nextUser = session?.user ?? null;
      setSession(session);
      setUser(nextUser);
      if (!nextUser) {
        profileOwner.current = null;
        setProfile(null);
        setLoading(false);
        return;
      }
      if (profileOwner.current === nextUser.id) return;
      profileOwner.current = nextUser.id;
      setLoading(true);
      // Supabase calls made inside this callback can deadlock, so fetch after it returns.
      setTimeout(async () => {
        const { data } = await supabase.from("profiles").select("*").eq("id", nextUser.id).maybeSingle();
        if (profileOwner.current !== nextUser.id) return; // signed out or switched meanwhile
        setProfile((data as Profile | null) ?? null);
        setLoading(false);
      }, 0);
    });

    return () => subscription.unsubscribe();
  }, []);

  return (
    <AuthContext.Provider value={{ user, session, profile, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
