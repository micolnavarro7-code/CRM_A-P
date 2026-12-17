// Envío del PDF por email. PREPARADO PERO DESACTIVADO: hasta que A&P facilite
// las credenciales, no se envía nada (se registra y se omite). Para activarlo:
//   1) Elegir proveedor (aquí, Resend) y verificar el dominio del remitente.
//   2) Definir los secrets de la función:
//        supabase secrets set EMAIL_ENABLED=true RESEND_API_KEY=... EMAIL_FROM="A&P <hojas@tudominio.es>" EMAIL_AGENCIA=info@ayprealestate.es
//   3) Volver a desplegar.

type Adjunto = { filename: string; contentBase64: string };

export async function enviarHojaEmail(opts: {
  destinatarios: string[]; // visitantes
  asunto: string;
  texto: string;
  adjunto: Adjunto;
}): Promise<{ enviado: boolean; motivo?: string }> {
  const habilitado = Deno.env.get("EMAIL_ENABLED") === "true";
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("EMAIL_FROM");
  const copiaAgencia = Deno.env.get("EMAIL_AGENCIA");

  if (!habilitado || !apiKey || !from) {
    console.log("[email] desactivado: no se envía la hoja", { habilitado, tieneApiKey: !!apiKey, tieneFrom: !!from });
    return { enviado: false, motivo: "email desactivado" };
  }

  const to = [...new Set(opts.destinatarios.filter(Boolean))];
  if (!to.length && !copiaAgencia) return { enviado: false, motivo: "sin destinatarios" };

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: to.length ? to : [copiaAgencia],
      cc: copiaAgencia && to.length ? [copiaAgencia] : undefined,
      subject: opts.asunto,
      text: opts.texto,
      attachments: [{ filename: opts.adjunto.filename, content: opts.adjunto.contentBase64 }],
    }),
  });
  if (!res.ok) return { enviado: false, motivo: `resend ${res.status}: ${await res.text()}` };
  return { enviado: true };
}
