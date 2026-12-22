import { FunctionsHttpError } from "@supabase/supabase-js";

// The analyze-complaint function explains what went wrong in its JSON reply.
export async function functionErrorMessage(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const body = await error.context.json();
      if (typeof body?.error === "string") return body.error;
    } catch {
      // not JSON, fall through
    }
  }
  return "Please try again in a minute.";
}
