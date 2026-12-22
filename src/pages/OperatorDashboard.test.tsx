import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const fake = vi.hoisted(() => ({ log: [] as string[], removeFails: false }));
vi.mock("@/integrations/supabase/client", async () => {
  const { makeFakeSupabase } = await import("@/test/fakeSupabase");
  const complaint = {
    id: "c1", title: "Broken fan", description: "Fan in 214", category: "Electrical", status: "pending",
    student_hostel: "Budh", assigned_hostel: "Budh", assigned_department: null, ai_summary: null,
    ai_processed_at: null, ai_classification_confidence: null, created_at: "2026-12-22T10:00:00Z", user_id: "s1",
  };
  const db = makeFakeSupabase(table => ({ data: table === "complaints" ? [complaint] : [], error: null }));
  fake.log = db.log;
  return {
    supabase: {
      from: db.query,
      rpc: async () => ({ data: [], error: null }),
      auth: { signOut: vi.fn() },
      storage: {
        from: () => ({
          list: async (folder: string) => {
            fake.log.push(`storage.list(${folder})`);
            return { data: [{ name: "1-fan.jpg" }, { name: "2-bill.pdf" }], error: null };
          },
          remove: async (paths: string[]) => {
            fake.log.push(`storage.remove(${paths.join(", ")})`);
            return fake.removeFails ? { data: null, error: { message: "nope" } } : { data: [], error: null };
          },
          createSignedUrls: async () => ({ data: [], error: null }),
        }),
      },
    },
  };
});
// The same object every render, like the real hook between auth changes.
const auth = vi.hoisted(() => ({ user: { id: "op" }, profile: { role: "operator" }, loading: false }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth }));

import OperatorDashboard from "./OperatorDashboard";

async function deleteTheComplaint() {
  render(<MemoryRouter><OperatorDashboard /></MemoryRouter>);
  await screen.findByText("Broken fan");
  fireEvent.click(document.querySelector("button.text-destructive")!);
  fireEvent.click(await screen.findByRole("button", { name: "Confirm Delete" }));
}

describe("Operator deleting a complaint", () => {
  beforeEach(() => { fake.log.length = 0; fake.removeFails = false; });

  it("removes the complaint's files from storage before deleting it", async () => {
    await deleteTheComplaint();
    await waitFor(() => expect(fake.log).toContain("complaints.delete()"));
    const removed = fake.log.indexOf("storage.remove(c1/1-fan.jpg, c1/2-bill.pdf)");
    expect(fake.log).toContain("storage.list(c1)");
    expect(removed).toBeGreaterThan(-1);
    expect(removed).toBeLessThan(fake.log.indexOf("complaints.delete()"));
  });

  it("keeps the complaint if its files couldn't be removed", async () => {
    fake.removeFails = true;
    await deleteTheComplaint();
    await waitFor(() => expect(fake.log.some(l => l.startsWith("storage.remove"))).toBe(true));
    await new Promise(r => setTimeout(r, 20));
    expect(fake.log).not.toContain("complaints.delete()");
  });
});
