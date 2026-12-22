import { FileText, ImageIcon, MessageSquare } from "lucide-react";
import type { Attachment, ComplaintUpdate } from "@/hooks/useComplaintDetails";

const statusLabel = (s: string | null) =>
  s === "in-progress" ? "In Progress" : s ? s[0].toUpperCase() + s.slice(1) : "None";

export function Attachments({ files }: { files?: Attachment[] }) {
  if (!files?.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {files.map(f => {
        const isImage = f.type.startsWith("image/");
        const preview = isImage && f.url ? (
          <img src={f.url} alt={f.name} className="h-16 w-16 rounded-md border border-border/50 object-cover" />
        ) : (
          <span className="flex items-center gap-1.5 rounded-md border border-border/50 bg-muted/40 px-2.5 py-1.5 text-xs">
            {isImage ? <ImageIcon className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
            <span className="max-w-[10rem] truncate">{f.name}</span>
          </span>
        );
        return f.url ? (
          <a key={f.id} href={f.url} target="_blank" rel="noopener noreferrer" title={f.name} className="transition-opacity hover:opacity-80">
            {preview}
          </a>
        ) : (
          <span key={f.id} title={`${f.name} could not be loaded`} className="opacity-50">{preview}</span>
        );
      })}
    </div>
  );
}

export function UpdateTimeline({ updates }: { updates?: ComplaintUpdate[] }) {
  if (!updates?.length) return null;
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <MessageSquare className="h-3.5 w-3.5" />Updates
      </p>
      <ol className="space-y-2 border-l border-border/60 pl-3">
        {updates.map(u => (
          <li key={u.id} className="text-sm">
            <p className="text-xs text-muted-foreground">
              {new Date(u.created_at).toLocaleString()}
              {u.new_status && u.new_status !== u.old_status && ` · ${statusLabel(u.old_status)} → ${statusLabel(u.new_status)}`}
            </p>
            <p className="whitespace-pre-wrap break-words">{u.comment}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
