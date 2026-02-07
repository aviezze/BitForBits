import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Navbar } from "@/components/Navbar";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

export default function AddEvent() {
  const { user, profile, loading } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (loading) return <div className="flex min-h-screen items-center justify-center bg-background"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!user || !profile) return <Navigate to="/auth" replace />;
  if (profile.role !== 'authority' && profile.role !== 'operator') return <Navigate to="/dashboard" replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || !location.trim() || !eventDate) {
      toast({ title: "Missing fields", description: "Please fill all fields.", variant: "destructive" }); return;
    }
    setSubmitting(true);
    const { error } = await supabase.from("events").insert({
      title: title.trim(), description: description.trim(), location: location.trim(),
      event_date: new Date(eventDate).toISOString(), created_by: user.id,
    } as any);
    if (error) {
      toast({ title: "Error", description: "Failed to create event.", variant: "destructive" });
    } else {
      toast({ title: "Event created!" });
      navigate("/events");
    }
    setSubmitting(false);
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="container mx-auto px-4 py-8 max-w-2xl">
        <h1 className="font-display text-3xl font-bold mb-8">Create Event</h1>
        <Card className="glass-card">
          <CardHeader><CardTitle className="font-display">Event Details</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-2"><Label>Title</Label><Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Event title" className="input-glow" /></div>
              <div className="space-y-2"><Label>Description</Label><Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Event description..." className="input-glow min-h-[100px]" /></div>
              <div className="space-y-2"><Label>Location</Label><Input value={location} onChange={e => setLocation(e.target.value)} placeholder="e.g. Auditorium, LTC" className="input-glow" /></div>
              <div className="space-y-2"><Label>Date & Time</Label><Input type="datetime-local" value={eventDate} onChange={e => setEventDate(e.target.value)} className="input-glow" /></div>
              <Button type="submit" variant="gradient" className="w-full" disabled={submitting}>
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Create Event
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
