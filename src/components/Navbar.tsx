import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { LogOut, Menu, X, Zap, Settings, LayoutDashboard, Calendar, FileText } from "lucide-react";
import { useState } from "react";

export function Navbar() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  const dashboardPath = profile?.role === 'authority' ? '/authority' : profile?.role === 'operator' ? '/operator' : '/dashboard';

  return (
    <nav className="sticky top-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-xl">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        <Link to="/" className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-accent">
            <Zap className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="font-display text-xl font-bold text-gradient">BitForBits</span>
        </Link>

        {user && (
          <div className="hidden md:flex items-center gap-1">
            <Button variant="ghost" size="sm" asChild>
              <Link to={dashboardPath}><LayoutDashboard className="mr-2 h-4 w-4" />Dashboard</Link>
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/events"><Calendar className="mr-2 h-4 w-4" />Events</Link>
            </Button>
            {profile?.role === 'student' && (
              <Button variant="ghost" size="sm" asChild>
                <Link to="/complaint/new"><FileText className="mr-2 h-4 w-4" />File Complaint</Link>
              </Button>
            )}
          </div>
        )}

        <div className="hidden md:flex items-center gap-2">
          {user ? (
            <>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/settings"><Settings className="h-4 w-4" /></Link>
              </Button>
              <Button variant="ghost" size="sm" onClick={handleLogout}>
                <LogOut className="mr-2 h-4 w-4" />Logout
              </Button>
            </>
          ) : (
            <Button variant="default" size="sm" asChild>
              <Link to="/auth">Sign In</Link>
            </Button>
          )}
        </div>

        <Button variant="ghost" size="sm" className="md:hidden" onClick={() => setMobileOpen(!mobileOpen)}>
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </Button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-border/50 bg-background/95 backdrop-blur-xl p-4 space-y-2">
          {user ? (
            <>
              <Button variant="ghost" className="w-full justify-start" asChild onClick={() => setMobileOpen(false)}>
                <Link to={dashboardPath}><LayoutDashboard className="mr-2 h-4 w-4" />Dashboard</Link>
              </Button>
              <Button variant="ghost" className="w-full justify-start" asChild onClick={() => setMobileOpen(false)}>
                <Link to="/events"><Calendar className="mr-2 h-4 w-4" />Events</Link>
              </Button>
              {profile?.role === 'student' && (
                <Button variant="ghost" className="w-full justify-start" asChild onClick={() => setMobileOpen(false)}>
                  <Link to="/complaint/new"><FileText className="mr-2 h-4 w-4" />File Complaint</Link>
                </Button>
              )}
              <Button variant="ghost" className="w-full justify-start" asChild onClick={() => setMobileOpen(false)}>
                <Link to="/settings"><Settings className="mr-2 h-4 w-4" />Settings</Link>
              </Button>
              <Button variant="ghost" className="w-full justify-start" onClick={handleLogout}>
                <LogOut className="mr-2 h-4 w-4" />Logout
              </Button>
            </>
          ) : (
            <Button variant="default" className="w-full" asChild onClick={() => setMobileOpen(false)}>
              <Link to="/auth">Sign In</Link>
            </Button>
          )}
        </div>
      )}
    </nav>
  );
}
