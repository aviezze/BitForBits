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
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Loader2, CheckCircle, Clock, Circle, FileText, Plus } from "lucide-react";
import { motion } from "framer-motion";
import { DeleteConfirmDialog } from "@/components/DeleteConfirmDialog";
import { AIReviewCard } from "@/components/AIReviewCard";
import { Attachments, UpdateTimeline } from "@/components/ComplaintDetails";
import { useComplaintDetails } from "@/hooks/useComplaintDetails";
import { HOSTELS } from "@/lib/constants";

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
  ai_classification_confidence: number | null;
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

interface Warden {
  email: string;
  full_name: string | null;
  authority_hostel: string;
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
  const [activeTab, setActiveTab] = useState<"complaints" | "events" | "wardens">("complaints");
  const [saving, setSaving] = useState(false);
  const [wardens, setWardens] = useState<Warden[]>([]);
  const [wardenEmail, setWardenEmail] = useState("");
  const [wardenHostel, setWardenHostel] = useState("");
  const [assigning, setAssigning] = useState(false);
  const { attachments, updates, addUpdate } = useComplaintDetails(complaints.map(c => c.id));

  useEffect(() => {
    if (user && profile?.role === 'operator') {
      Promise.all([
        supabase.from("complaints").select("*").order("created_at", { ascending: false }),
        supabase.from("events").select("*").order("event_date", { ascending: false }),
        supabase.rpc("list_wardens"),
      ]).then(([complaintsRes, eventsRes, wardensRes]) => {
        setComplaints((complaintsRes.data as Complaint[]) || []);
        setEvents((eventsRes.data as Event[]) || []);
        setWardens(wardensRes.data || []);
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

  // Changes the status and saves the comment together (see add_complaint_update).
  const handleUpdate = async (complaintId: string) => {
    if (!comment.trim() || !newStatus) {
      toast({ title: "Pick a status and add a comment", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { data, error } = await supabase.rpc("add_complaint_update", {
      p_complaint_id: complaintId, p_new_status: newStatus, p_comment: comment.trim(),
    });
    setSaving(false);
    if (error || !data) {
      toast({ title: "Update not saved", description: error?.message ?? "Please try again.", variant: "destructive" });
      return;
    }
    setComplaints(prev => prev.map(c => c.id === complaintId ? { ...c, status: newStatus } : c));
    addUpdate(data);
    toast({ title: "Complaint updated" });
    setUpdatingId(null); setComment(""); setNewStatus("");
  };

  // Attachments live in a folder named after the complaint. Remove the folder
  // first, so deleting a complaint doesn't leave its files behind in storage.
  const handleDeleteComplaint = async (id: string) => {
    const files = supabase.storage.from("complaint-files");
    const { data: folder, error: listError } = await files.list(id);
    const paths = (folder ?? []).map(f => `${id}/${f.name}`);
    const { error: removeError } = paths.length ? await files.remove(paths) : { error: null };
    if (listError || removeError) {
      toast({ title: "Error", description: "Couldn't delete the complaint's attachments, so the complaint was kept.", variant: "destructive" });
      return;
    }
    const { error } = await supabase.from("complaints").delete().eq("id", id);
    if (error) { toast({ title: "Error", description: "Failed to delete complaint.", variant: "destructive" }); return; }
    setComplaints(prev => prev.filter(c => c.id !== id));
    toast({ title: "Complaint deleted successfully" });
  };

  const reloadWardens = async () => {
    const { data } = await supabase.rpc("list_wardens");
    setWardens(data || []);
  };

  const handleSetWarden = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wardenEmail.trim() || !wardenHostel) {
      toast({ title: "Enter an email and pick a hostel", variant: "destructive" });
      return;
    }
    setAssigning(true);
    const { error } = await supabase.rpc("set_warden", { p_email: wardenEmail.trim(), p_hostel: wardenHostel });
    setAssigning(false);
    if (error) { toast({ title: "Couldn't assign the warden", description: error.message, variant: "destructive" }); return; }
    toast({ title: `${wardenEmail.trim()} is now the ${wardenHostel} warden` });
    setWardenEmail(""); setWardenHostel("");
    await reloadWardens();
  };

  const handleRemoveWarden = async (email: string) => {
    const { error } = await supabase.rpc("remove_warden", { p_email: email });
    if (error) { toast({ title: "Couldn't remove the warden", description: error.message, variant: "destructive" }); return; }
    toast({ title: `${email} is no longer a warden` });
    await reloadWardens();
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

        <div className="flex gap-2 mb-6">
          <Button variant={activeTab === "complaints" ? "gradient" : "outline"} onClick={() => setActiveTab("complaints")}>Complaints</Button>
          <Button variant={activeTab === "events" ? "gradient" : "outline"} onClick={() => setActiveTab("events")}>Events</Button>
          <Button variant={activeTab === "wardens" ? "gradient" : "outline"} onClick={() => setActiveTab("wardens")}>Wardens</Button>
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

                    {/* Full AI metadata for operator */}
                    <AIReviewCard
                      aiSummary={c.ai_summary}
                      assignedDepartment={c.assigned_department}
                      studentHostel={c.student_hostel}
                      confidence={c.ai_classification_confidence}
                      aiProcessedAt={c.ai_processed_at}
                      variant="operator"
                    />
                    <div className="space-y-3 mt-3 empty:hidden">
                      <Attachments files={attachments[c.id]} />
                      <UpdateTimeline updates={updates[c.id]} />
                    </div>

                    {updatingId === c.id ? (
                      <div className="space-y-3 border-t border-border/50 pt-3 mt-3">
                        <Select value={newStatus} onValueChange={setNewStatus}>
                          <SelectTrigger className="input-glow"><SelectValue placeholder="New status" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pending">Pending</SelectItem>
                            <SelectItem value="in-progress">In Progress</SelectItem>
                            <SelectItem value="resolved">Resolved</SelectItem>
                          </SelectContent>
                        </Select>
                        <Textarea value={comment} onChange={e => setComment(e.target.value)} placeholder="Add a comment..." className="input-glow" maxLength={1000} />
                        <div className="flex gap-2">
                          <Button variant="gradient" size="sm" onClick={() => handleUpdate(c.id)} disabled={saving}>
                            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setUpdatingId(null)}>Cancel</Button>
                        </div>
                      </div>
                    ) : (
                      <Button variant="outline" size="sm" className="mt-3" onClick={() => setUpdatingId(c.id)}>Update</Button>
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

        {activeTab === "wardens" && (
          <Card className="glass-card">
            <CardHeader><CardTitle className="font-display">Wardens</CardTitle></CardHeader>
            <CardContent className="space-y-6">
              <form onSubmit={handleSetWarden} className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  A warden sees and updates the complaints from their hostel. The person needs to have signed up first.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input value={wardenEmail} onChange={e => setWardenEmail(e.target.value)} placeholder="Their BITS email" type="email" className="input-glow sm:flex-1" />
                  <Select value={wardenHostel} onValueChange={setWardenHostel}>
                    <SelectTrigger className="input-glow sm:w-[180px]"><SelectValue placeholder="Hostel" /></SelectTrigger>
                    <SelectContent>{HOSTELS.map(h => <SelectItem key={h} value={h}>{h}</SelectItem>)}</SelectContent>
                  </Select>
                  <Button type="submit" variant="gradient" disabled={assigning}>
                    {assigning && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Make warden
                  </Button>
                </div>
              </form>
              {wardens.length === 0 ? <p className="text-center text-muted-foreground py-4">No wardens yet.</p> :
              <div className="space-y-2">
                {wardens.map(w => (
                  <div key={w.email} className="flex items-center justify-between rounded-lg border border-border/50 bg-muted/30 px-4 py-3">
                    <div>
                      <p className="font-medium">{w.authority_hostel}</p>
                      <p className="text-xs text-muted-foreground">{w.full_name ? `${w.full_name} • ` : ""}{w.email}</p>
                    </div>
                    <DeleteConfirmDialog
                      title="Remove warden"
                      description={`${w.email} will go back to a student account and stop seeing ${w.authority_hostel}'s complaints.`}
                      onConfirm={() => handleRemoveWarden(w.email)}
                      confirmLabel="Remove"
                    />
                  </div>
                ))}
              </div>}
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
