// Clientes de Supabase para las Edge Functions.
//   · admin: service_role, salta el RLS (operaciones internas y token remoto).
//   · user : con el JWT de quien llama, respeta el RLS (autoriza al agente).

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;

export function adminClient(): SupabaseClient {
  return createClient(URL, SERVICE, { auth: { persistSession: false } });
}

/** Cliente con el token del usuario que llama (para comprobar permisos vía RLS). */
export function userClient(req: Request): SupabaseClient {
  const authorization = req.headers.get("Authorization") ?? "";
  return createClient(URL, ANON, {
    auth: { persistSession: false },
    global: { headers: { Authorization: authorization } },
  });
}
