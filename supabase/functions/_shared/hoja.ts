// Genera el PDF de una hoja, lo guarda en el bucket privado y actualiza la fila.
// Lo usan tanto «generar-hoja» (firma en el dispositivo) como «firma-remota».

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { construirPdf } from "./pdf.ts";
import { enviarHojaEmail } from "./email.ts";

const BUCKET = "hojas-visita";

function bytesABase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export async function generarYGuardar(admin: SupabaseClient, hojaId: string): Promise<{ pdf_path: string; hash: string }> {
  const { data: hoja, error } = await admin.from("hojas_visita").select("*").eq("id", hojaId).single();
  if (error || !hoja) throw new Error(error?.message ?? "hoja no encontrada");

  const { data: firmantes } = await admin.from("hojas_visita_firmantes").select("*").eq("hoja_id", hojaId);
  const { data: inmueble } = hoja.inmueble_id
    ? await admin.from("properties").select("name,address,city").eq("id", hoja.inmueble_id).single()
    : { data: null };
  const { data: agente } = await admin.from("team_members").select("name,email").eq("user_id", hoja.agente_id).maybeSingle();

  const { bytes, hash } = await construirPdf(
    hoja,
    firmantes ?? [],
    inmueble ?? null,
    agente?.name ?? agente?.email ?? "A&P Real Estate",
  );

  const pdf_path = `${hoja.workspace_id}/hojas/${hoja.id}/${(hoja.numero ?? hoja.id).replace(/[^\w-]/g, "_")}.pdf`;
  const up = await admin.storage.from(BUCKET).upload(pdf_path, bytes, { contentType: "application/pdf", upsert: true });
  if (up.error) throw new Error(up.error.message);

  const { error: upd } = await admin.from("hojas_visita").update({ pdf_path, pdf_hash: hash }).eq("id", hojaId);
  if (upd) throw new Error(upd.message);

  // Email best-effort (desactivado hasta tener credenciales).
  try {
    await enviarHojaEmail({
      destinatarios: (firmantes ?? []).map((f: { email: string | null }) => f.email ?? "").filter(Boolean),
      asunto: `Hoja de visita ${hoja.numero ?? ""}`,
      texto: "Adjuntamos la hoja de visita firmada. Gracias por su visita.\n\nA&P Real Estate",
      adjunto: { filename: `${hoja.numero ?? "hoja-visita"}.pdf`, contentBase64: bytesABase64(bytes) },
    });
  } catch (e) {
    console.log("[hoja] email omitido:", (e as Error).message);
  }

  return { pdf_path, hash };
}
