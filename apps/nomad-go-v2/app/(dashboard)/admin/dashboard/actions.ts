"use server";

import { createClient } from "@/utils/supabase/server";
import type { AdminDashboard } from "@/lib/admin/dashboardTypes";

/** Everything the admin monitoring dashboard shows, in one RPC. The RPC itself rejects non-admins. */
export async function getAdminDashboardAction(): Promise<
  { ok: true; data: AdminDashboard } | { ok: false; error: string }
> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_dashboard");
  if (error) {
    console.error("⛔ getAdminDashboardAction:", error.message);
    return { ok: false, error: error.message.includes("Unauthorized") ? "Admins only." : "Could not load the dashboard." };
  }
  return { ok: true, data: data as AdminDashboard };
}
