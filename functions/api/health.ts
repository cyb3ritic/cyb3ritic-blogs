import { json } from "../_lib/http";
import type { Env } from "../_lib/types";

export const onRequestGet: PagesFunction<Env> = async (context) => {
  await context.env.DB.prepare("SELECT 1 AS ok").first();
  return json({ ok: true, db: "connected" });
};
