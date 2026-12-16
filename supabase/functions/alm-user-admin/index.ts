import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authorization = req.headers.get("Authorization") || "";
    if (!authorization.startsWith("Bearer ")) return reply({ error: "Authentication required" }, 401);

    const callerClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await callerClient.auth.getUser();
    if (authError || !authData.user) return reply({ error: "Invalid session" }, 401);

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: caller, error: callerError } = await admin
      .from("app_users")
      .select("user_id,role,is_active")
      .eq("user_id", authData.user.id)
      .maybeSingle();
    if (callerError || !caller || caller.role !== "super_admin" || caller.is_active !== true) {
      return reply({ error: "Only an active Super Admin can invite ALM users." }, 403);
    }

    const body = await req.json();
    if (body?.action !== "invite") return reply({ error: "Unsupported action" }, 400);
    const display_name = String(body.display_name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const role = String(body.role || "");
    const project_ids = Array.isArray(body.project_ids) ? body.project_ids : [];
    if (!display_name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return reply({ error: "A valid name and email are required." }, 400);
    }
    if (!["project_manager", "full_access"].includes(role)) {
      return reply({ error: "Only Project Manager or Full Access can be invited here." }, 400);
    }
    if (role === "full_access" && project_ids.length) {
      return reply({ error: "Full Access users do not use project assignments." }, 400);
    }
    if (role === "project_manager" && project_ids.length) {
      const { data: projects, error: projectError } = await admin
        .from("projects").select("id").in("id", project_ids);
      if (projectError || (projects || []).length !== new Set(project_ids).size) {
        return reply({ error: "One or more selected projects do not exist." }, 400);
      }
    }

    let userId: string | null = null;
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { display_name },
    });
    if (!inviteError && invited.user) {
      userId = invited.user.id;
    } else {
      const { data: listed, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (listError) throw listError;
      const existing = listed.users.find((u) => (u.email || "").toLowerCase() === email);
      if (!existing) throw inviteError || new Error("Could not create the invitation.");
      userId = existing.id;
    }

    const { error: profileError } = await admin.from("app_users").upsert({
      user_id: userId, display_name, email, role, is_active: true,
    }, { onConflict: "user_id" });
    if (profileError) throw profileError;

    const { error: deactivateError } = await admin.from("user_project_access")
      .update({ is_active: false }).eq("user_id", userId);
    if (deactivateError) throw deactivateError;

    if (role === "project_manager" && project_ids.length) {
      const rows = [...new Set(project_ids)].map((project_id) => ({
        user_id: userId, project_id, access_level: "project_manager",
        granted_by: caller.user_id, granted_at: new Date().toISOString(),
        expires_at: null, is_active: true,
      }));
      const { error: assignmentError } = await admin.from("user_project_access")
        .upsert(rows, { onConflict: "user_id,project_id" });
      if (assignmentError) throw assignmentError;
    }

    return reply({ success: true, user_id: userId, email, role });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Unexpected server error" }, 400);
  }
});

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}
