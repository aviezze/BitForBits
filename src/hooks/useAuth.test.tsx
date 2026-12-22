import { describe, it, expect, vi } from "vitest";
import { render, screen, act } from "@testing-library/react";

type AuthCallback = (event: string, session: { user: { id: string } } | null) => void;
const fake = vi.hoisted(() => ({
  onChange: null as AuthCallback | null,
  answerProfile: null as ((v: unknown) => void) | null,
  profileRequests: [] as string[],
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      onAuthStateChange: (cb: AuthCallback) => {
        fake.onChange = cb;
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
    from: () => ({
      select: () => ({
        eq: (_col: string, id: string) => ({
          maybeSingle: () => {
            fake.profileRequests.push(id);
            return new Promise(resolve => { fake.answerProfile = resolve; });
          },
        }),
      }),
    }),
  },
}));

import { AuthProvider, useAuth } from "./useAuth";

function Show() {
  const { user, profile, loading } = useAuth();
  return <p>{loading ? "loading" : `${user?.id ?? "no user"} / ${profile?.role ?? "no profile"}`}</p>;
}
const nextTick = () => act(() => new Promise(r => setTimeout(r, 0)));

describe("AuthProvider", () => {
  it("keeps loading until the profile has arrived, so pages don't redirect early", async () => {
    render(<AuthProvider><Show /></AuthProvider>);
    act(() => fake.onChange!("INITIAL_SESSION", { user: { id: "u1" } }));
    await nextTick();
    expect(fake.profileRequests).toEqual(["u1"]);
    expect(screen.getByText("loading")).toBeInTheDocument();

    await act(async () => fake.answerProfile!({ data: { id: "u1", role: "authority" } }));
    expect(screen.getByText("u1 / authority")).toBeInTheDocument();

    // A token refresh keeps the page as it is and doesn't fetch the profile again.
    act(() => fake.onChange!("TOKEN_REFRESHED", { user: { id: "u1" } }));
    await nextTick();
    expect(screen.getByText("u1 / authority")).toBeInTheDocument();
    expect(fake.profileRequests).toEqual(["u1"]);

    act(() => fake.onChange!("SIGNED_OUT", null));
    expect(screen.getByText("no user / no profile")).toBeInTheDocument();
  });

  it("stops loading straight away for a signed-out visitor", () => {
    render(<AuthProvider><Show /></AuthProvider>);
    act(() => fake.onChange!("INITIAL_SESSION", null));
    expect(screen.getByText("no user / no profile")).toBeInTheDocument();
  });
});
