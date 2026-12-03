import { createApp } from "./app";
import { supabaseStore, type Env } from "./store";

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = env.ALLOWED_ORIGIN ?? "";
    const cors = {
      "access-control-allow-origin": origin,
      "access-control-allow-headers": "authorization, content-type",
      "access-control-allow-methods": "GET, POST, PATCH, OPTIONS",
      vary: "origin",
    };
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const res = await createApp(supabaseStore(env), {
      geminiApiKey: env.GEMINI_API_KEY,
      defaultModel: env.GEMINI_DEFAULT_MODEL,
    })(req);
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
    return out;
  },
};

