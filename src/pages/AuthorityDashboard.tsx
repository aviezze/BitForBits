import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Navbar } from "@/components/Navbar";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Loader2, CheckCircle, Clock, Circle, Brain } from "lucide-react";
import { motion } from "framer-motion";

interface Complaint {
  id: string;
  title: string;
  description: string;
  category: string;
  status: string;
  student_hostel: string;
  created_at: string;
  user_id: string;
  ai_summary: string | null;
  assigned_department: string | null;
}

export default function AuthorityDashboard() {
  const { user, profile, loading } = useAuth();
  const { toast } = useToast();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [newStatus, setNewStatus] = useState("");

  useEffect(() => {
    if (user && profile?.role === 'authority') {
      supabase.from("complaints").select("*").order("created_at", { ascending: false })
        .then(({ data }) => { setComplaints((data as Complaint[]) || []); setLoadingData(false); });
    }
  }, [user, profile]);

  if (loading) return <div className="flex min-h-screen items-center justify-center bg-background"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!user || !profile) return <Navigate to="/auth" replace />;
  if (profile.role !== 'authority') return <Navigate to="/dashboard" replace />;

  const handleUpdate = async (complaintId: string, oldStatus: string) => {
    if (!comment.trim() || !newStatus) return;
    const { error } = await supabase.from("complaint_updates").insert({
      complaint_id: complaintId, authority_id: user.id, comment: comment.trim(), old_status: oldStatus, new_status: newStatus,
    } as any);
    if (!error) {
      await supabase.from("complaints").update({ status: newStatus } as any).eq("id", complaintId);
      setComplaints(prev => prev.map(c => c.id === complaintId ? { ...c, status: newStatus } : c));
      toast({ title: "Complaint updated" });
    }
    setUpdatingId(null); setComment(""); setNewStatus("");
  };

  const statusIcon = (s: string) => s === 'resolved' ? <CheckCircle className="h-4 w-4 text-success" /> : s === 'in-progress' ? <Clock className="h-4 w-4 text-warning" /> : <Circle className="h-4 w-4 text-muted-foreground" />;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="container mx-auto px-4 py-8">
        <h1 className="font-display text-3xl font-bold mb-2">Authority Dashboard</h1>
        <p className="text-muted-foreground mb-8">{profile.authority_role} — {profile.authority_hostel}</p>

        <Card className="glass-card">
          <CardHeader><CardTitle className="font-display">Assigned Complaints ({complaints.length})</CardTitle></CardHeader>
          <CardContent>
            {loadingData ? <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div> :
            complaints.length === 0 ? <p className="text-center text-muted-foreground py-8">No complaints assigned.</p> :
            <div className="space-y-4">
              {complaints.map((c, i) => (
                <motion.div key={c.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                  className="rounded-lg border border-border/50 bg-muted/30 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">{statusIcon(c.status)}<h3 className="font-medium">{c.title}</h3></div>
                    <Badge variant="outline" className="capitalize">{c.status}</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground mb-2">{c.description}</p>
                  <p className="text-xs text-muted-foreground mb-3">{c.category} • {c.student_hostel} • {new Date(c.created_at).toLocaleDateString()}</p>

                  {/* AI Analysis Section */}
                  {c.ai_summary && (
                    <div className="rounded-md border border-primary/20 bg-primary/5 p-3 mb-3">
                      <div className="flex items-center gap-2 mb-1.5">
                        <Brain className="h-4 w-4 text-primary" />
                        <span className="text-xs font-medium text-primary">AI Analysis</span>
                        {c.assigned_department && <Badge variant="secondary" className="text-xs">{c.assigned_department}</Badge>}
                      </div>
                      <p className="text-sm text-muted-foreground">{c.ai_summary}</p>
                    </div>
                  )}

                  {updatingId === c.id ? (
                    <div className="space-y-3 border-t border-border/50 pt-3">
                      <Select value={newStatus} onValueChange={setNewStatus}>
                        <SelectTrigger className="input-glow"><SelectValue placeholder="New status" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="in-progress">In Progress</SelectItem>
                          <SelectItem value="resolved">Resolved</SelectItem>
                        </SelectContent>
                      </Select>
                      <Textarea value={comment} onChange={e => setComment(e.target.value)} placeholder="Add a comment..." className="input-glow" />
                      <div className="flex gap-2">
                        <Button variant="gradient" size="sm" onClick={() => handleUpdate(c.id, c.status)}>Save</Button>
                        <Button variant="ghost" size="sm" onClick={() => setUpdatingId(null)}>Cancel</Button>
                      </div>
                    </div>
                  ) : (
                    <Button variant="outline" size="sm" onClick={() => setUpdatingId(c.id)}>Update Status</Button>
                  )}
                </motion.div>
              ))}
            </div>}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
