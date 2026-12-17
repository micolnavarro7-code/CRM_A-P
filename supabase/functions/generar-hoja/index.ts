// Edge Function «generar-hoja»: genera el PDF oficial de una hoja (pdf-lib),
// lo guarda en el bucket privado y actualiza la fila con su ruta y su hash.
// Autoriza comprobando, con el JWT de quien llama, que puede ver la hoja (RLS).

import { adminClient, userClient } from "../_shared/clients.ts";
import { cors, json } from "../_shared/cors.ts";
import { generarYGuardar } from "../_shared/hoja.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { hoja_id } = await req.json();
    if (!hoja_id) return json({ error: "falta hoja_id" }, 400);

    // Autorización: el agente debe poder ver la hoja (RLS por agente/admin).
    const user = userClient(req);
    const { data, error } = await user.from("hojas_visita").select("id").eq("id", hoja_id).maybeSingle();
    if (error) return json({ error: error.message }, 400);
    if (!data) return json({ error: "sin acceso a la hoja" }, 403);

    const res = await generarYGuardar(adminClient(), hoja_id);
    return json({ ok: true, ...res });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
