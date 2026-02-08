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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { COMPLAINT_CATEGORIES } from "@/lib/constants";
import { containsOffensiveLanguage } from "@/lib/profanityFilter";
import { Loader2 } from "lucide-react";

export default function NewComplaint() {
  const { user, profile, loading } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (loading) return <div className="flex min-h-screen items-center justify-center bg-background"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!user || !profile) return <Navigate to="/auth" replace />;
  if (!profile.student_hostel) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="container mx-auto px-4 py-8 text-center">
          <p className="text-muted-foreground">Please set your hostel in <a href="/settings" className="text-primary hover:underline">Settings</a> first.</p>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || !category) {
      toast({ title: "Missing fields", description: "Please fill all required fields.", variant: "destructive" }); return;
    }
    if (containsOffensiveLanguage(title) || containsOffensiveLanguage(description)) {
      toast({ title: "Inappropriate content", description: "Please remove offensive language from your complaint.", variant: "destructive" }); return;
    }

    setSubmitting(true);

    // Insert the complaint first
    const { data: complaint, error } = await supabase.from("complaints").insert({
      user_id: user.id,
      title: title.trim(),
      description: description.trim(),
      category,
      student_hostel: profile.student_hostel!,
      assigned_hostel: profile.student_hostel!,
    } as any).select().single();

    if (error || !complaint) {
      toast({ title: "Error", description: "Failed to submit complaint.", variant: "destructive" });
      setSubmitting(false);
      return;
    }

    toast({ title: "Complaint submitted!", description: "AI is analyzing your complaint..." });

    // Trigger AI analysis in the background
    try {
      const aiRes = await supabase.functions.invoke("analyze-complaint", {
        body: { title: title.trim(), description: description.trim(), category },
      });

      if (aiRes.data && !aiRes.error) {
        await supabase.from("complaints").update({
          ai_summary: aiRes.data.ai_summary,
          assigned_department: aiRes.data.assigned_department,
          ai_processed_at: new Date().toISOString(),
        } as any).eq("id", (complaint as any).id);
      }
    } catch {
      // AI analysis is best-effort; complaint is already saved
      console.error("AI analysis failed, complaint saved without AI metadata");
    }

    navigate("/dashboard");
    setSubmitting(false);
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="container mx-auto px-4 py-8 max-w-2xl">
        <h1 className="font-display text-3xl font-bold mb-8">File a Complaint</h1>
        <Card className="glass-card">
          <CardHeader><CardTitle className="font-display">Complaint Details</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label>Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger className="input-glow"><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent>
                    {COMPLAINT_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Title</Label>
                <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Brief title for your complaint" className="input-glow" maxLength={100} />
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Describe the issue in detail..." className="input-glow min-h-[120px]" maxLength={1000} />
              </div>
              <div className="text-sm text-muted-foreground">Hostel: {profile.student_hostel}</div>
              <Button type="submit" variant="gradient" className="w-full" disabled={submitting}>
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Submit Complaint
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
