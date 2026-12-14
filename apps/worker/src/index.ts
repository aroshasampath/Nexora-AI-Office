import { createApp } from "./app";
import { supabaseStore, type Env } from "./store";
import { supabasePhase3Store } from "./phase3_store";
import { supabasePhase4Store } from "./phase4_store";
import { supabasePhase5Store } from "./phase5_store";
import { supabasePhase6Store } from "./phase6_store";
import { runScheduledTick } from "./cron";

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = env.ALLOWED_ORIGIN ?? "";
    const cors = {
      "access-control-allow-origin": origin,
      "access-control-allow-headers": "authorization, content-type",
      "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      vary: "origin",
    };
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const res = await createApp(supabaseStore(env), {
      allowedOwnerEmails: env.ALLOWED_OWNER_EMAILS,
      byokEncryptionKey: env.BYOK_ENCRYPTION_KEY,
      geminiApiKey: env.GEMINI_API_KEY,
      defaultModel: env.GEMINI_DEFAULT_MODEL,
      p3: supabasePhase3Store(env),
      p4: supabasePhase4Store(env),
      p5: supabasePhase5Store(env),
      p6: supabasePhase6Store(env),
    })(req);
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
    return out;
  },

  async scheduled(_event: unknown, env: Env): Promise<void> {
    const store = supabaseStore(env);
    const p3 = supabasePhase3Store(env);
    const orgIds = await p3.listAllActiveOrgIds();
    for (const orgId of orgIds) {
      await runScheduledTick(store, p3, orgId);
    }
  },
};
