import { useState, useEffect } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Navbar } from "@/components/Navbar";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { HOSTELS } from "@/lib/constants";
import { Loader2 } from "lucide-react";

export default function Settings() {
  const { user, profile, loading } = useAuth();
  const { toast } = useToast();
  const [hostel, setHostel] = useState("");
  const [fullName, setFullName] = useState("");
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [eventRemindersEnabled, setEventRemindersEnabled] = useState(true);
  const [complaintUpdatesEnabled, setComplaintUpdatesEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setHostel(profile.student_hostel || "");
      setFullName(profile.full_name || "");
      setNotificationsEnabled(profile.notifications_enabled ?? true);
      setEventRemindersEnabled(profile.event_reminders_enabled ?? true);
      setComplaintUpdatesEnabled(profile.complaint_updates_enabled ?? true);
    }
  }, [profile]);

  if (loading) return <div className="flex min-h-screen items-center justify-center bg-background"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!user || !profile) return <Navigate to="/auth" replace />;

  const handleSave = async () => {
    setSaving(true);
    const updates: TablesUpdate<"profiles"> = {
      full_name: fullName.trim() || null,
      notifications_enabled: notificationsEnabled,
      event_reminders_enabled: eventRemindersEnabled,
      complaint_updates_enabled: complaintUpdatesEnabled,
    };
    if (profile.role === 'student') updates.student_hostel = hostel || null;

    const { error } = await supabase.from("profiles").update(updates).eq("id", user.id);
    setSaving(false);
    if (error) {
      toast({ title: "Error", description: "Failed to save settings.", variant: "destructive" });
    } else {
      toast({ title: "Settings saved successfully" });
      window.location.reload();
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="container mx-auto px-4 py-8 max-w-2xl">
        <h1 className="font-display text-3xl font-bold mb-8">Settings</h1>
        <div className="space-y-6">
          <Card className="glass-card">
            <CardHeader><CardTitle className="font-display">Profile</CardTitle></CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2"><Label>Email</Label><Input value={profile.email} disabled /></div>
              <div className="space-y-2"><Label>Role</Label><Input value={profile.role} disabled className="capitalize" /></div>
              <div className="space-y-2"><Label>Full Name</Label><Input value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Your name" className="input-glow" /></div>
              {profile.role === 'student' && (
                <div className="space-y-2">
                  <Label>Hostel</Label>
                  <Select value={hostel} onValueChange={setHostel}>
                    <SelectTrigger className="input-glow"><SelectValue placeholder="Select your hostel" /></SelectTrigger>
                    <SelectContent>{HOSTELS.map(h => <SelectItem key={h} value={h}>{h}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="glass-card">
            <CardHeader>
              <CardTitle className="font-display">Notification Settings</CardTitle>
              <CardDescription>Manage your notification preferences.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center justify-between">
                <div><Label className="text-base">Enable Notifications</Label><p className="text-sm text-muted-foreground">Master toggle for all notifications</p></div>
                <Switch checked={notificationsEnabled} onCheckedChange={setNotificationsEnabled} />
              </div>
              <div className="flex items-center justify-between">
                <div><Label className="text-base">Event Reminders</Label><p className="text-sm text-muted-foreground">Get notified about upcoming events</p></div>
                <Switch checked={eventRemindersEnabled} onCheckedChange={setEventRemindersEnabled} />
              </div>
              <div className="flex items-center justify-between">
                <div><Label className="text-base">Complaint Updates</Label><p className="text-sm text-muted-foreground">Get notified when your complaint status changes</p></div>
                <Switch checked={complaintUpdatesEnabled} onCheckedChange={setComplaintUpdatesEnabled} />
              </div>
            </CardContent>
          </Card>

          <Button variant="gradient" onClick={handleSave} disabled={saving} className="w-full">
            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}Save Changes
          </Button>
        </div>
      </main>
    </div>
  );
}
