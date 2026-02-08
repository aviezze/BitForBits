import { useEffect, useState } from "react";
import { Navigate, Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Navbar } from "@/components/Navbar";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Loader2, CheckCircle, Clock, Circle, FileText, Plus, Brain } from "lucide-react";
import { motion } from "framer-motion";
import { DeleteConfirmDialog } from "@/components/DeleteConfirmDialog";

interface Complaint {
  id: string;
  title: string;
  description: string;
  category: string;
  status: string;
  student_hostel: string;
  assigned_hostel: string | null;
  assigned_department: string | null;
  ai_summary: string | null;
  ai_processed_at: string | null;
  created_at: string;
  user_id: string;
}

interface Event {
  id: string;
  title: string;
  description: string;
  location: string;
  event_date: string;
}

export default function OperatorDashboard() {
  const { user, profile, loading } = useAuth();
  const { toast } = useToast();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [newStatus, setNewStatus] = useState("");
  const [filter, setFilter] = useState("all");
  const [activeTab, setActiveTab] = useState<"complaints" | "events">("complaints");

  useEffect(() => {
    if (user && profile?.role === 'operator') {
      Promise.all([
        supabase.from("complaints").select("*").order("created_at", { ascending: false }),
        supabase.from("events").select("*").order("event_date", { ascending: false }),
      ]).then(([complaintsRes, eventsRes]) => {
        setComplaints((complaintsRes.data as Complaint[]) || []);
        setEvents((eventsRes.data as Event[]) || []);
        setLoadingData(false);
      });
    }
  }, [user, profile]);

  if (loading) return <div className="flex min-h-screen items-center justify-center bg-background"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!user || !profile) return <Navigate to="/auth" replace />;
  if (profile.role !== 'operator') return <Navigate to="/dashboard" replace />;

  const filtered = filter === 'all' ? complaints : complaints.filter(c => c.status === filter);
  const stats = {
    total: complaints.length,
    pending: complaints.filter(c => c.status === 'pending').length,
    inProgress: complaints.filter(c => c.status === 'in-progress').length,
    resolved: complaints.filter(c => c.status === 'resolved').length,
  };

  const handleUpdate = async (complaintId: string, oldStatus: string) => {
    if (!comment.trim() || !newStatus) return;
    await supabase.from("complaint_updates").insert({
      complaint_id: complaintId, authority_id: user.id, comment: comment.trim(), old_status: oldStatus, new_status: newStatus,
    } as any);
    await supabase.from("complaints").update({ status: newStatus } as any).eq("id", complaintId);
    setComplaints(prev => prev.map(c => c.id === complaintId ? { ...c, status: newStatus } : c));
    toast({ title: "Complaint updated" });
    setUpdatingId(null); setComment(""); setNewStatus("");
  };

  const handleDeleteComplaint = async (id: string) => {
    const { error } = await supabase.from("complaints").delete().eq("id", id);
    if (error) { toast({ title: "Error", description: "Failed to delete complaint.", variant: "destructive" }); return; }
    setComplaints(prev => prev.filter(c => c.id !== id));
    toast({ title: "Complaint deleted successfully" });
  };

  const handleDeleteEvent = async (id: string) => {
    const { error } = await supabase.from("events").delete().eq("id", id);
    if (error) { toast({ title: "Error", description: "Failed to delete event.", variant: "destructive" }); return; }
    setEvents(prev => prev.filter(e => e.id !== id));
    toast({ title: "Event deleted successfully" });
  };

  const statusIcon = (s: string) => s === 'resolved' ? <CheckCircle className="h-4 w-4 text-success" /> : s === 'in-progress' ? <Clock className="h-4 w-4 text-warning" /> : <Circle className="h-4 w-4 text-muted-foreground" />;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="font-display text-3xl font-bold">Operator Dashboard</h1>
            <p className="text-muted-foreground">System-wide complaint management</p>
          </div>
          <Button variant="gradient" asChild><Link to="/events/new"><Plus className="mr-2 h-4 w-4" />Create Event</Link></Button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[
            { label: "Total", value: stats.total, icon: FileText },
            { label: "Pending", value: stats.pending, icon: Circle },
            { label: "In Progress", value: stats.inProgress, icon: Clock },
            { label: "Resolved", value: stats.resolved, icon: CheckCircle },
          ].map((item, i) => (
            <motion.div key={item.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }}>
              <Card className="glass-card"><CardContent className="p-4">
                <div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">{item.label}</p><item.icon className="h-4 w-4 text-muted-foreground" /></div>
                <p className="font-display text-2xl font-bold mt-1">{item.value}</p>
              </CardContent></Card>
            </motion.div>
          ))}
        </div>

        {/* Tab switcher */}
        <div className="flex gap-2 mb-6">
          <Button variant={activeTab === "complaints" ? "gradient" : "outline"} onClick={() => setActiveTab("complaints")}>Complaints</Button>
          <Button variant={activeTab === "events" ? "gradient" : "outline"} onClick={() => setActiveTab("events")}>Events</Button>
        </div>

        {activeTab === "complaints" && (
          <Card className="glass-card">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="font-display">All Complaints</CardTitle>
              <Select value={filter} onValueChange={setFilter}>
                <SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="in-progress">In Progress</SelectItem>
                  <SelectItem value="resolved">Resolved</SelectItem>
                </SelectContent>
              </Select>
            </CardHeader>
            <CardContent>
              {loadingData ? <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div> :
              filtered.length === 0 ? <p className="text-center text-muted-foreground py-8">No complaints found.</p> :
              <div className="space-y-4">
                {filtered.map((c, i) => (
                  <motion.div key={c.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }}
                    className="rounded-lg border border-border/50 bg-muted/30 p-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">{statusIcon(c.status)}<h3 className="font-medium">{c.title}</h3></div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="capitalize">{c.status}</Badge>
                        <DeleteConfirmDialog title="Delete Complaint" onConfirm={() => handleDeleteComplaint(c.id)} />
                      </div>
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
                            <SelectItem value="pending">Pending</SelectItem>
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
                      <Button variant="outline" size="sm" onClick={() => setUpdatingId(c.id)}>Update</Button>
                    )}
                  </motion.div>
                ))}
              </div>}
            </CardContent>
          </Card>
        )}

        {activeTab === "events" && (
          <Card className="glass-card">
            <CardHeader><CardTitle className="font-display">All Events</CardTitle></CardHeader>
            <CardContent>
              {loadingData ? <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div> :
              events.length === 0 ? <p className="text-center text-muted-foreground py-8">No events found.</p> :
              <div className="space-y-4">
                {events.map((e, i) => (
                  <motion.div key={e.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }}
                    className="rounded-lg border border-border/50 bg-muted/30 p-4">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-medium">{e.title}</h3>
                      <DeleteConfirmDialog title="Delete Event" onConfirm={() => handleDeleteEvent(e.id)} />
                    </div>
                    <p className="text-sm text-muted-foreground mb-2">{e.description}</p>
                    <p className="text-xs text-muted-foreground">{e.location} • {new Date(e.event_date).toLocaleDateString()}</p>
                  </motion.div>
                ))}
              </div>}
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
