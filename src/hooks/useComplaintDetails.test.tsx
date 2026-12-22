import { describe, it, expect, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

const fake = vi.hoisted(() => ({ signedPaths: [] as string[] }));
vi.mock("@/integrations/supabase/client", async () => {
  const { makeFakeSupabase } = await import("@/test/fakeSupabase");
  const db = makeFakeSupabase(table => table === "complaint_files"
    ? { data: [{ id: "f1", complaint_id: "c1", file_name: "fan.jpg", file_path: "c1/1-fan.jpg", file_type: "image/jpeg" }], error: null }
    : { data: [{ id: "u1", complaint_id: "c1", comment: "On it", old_status: "pending", new_status: "in-progress", created_at: "", authority_id: "w" }], error: null });
  return {
    supabase: {
      from: db.query,
      storage: {
        from: () => ({
          createSignedUrls: async (paths: string[]) => {
            fake.signedPaths.push(...paths);
            return { data: paths.map(p => ({ path: p, signedUrl: `https://files.example/${p}?token=x`, error: null })), error: null };
          },
        }),
      },
    },
  };
});

import { useComplaintDetails } from "./useComplaintDetails";

describe("useComplaintDetails", () => {
  it("loads attachments with signed links, and the updates", async () => {
    const { result } = renderHook(() => useComplaintDetails(["c1"]));
    await waitFor(() => expect(result.current.attachments.c1).toHaveLength(1));
    expect(fake.signedPaths).toEqual(["c1/1-fan.jpg"]);
    expect(result.current.attachments.c1[0].url).toBe("https://files.example/c1/1-fan.jpg?token=x");
    expect(result.current.updates.c1[0].comment).toBe("On it");
  });
});
