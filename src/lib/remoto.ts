// Enlace de firma remota: token de un solo uso con caducidad de 48 h.
//   · Con Supabase, los tokens los gestiona la Edge Function «firma-remota»
//     (service_role): la base de datos no los expone a nadie desde el cliente.
//   · En modo local (sin credenciales) el token vive en este navegador, de modo
//     que la firma remota solo funciona en el mismo dispositivo (demo offline).

import { uid } from "./format";
import { supabase } from "./supabase";
import type { HojaVisita, HojaVisitaFirmante } from "./types";

const LS_TOKENS = "ap-hojas-tokens-v1";
const CADUCIDAD_MS = 48 * 60 * 60 * 1000;

type TokenLocal = { token: string; hoja_id: string; expires_at: number };

function leerTokensLocales(): TokenLocal[] {
  try {
    return JSON.parse(localStorage.getItem(LS_TOKENS) || "[]");
  } catch {
    return [];
  }
}
function guardarTokensLocales(t: TokenLocal[]) {
  try {
    localStorage.setItem(LS_TOKENS, JSON.stringify(t));
  } catch {}
}

/** Crea el enlace de firma remota y devuelve la URL pública (/firmar?token=…). */
export async function crearEnlaceRemoto(hojaId: string): Promise<string> {
  let token: string;
  if (supabase) {
    const { data, error } = await supabase.functions.invoke("firma-remota", { body: { action: "crear-token", hoja_id: hojaId } });
    if (error) throw new Error(error.message);
    token = (data as { token: string }).token;
  } else {
    token = uid();
    const otros = leerTokensLocales().filter((t) => t.hoja_id !== hojaId);
    guardarTokensLocales([...otros, { token, hoja_id: hojaId, expires_at: Date.now() + CADUCIDAD_MS }]);
  }
  return `${window.location.origin}/firmar/?token=${token}`;
}

export type CargaRemota = { hoja: HojaVisita; firmantes: HojaVisitaFirmante[] };

/** Resuelve un token en modo local: devuelve el id de hoja si es válido. */
export function resolverTokenLocal(token: string): string | null {
  const t = leerTokensLocales().find((x) => x.token === token);
  if (!t) return null;
  if (t.expires_at < Date.now()) return null;
  return t.hoja_id;
}

/** Marca un token local como usado (lo elimina). */
export function consumirTokenLocal(token: string) {
  guardarTokensLocales(leerTokensLocales().filter((x) => x.token !== token));
}
