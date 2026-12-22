import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Attachments, UpdateTimeline } from "./ComplaintDetails";

describe("Attachments", () => {
  it("links each file to its signed URL and previews images", () => {
    render(<Attachments files={[
      { id: "1", complaint_id: "c", name: "fan.jpg", type: "image/jpeg", url: "https://files.example/fan?token=a" },
      { id: "2", complaint_id: "c", name: "bill.pdf", type: "application/pdf", url: "https://files.example/bill?token=b" },
      { id: "3", complaint_id: "c", name: "gone.png", type: "image/png", url: null },
    ]} />);
    expect(screen.getByAltText("fan.jpg").closest("a")).toHaveAttribute("href", "https://files.example/fan?token=a");
    expect(screen.getByText("bill.pdf").closest("a")).toHaveAttribute("href", "https://files.example/bill?token=b");
    expect(screen.getByText("gone.png").closest("a")).toBeNull();
  });

  it("shows nothing when there are no files", () => {
    const { container } = render(<Attachments files={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("UpdateTimeline", () => {
  it("shows each comment with its status change", () => {
    render(<UpdateTimeline updates={[{
      id: "u", complaint_id: "c", authority_id: "w", comment: "Electrician coming at 4", old_status: "pending",
      new_status: "in-progress", created_at: "2026-12-22T10:00:00Z",
    }]} />);
    expect(screen.getByText("Electrician coming at 4")).toBeInTheDocument();
    expect(screen.getByText(/Pending → In Progress/)).toBeInTheDocument();
  });
});
