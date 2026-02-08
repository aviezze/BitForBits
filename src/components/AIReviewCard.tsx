import { Badge } from "@/components/ui/badge";
import { Brain, Building2, Home, Gauge } from "lucide-react";

interface AIReviewCardProps {
  aiSummary: string | null;
  assignedDepartment: string | null;
  studentHostel?: string | null;
  confidence?: number | null;
  aiProcessedAt?: string | null;
  variant: "student" | "authority" | "operator";
}

function getConfidenceLabel(confidence: number | null | undefined): { label: string; color: string } {
  if (!confidence || confidence < 40) return { label: "Low", color: "bg-destructive/20 text-destructive border-destructive/30" };
  if (confidence < 75) return { label: "Medium", color: "bg-warning/20 text-warning border-warning/30" };
  return { label: "High", color: "bg-success/20 text-success border-success/30" };
}

export function AIReviewCard({ aiSummary, assignedDepartment, studentHostel, confidence, aiProcessedAt, variant }: AIReviewCardProps) {
  if (!aiSummary && !assignedDepartment) return null;

  const conf = getConfidenceLabel(confidence);

  return (
    <div className="rounded-md border border-primary/20 bg-primary/5 p-3 space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <Brain className="h-4 w-4 text-primary shrink-0" />
        <span className="text-xs font-semibold text-primary uppercase tracking-wide">AI Review</span>
        <Badge className={`text-xs border ${conf.color}`}>
          <Gauge className="h-3 w-3 mr-1" />
          {conf.label} Confidence
        </Badge>
      </div>

      {assignedDepartment && (
        <div className="flex items-center gap-2 text-sm">
          <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-muted-foreground">Department:</span>
          <Badge variant="secondary" className="text-xs">{assignedDepartment}</Badge>
        </div>
      )}

      {(variant === "student" || variant === "operator") && studentHostel && (
        <div className="flex items-center gap-2 text-sm">
          <Home className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-muted-foreground">Hostel:</span>
          <span className="text-sm font-medium">{studentHostel}</span>
        </div>
      )}

      {aiSummary && (
        <p className="text-sm text-muted-foreground leading-relaxed">{aiSummary}</p>
      )}

      {variant === "operator" && aiProcessedAt && (
        <p className="text-xs text-muted-foreground/60">
          Processed: {new Date(aiProcessedAt).toLocaleString()}
        </p>
      )}
    </div>
  );
}
