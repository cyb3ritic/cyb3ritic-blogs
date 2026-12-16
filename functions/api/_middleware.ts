import { getCorsHeaders, json } from "../_lib/http";
import type { Env } from "../_lib/types";

export const onRequest: PagesFunction<Env> = async (context) => {
  const corsHeaders = getCorsHeaders(context.request, context.env);

  if (context.request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  try {
    const response = await context.next();
    const merged = new Headers(response.headers);
    corsHeaders.forEach((value, key) => merged.set(key, value));
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: merged,
    });
  } catch (err) {
    console.error("Unhandled API error:", err);
    return json({ ok: false, error: "Internal server error" }, 500, corsHeaders);
  }
};
