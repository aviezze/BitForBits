import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { makeFakeSupabase } from "@/test/fakeSupabase";

const fake = vi.hoisted(() => ({ db: null as ReturnType<typeof makeFakeSupabase> | null }));
vi.mock("@/integrations/supabase/client", async () => {
  const { makeFakeSupabase } = await import("@/test/fakeSupabase");
  fake.db = makeFakeSupabase(() => ({
    data: [{ id: "e1", title: "Coding night", description: "d", location: "LTC", event_date: "2030-01-01T18:00:00Z", created_at: "" }],
    error: null,
  }));
  return { supabase: { from: fake.db.query, auth: { signOut: vi.fn() } } };
});
// The same object every render, like the real hook between auth changes.
const auth = vi.hoisted(() => ({ user: { id: "u1" }, profile: { role: "student" }, loading: false }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth }));

import Events from "./Events";

describe("Events page", () => {
  it("asks only for events from today onwards", async () => {
    render(<MemoryRouter><Events /></MemoryRouter>);
    expect(await screen.findByText("Coding night")).toBeInTheDocument();
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    expect(fake.db!.log).toContain(`events.gte("event_date", "${midnight.toISOString()}")`);
  });
});
