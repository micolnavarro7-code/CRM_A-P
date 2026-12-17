// Edge Function «firma-remota»: enlace público de firma con token de un solo
// uso y caducidad de 48 h. Tres acciones:
//   · crear-token : el agente (autenticado) genera el enlace de una hoja suya.
//   · cargar      : el visitante (anónimo, con token) recibe la hoja a firmar.
//   · firmar      : el visitante envía sus firmas; la hoja queda firmada.
// Los tokens los gestiona solo esta función con service_role; la base de datos
// no los expone a nadie. En la URL pública solo viaja el token.

import { adminClient, userClient } from "../_shared/clients.ts";
import { cors, json } from "../_shared/cors.ts";
import { generarYGuardar } from "../_shared/hoja.ts";

const H48 = 48 * 60 * 60 * 1000;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json();
    const admin = adminClient();

    // --- crear-token (agente autenticado) ---------------------------------
    if (body.action === "crear-token") {
      const user = userClient(req);
      const { data: hoja, error } = await user.from("hojas_visita").select("id, workspace_id").eq("id", body.hoja_id).maybeSingle();
      if (error) return json({ error: error.message }, 400);
      if (!hoja) return json({ error: "sin acceso a la hoja" }, 403);

      const token = crypto.randomUUID() + crypto.randomUUID().replaceAll("-", "");
      const { error: ins } = await admin.from("hojas_visita_tokens").insert({
        token, workspace_id: hoja.workspace_id, hoja_id: hoja.id, expires_at: new Date(Date.now() + H48).toISOString(),
      });
      if (ins) return json({ error: ins.message }, 500);
      return json({ token });
    }

    // --- validar token (para cargar y firmar) -----------------------------
    const token = body.token as string | undefined;
    if (!token) return json({ error: "falta el token" }, 400);
    const { data: tk } = await admin.from("hojas_visita_tokens").select("*").eq("token", token).maybeSingle();
    if (!tk) return json({ error: "El enlace no es válido." }, 404);
    if (tk.used_at) return json({ error: "Este enlace ya se ha usado." }, 410);
    if (new Date(tk.expires_at).getTime() < Date.now()) return json({ error: "El enlace ha caducado." }, 410);

    // --- cargar (visitante anónimo) ---------------------------------------
    if (body.action === "cargar") {
      const { data: hoja } = await admin.from("hojas_visita").select("*").eq("id", tk.hoja_id).single();
      const { data: firmantes } = await admin.from("hojas_visita_firmantes").select("*").eq("hoja_id", tk.hoja_id);
      const { data: inmueble } = hoja?.inmueble_id
        ? await admin.from("properties").select("name,address,city").eq("id", hoja.inmueble_id).single()
        : { data: null };
      return json({ hoja, firmantes: firmantes ?? [], inmueble });
    }

    // --- firmar (visitante anónimo) ---------------------------------------
    if (body.action === "firmar") {
      const firmas = (body.firmas ?? []) as { id: string; firma: string; acepta_comunicaciones?: boolean }[];
      const ahora = new Date().toISOString();
      for (const f of firmas) {
        await admin.from("hojas_visita_firmantes").update({
          firma_path: f.firma,
          firmado_at: ahora,
          ...(typeof f.acepta_comunicaciones === "boolean" ? { acepta_comunicaciones: f.acepta_comunicaciones } : {}),
        }).eq("id", f.id).eq("hoja_id", tk.hoja_id);
      }
      const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || null;
      await admin.from("hojas_visita").update({
        estado: "firmada",
        firma_user_agent: body.user_agent ?? null,
        firma_ip: ip,
        geolocalizacion: body.geo ?? null,
      }).eq("id", tk.hoja_id);

      // Token de un solo uso: se consume.
      await admin.from("hojas_visita_tokens").update({ used_at: ahora }).eq("token", token);

      // PDF oficial + email (best-effort).
      try { await generarYGuardar(admin, tk.hoja_id); } catch (e) { console.log("[firma-remota] PDF:", (e as Error).message); }
      return json({ ok: true });
    }

    return json({ error: "acción no reconocida" }, 400);
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
