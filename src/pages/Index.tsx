import { useEffect, useState } from "react";
import { Navigate, Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Navbar } from "@/components/Navbar";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, AlertTriangle, FileText, Clock, CheckCircle, Circle, Brain } from "lucide-react";
import { motion } from "framer-motion";
import { AIReviewCard } from "@/components/AIReviewCard";
import { Attachments, UpdateTimeline } from "@/components/ComplaintDetails";
import { useComplaintDetails } from "@/hooks/useComplaintDetails";
import { useToast } from "@/hooks/use-toast";
import { functionErrorMessage } from "@/lib/functionError";

interface Complaint {
  id: string;
  title: string;
  category: string;
  status: string;
  created_at: string;
  student_hostel: string;
  ai_summary: string | null;
  assigned_department: string | null;
  ai_classification_confidence: number | null;
}

export default function Dashboard() {
  const { user, profile, loading } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const { toast } = useToast();
  const { attachments, updates } = useComplaintDetails(complaints.map(c => c.id));

  useEffect(() => {
    if (user) {
      supabase.from("complaints").select("*").eq("user_id", user.id).order("created_at", { ascending: false })
        .then(({ data }) => { setComplaints((data as Complaint[]) || []); setLoadingData(false); });
    }
  }, [user]);

  if (loading) return <div className="flex min-h-screen items-center justify-center bg-background"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!user) return <Navigate to="/auth" replace />;
  if (profile?.role === 'authority') return <Navigate to="/authority" replace />;
  if (profile?.role === 'operator') return <Navigate to="/operator" replace />;

  const stats = {
    total: complaints.length,
    pending: complaints.filter(c => c.status === 'pending').length,
    inProgress: complaints.filter(c => c.status === 'in-progress').length,
    resolved: complaints.filter(c => c.status === 'resolved').length,
  };

  // For complaints the AI couldn't review when they were filed.
  const runAIReview = async (id: string) => {
    setReviewingId(id);
    const { data, error } = await supabase.functions.invoke("analyze-complaint", { body: { complaint_id: id } });
    setReviewingId(null);
    if (error) {
      toast({ title: "AI review didn't run", description: await functionErrorMessage(error), variant: "destructive" });
      return;
    }
    setComplaints(prev => prev.map(c => c.id === id ? {
      ...c,
      ai_summary: data.ai_summary,
      assigned_department: data.assigned_department,
      ai_classification_confidence: Math.round(data.confidence),
    } : c));
  };

  const statusIcon = (s: string) => {
    if (s === 'resolved') return <CheckCircle className="h-4 w-4 text-success" />;
    if (s === 'in-progress') return <Clock className="h-4 w-4 text-warning" />;
    return <Circle className="h-4 w-4 text-muted-foreground" />;
  };

  const statusVariant = (s: string) => {
    if (s === 'resolved') return 'default' as const;
    if (s === 'in-progress') return 'secondary' as const;
    return 'outline' as const;
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="font-display text-3xl font-bold">Dashboard</h1>
            <p className="text-muted-foreground">Welcome back{profile?.full_name ? `, ${profile.full_name}` : ''}</p>
          </div>
          <Button variant="gradient" asChild>
            <Link to="/complaint/new"><FileText className="mr-2 h-4 w-4" />File Complaint</Link>
          </Button>
        </div>

        {!profile?.student_hostel && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="mb-6 flex items-center gap-3 rounded-lg border border-warning/50 bg-warning/10 p-4">
            <AlertTriangle className="h-5 w-5 text-warning" />
            <p className="text-sm">Please select your hostel in <Link to="/settings" className="text-primary hover:underline font-medium">Settings</Link> before filing complaints.</p>
          </motion.div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[
            { label: "Total", value: stats.total, icon: FileText },
            { label: "Pending", value: stats.pending, icon: Circle },
            { label: "In Progress", value: stats.inProgress, icon: Clock },
            { label: "Resolved", value: stats.resolved, icon: CheckCircle },
          ].map((item, i) => (
            <motion.div key={item.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }}>
              <Card className="glass-card">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">{item.label}</p>
                    <item.icon className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <p className="font-display text-2xl font-bold mt-1">{item.value}</p>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        <Card className="glass-card">
          <CardHeader>
            <CardTitle className="font-display">Your Complaints</CardTitle>
          </CardHeader>
          <CardContent>
            {loadingData ? (
              <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
            ) : complaints.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No complaints filed yet. Click "File Complaint" to get started.</p>
            ) : (
              <div className="space-y-3">
                {complaints.map(c => (
                  <div key={c.id} className="rounded-lg border border-border/50 bg-muted/30 p-4">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-3">
                        {statusIcon(c.status)}
                        <div>
                          <p className="font-medium">{c.title}</p>
                          <p className="text-xs text-muted-foreground">{c.category} • {c.student_hostel} • {new Date(c.created_at).toLocaleDateString()}</p>
                        </div>
                      </div>
                      <Badge variant={statusVariant(c.status)} className="capitalize">{c.status}</Badge>
                    </div>
                    <div className="mt-3 space-y-3">
                      <AIReviewCard
                        aiSummary={c.ai_summary}
                        assignedDepartment={c.assigned_department}
                        studentHostel={c.student_hostel}
                        confidence={c.ai_classification_confidence}
                        variant="student"
                      />
                      {!c.ai_summary && (
                        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                          <span>The AI hasn't reviewed this complaint yet.</span>
                          <Button variant="outline" size="sm" onClick={() => runAIReview(c.id)} disabled={reviewingId === c.id}>
                            {reviewingId === c.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Brain className="mr-2 h-4 w-4" />}
                            Run AI review
                          </Button>
                        </div>
                      )}
                      <Attachments files={attachments[c.id]} />
                      <UpdateTimeline updates={updates[c.id]} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
