import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type ComplaintUpdate = Tables<"complaint_updates">;
export interface Attachment {
  id: string;
  complaint_id: string;
  name: string;
  type: string;
  url: string | null; // signed link, valid for an hour
}

const LINK_LIFETIME_SECONDS = 60 * 60;

function byComplaint<T extends { complaint_id: string }>(rows: T[]) {
  const out: Record<string, T[]> = {};
  for (const r of rows) (out[r.complaint_id] ??= []).push(r);
  return out;
}

// Loads the attachments and status updates for a list of complaints. The
// database only returns the ones the signed-in user is allowed to see, and
// files are private, so each one gets a short-lived signed link.
export function useComplaintDetails(complaintIds: string[]) {
  const [attachments, setAttachments] = useState<Record<string, Attachment[]>>({});
  const [updates, setUpdates] = useState<Record<string, ComplaintUpdate[]>>({});
  const key = complaintIds.join(",");

  useEffect(() => {
    const ids = key ? key.split(",") : [];
    if (ids.length === 0) return;
    let cancelled = false;
    (async () => {
      const [filesRes, updatesRes] = await Promise.all([
        supabase.from("complaint_files").select("id, complaint_id, file_name, file_path, file_type").in("complaint_id", ids),
        supabase.from("complaint_updates").select("*").in("complaint_id", ids).order("created_at"),
      ]);
      const files = filesRes.data ?? [];
      const signed = files.length
        ? (await supabase.storage.from("complaint-files").createSignedUrls(files.map(f => f.file_path), LINK_LIFETIME_SECONDS)).data ?? []
        : [];
      const urlFor = new Map(signed.map(s => [s.path, s.error ? null : s.signedUrl]));
      if (cancelled) return;
      setAttachments(byComplaint(files.map(f => ({
        id: f.id, complaint_id: f.complaint_id, name: f.file_name, type: f.file_type, url: urlFor.get(f.file_path) ?? null,
      }))));
      setUpdates(byComplaint(updatesRes.data ?? []));
    })();
    return () => { cancelled = true; };
  }, [key]);

  const addUpdate = useCallback((u: ComplaintUpdate) => {
    setUpdates(prev => ({ ...prev, [u.complaint_id]: [...(prev[u.complaint_id] ?? []), u] }));
  }, []);

  return { attachments, updates, addUpdate };
}
