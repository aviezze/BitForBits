import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const fake = vi.hoisted(() => ({
  signIn: vi.fn(async () => ({ data: {}, error: { message: "Invalid login credentials" } })),
  signUp: vi.fn(async () => ({ data: { session: null }, error: null })),
  reset: vi.fn(async () => ({ data: {}, error: null })),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signInWithPassword: fake.signIn, signUp: fake.signUp, resetPasswordForEmail: fake.reset, signOut: vi.fn() } },
}));
// The same object every render, like the real hook between auth changes.
const auth = vi.hoisted(() => ({ user: null, profile: null, loading: false }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth }));

import Auth from "./Auth";

function fillAndSubmit(email: string, password: string | null, button: string) {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  if (password !== null) fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: button }));
}

describe("Auth page", () => {
  beforeEach(() => { fake.signIn.mockClear(); fake.signUp.mockClear(); fake.reset.mockClear(); });

  it("lets existing accounts sign in even if they predate the sign-up rules", async () => {
    render(<MemoryRouter><Auth /></MemoryRouter>);
    // A non-BITS admin account and a 6-character password from before the 8-character rule.
    fillAndSubmit("admin@example.com", "abc123", "Sign In");
    await waitFor(() => expect(fake.signIn).toHaveBeenCalledWith({ email: "admin@example.com", password: "abc123" }));
  });

  it("sends a reset link to any address", async () => {
    render(<MemoryRouter><Auth /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
    fillAndSubmit("admin@example.com", null, "Send Reset Link");
    await waitFor(() => expect(fake.reset).toHaveBeenCalled());
  });

  it("applies the sign-up rules to new accounts only", async () => {
    render(<MemoryRouter><Auth /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Sign Up" }));
    fillAndSubmit("someone@gmail.com", "longenough1", "Sign Up");
    fillAndSubmit("f20240001@pilani.bits-pilani.ac.in", "short1", "Sign Up");
    await new Promise(r => setTimeout(r, 20));
    expect(fake.signUp).not.toHaveBeenCalled();

    fillAndSubmit("f20240001@pilani.bits-pilani.ac.in", "longenough1", "Sign Up");
    await waitFor(() => expect(fake.signUp).toHaveBeenCalledTimes(1));
  });
});
