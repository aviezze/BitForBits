import { useState, useRef } from "react";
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
import { functionErrorMessage } from "@/lib/functionError";
import { Loader2, Paperclip, X, FileIcon } from "lucide-react";

const MAX_FILES = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

export default function NewComplaint() {
  const { user, profile, loading } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [files, setFiles] = useState<File[]>([]);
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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    const valid: File[] = [];
    for (const file of selected) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        toast({ title: "Invalid file type", description: `${file.name} is not supported. Use JPG, PNG, WebP, or PDF.`, variant: "destructive" });
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        toast({ title: "File too large", description: `${file.name} exceeds 5MB limit.`, variant: "destructive" });
        continue;
      }
      valid.push(file);
    }
    setFiles(prev => {
      const combined = [...prev, ...valid].slice(0, MAX_FILES);
      if (prev.length + valid.length > MAX_FILES) {
        toast({ title: "Too many files", description: `Maximum ${MAX_FILES} files allowed.`, variant: "destructive" });
      }
      return combined;
    });
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeFile = (index: number) => setFiles(prev => prev.filter((_, i) => i !== index));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || !category) {
      toast({ title: "Missing fields", description: "Please fill all required fields.", variant: "destructive" }); return;
    }
    if (containsOffensiveLanguage(title) || containsOffensiveLanguage(description)) {
      toast({ title: "Inappropriate content", description: "Please remove offensive language from your complaint.", variant: "destructive" }); return;
    }

    setSubmitting(true);

    const { data: complaint, error } = await supabase.from("complaints").insert({
      user_id: user.id,
      title: title.trim(),
      description: description.trim(),
      category,
      student_hostel: profile.student_hostel!,
      assigned_hostel: profile.student_hostel!,
    }).select().single();

    if (error || !complaint) {
      // P0001 is an error the database raises on purpose (daily limit,
      // offensive language), and its message is written for the student.
      const description = error?.code === "P0001" ? error.message : "Failed to submit complaint.";
      toast({ title: "Error", description, variant: "destructive" });
      setSubmitting(false);
      return;
    }

    const complaintId = complaint.id;
    const problems: string[] = [];

    const failedFiles: string[] = [];
    for (const file of files) {
      const filePath = `${complaintId}/${Date.now()}-${file.name}`;
      const { error: uploadError } = await supabase.storage.from("complaint-files").upload(filePath, file);
      const { error: recordError } = uploadError ? { error: uploadError } : await supabase.from("complaint_files").insert({
        complaint_id: complaintId,
        file_name: file.name,
        file_path: filePath,
        file_type: file.type,
        file_size: file.size,
      });
      if (recordError) failedFiles.push(file.name);
    }
    if (failedFiles.length) problems.push(`These files didn't upload: ${failedFiles.join(", ")}.`);

    // The function classifies the complaint and saves the result on it.
    const { error: aiError } = await supabase.functions.invoke("analyze-complaint", {
      body: { complaint_id: complaintId },
    });
    if (aiError) {
      problems.push(`The AI review didn't run: ${await functionErrorMessage(aiError)} You can run it again from your dashboard.`);
    }

    // Only one toast shows at a time, so report everything in one.
    toast(problems.length
      ? { title: "Complaint submitted, with a problem", description: problems.join(" "), variant: "destructive" }
      : { title: "Complaint submitted", description: "The AI has reviewed it and sent it to the right department." });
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

              {/* File Attachments */}
              <div className="space-y-2">
                <Label>Attachments (optional)</Label>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={files.length >= MAX_FILES}>
                    <Paperclip className="h-4 w-4 mr-1" />Attach Files
                  </Button>
                  <span className="text-xs text-muted-foreground">{files.length}/{MAX_FILES} files • JPG, PNG, WebP, PDF up to 5MB</span>
                </div>
                <input ref={fileInputRef} type="file" accept={ALLOWED_TYPES.join(",")} multiple className="hidden" onChange={handleFileChange} />
                {files.length > 0 && (
                  <div className="space-y-2 mt-2">
                    {files.map((f, i) => (
                      <div key={i} className="flex items-center gap-2 rounded-md border border-border/50 bg-muted/30 px-3 py-2 text-sm">
                        <FileIcon className="h-4 w-4 text-muted-foreground shrink-0" />
                        <span className="truncate flex-1">{f.name}</span>
                        <span className="text-xs text-muted-foreground shrink-0">{(f.size / 1024).toFixed(0)}KB</span>
                        <button type="button" onClick={() => removeFile(i)} className="text-muted-foreground hover:text-destructive">
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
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
