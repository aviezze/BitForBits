import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const DEPARTMENTS = [
  "Electrical", "Plumbing", "Carpentry", "Cleaning",
  "Internet/WiFi", "Furniture", "Safety", "Administration", "Other"
];

const CONFIDENCE_LEVELS = { low: 30, medium: 60, high: 90 };

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { title, description, category } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const prompt = `You are a campus complaint analysis system for BITS Pilani university hostels.

Given a student complaint, you must:
1. Classify which department should handle it from this list: ${DEPARTMENTS.join(", ")}
2. Write a short professional summary (2-4 lines, neutral tone, no slang)
3. Rate your classification confidence as a percentage (0-100)

Complaint:
Title: ${title}
Category: ${category}
Description: ${description}`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: "You are an expert campus complaint classifier. Return structured output via tool calls only." },
          { role: "user", content: prompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "classify_complaint",
              description: "Classify and summarize a campus complaint",
              parameters: {
                type: "object",
                properties: {
                  assigned_department: {
                    type: "string",
                    enum: DEPARTMENTS,
                    description: "The department that should handle this complaint"
                  },
                  ai_summary: {
                    type: "string",
                    description: "A short 2-4 line professional summary of the complaint"
                  },
                  confidence: {
                    type: "number",
                    description: "Classification confidence percentage 0-100"
                  }
                },
                required: ["assigned_department", "ai_summary", "confidence"],
                additionalProperties: false
              }
            }
          }
        ],
        tool_choice: { type: "function", function: { name: "classify_complaint" } },
      }),
    });

    if (!response.ok) {
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limited, please try again later." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error(`AI gateway returned ${response.status}`);
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) throw new Error("No tool call in AI response");

    const result = JSON.parse(toolCall.function.arguments);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("analyze-complaint error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
