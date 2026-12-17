// Hojas de visita: configuración de agencia, plantilla por defecto, render de
// variables, numeración correlativa, filtros/búsqueda y el aviso de protección
// de honorarios (un visitante firmado que luego aparece como inquilino o
// comprador del mismo inmueble por otra vía).

import { datef } from "./format";
import type { Contact, DB, HojaVisita, HojaVisitaFirmante, Property } from "./types";

// ---------------------------------------------------------------------
// Datos de la agencia que rellenan {{agencia}} y {{cif}}.
// TODO A&P: sustituir el CIF por el real.
// ---------------------------------------------------------------------
export const AGENCIA = {
  nombre: "A&P Real Estate S.L.",
  cif: "B00000000",
  direccion: "",
};

/** Texto legal propuesto al crear la primera plantilla (editable en Ajustes). */
export const PLANTILLA_POR_DEFECTO = `HOJA DE VISITA

{{agencia}}, con CIF {{cif}} (en adelante, la Agencia), deja constancia de que la persona abajo firmante ha visitado, acompañada por un agente de la Agencia, el inmueble situado en {{inmueble}}, con fecha {{fecha}}.

El/los visitante/s reconoce/n haber conocido este inmueble a través de la Agencia. En caso de que, de forma directa o a través de terceros, formalice/n la compra o el arrendamiento de este inmueble en un plazo de {{plazo_meses}} meses desde la presente visita, se devengarán a favor de la Agencia los honorarios pactados de {{honorarios}}, de acuerdo con la nota de encargo vigente.

PROTECCIÓN DE DATOS. Los datos personales recogidos en esta hoja serán tratados por {{agencia}} con la finalidad de gestionar la visita y la relación comercial derivada de ella. La base jurídica es el consentimiento del interesado y el interés legítimo de la Agencia. Podrá ejercer sus derechos de acceso, rectificación, supresión, oposición, limitación y portabilidad dirigiéndose a la Agencia. Más información en la política de privacidad de la Agencia.`;

// ---------------------------------------------------------------------
// Variables de la plantilla
// ---------------------------------------------------------------------
export type VariablesHoja = {
  agencia: string;
  cif: string;
  inmueble: string;
  fecha: string;
  plazo_meses: string;
  honorarios: string;
};

const sinNada = "—";

/** "2026-03-07T10:30" → "07/03/2026 a las 10:30"; solo fecha → "07/03/2026". */
export function fechaHoraf(iso: string | null | undefined): string {
  if (!iso) return sinNada;
  const fecha = datef(iso);
  const hora = iso.length > 10 ? iso.slice(11, 16) : "";
  return hora ? `${fecha} a las ${hora}` : fecha;
}

/** Nombre + dirección del inmueble para el texto legal. */
export function inmuebleTexto(p: Property | undefined): string {
  if (!p) return sinNada;
  const dir = [p.address, p.city].filter(Boolean).join(", ");
  return dir ? `${p.name} (${dir})` : p.name;
}

/** Construye los valores de las variables a partir de la hoja y su inmueble. */
export function variablesDe(hoja: Pick<HojaVisita, "fecha_hora_visita" | "plazo_meses" | "honorarios">, inmueble: Property | undefined): VariablesHoja {
  return {
    agencia: AGENCIA.nombre,
    cif: AGENCIA.cif,
    inmueble: inmuebleTexto(inmueble),
    fecha: fechaHoraf(hoja.fecha_hora_visita),
    plazo_meses: hoja.plazo_meses != null ? String(hoja.plazo_meses) : sinNada,
    honorarios: hoja.honorarios?.trim() || sinNada,
  };
}

/** Sustituye {{clave}} por su valor. Las variables desconocidas se dejan tal cual. */
export function renderPlantilla(texto: string, vars: Partial<VariablesHoja>): string {
  return texto.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, clave: string) => {
    const v = (vars as Record<string, string | undefined>)[clave];
    return v != null ? v : m;
  });
}

// ---------------------------------------------------------------------
// Numeración correlativa: HV-2026-0001 por año (la app la calcula porque
// tiene todas las hojas en memoria; el trigger de la BD es solo respaldo).
// ---------------------------------------------------------------------
export function siguienteNumero(hojas: HojaVisita[], year: number): string {
  const prefijo = `HV-${year}-`;
  const max = hojas
    .map((h) => h.numero)
    .filter((n): n is string => !!n && n.startsWith(prefijo))
    .reduce((acc, n) => Math.max(acc, Number(n.slice(prefijo.length)) || 0), 0);
  return `${prefijo}${String(max + 1).padStart(4, "0")}`;
}

// ---------------------------------------------------------------------
// Filtros y búsqueda de la lista de hojas
// ---------------------------------------------------------------------
export type FiltroHojas = {
  inmueble?: string;
  agente?: string;
  estado?: HojaVisita["estado"] | "todas";
  desde?: string; // ISO fecha
  hasta?: string; // ISO fecha
  texto?: string; // nombre o DNI del firmante
};

const normaliza = (s: string | null | undefined) =>
  (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Firmantes de una hoja. */
export const firmantesDe = (db: DB, hojaId: string): HojaVisitaFirmante[] =>
  db.hojas_visita_firmantes.filter((f) => f.hoja_id === hojaId);

export function filtrarHojas(db: DB, f: FiltroHojas): HojaVisita[] {
  const t = normaliza(f.texto);
  return db.hojas_visita.filter((h) => {
    if (f.inmueble && h.inmueble_id !== f.inmueble) return false;
    if (f.agente && h.agente_id !== f.agente) return false;
    if (f.estado && f.estado !== "todas" && h.estado !== f.estado) return false;
    const dia = (h.fecha_hora_visita ?? h.created_at).slice(0, 10);
    if (f.desde && dia < f.desde) return false;
    if (f.hasta && dia > f.hasta) return false;
    if (t) {
      const fs = firmantesDe(db, h.id);
      const hit = fs.some((x) => normaliza(x.nombre).includes(t) || normaliza(x.dni).includes(t)) || normaliza(h.numero).includes(t);
      if (!hit) return false;
    }
    return true;
  });
}

// ---------------------------------------------------------------------
// Protección de honorarios
//   Un visitante con hoja FIRMADA de un inmueble que luego figura como
//   inquilino (habitación) o huésped (reserva) de ese mismo inmueble "por
//   otra vía". Se cruza por DNI, email o nombre normalizado.
// ---------------------------------------------------------------------
export type AvisoHonorarios = {
  hoja: HojaVisita;
  inmueble: Property | undefined;
  firmante: HojaVisitaFirmante;
  via: string; // cómo reaparece ("Inquilino de la habitación X", "Huésped de una reserva"…)
};

/** Identidades normalizadas de un firmante para cruzar. */
function identidades(f: HojaVisitaFirmante) {
  return {
    dni: normaliza(f.dni),
    email: normaliza(f.email),
    nombre: normaliza(f.nombre),
  };
}

function coincideContacto(id: ReturnType<typeof identidades>, c: Contact | undefined): boolean {
  if (!c) return false;
  return (
    (!!id.dni && id.dni === normaliza(c.nif)) ||
    (!!id.email && id.email === normaliza(c.email)) ||
    (!!id.nombre && id.nombre === normaliza(c.name))
  );
}

export function avisosProteccionHonorarios(db: DB): AvisoHonorarios[] {
  const avisos: AvisoHonorarios[] = [];
  const firmadas = db.hojas_visita.filter((h) => h.estado === "firmada" && h.inmueble_id);
  for (const hoja of firmadas) {
    const inmueble = db.properties.find((p) => p.id === hoja.inmueble_id);
    for (const firmante of firmantesDe(db, hoja.id)) {
      const id = identidades(firmante);
      if (!id.dni && !id.email && !id.nombre) continue;

      // Inquilino de una habitación del mismo inmueble.
      for (const r of db.rooms) {
        if (r.property_id !== hoja.inmueble_id) continue;
        const hit =
          (!!id.dni && id.dni === normaliza(r.tenant_document)) ||
          (!!id.email && id.email === normaliza(r.tenant_email)) ||
          (!!id.nombre && id.nombre === normaliza(r.tenant_name));
        if (hit) avisos.push({ hoja, inmueble, firmante, via: `Inquilino de la habitación ${r.name}` });
      }

      // Huésped de una reserva del mismo inmueble.
      for (const b of db.bookings) {
        if (b.property_id !== hoja.inmueble_id) continue;
        const contacto = db.contacts.find((c) => c.id === b.guest_id);
        const hit = coincideContacto(id, contacto) || (!!id.nombre && id.nombre === normaliza(b.guest_name));
        if (hit) avisos.push({ hoja, inmueble, firmante, via: "Huésped de una reserva" });
      }
    }
  }
  return avisos;
}

/** Avisos que afectan a un inmueble concreto (para su pestaña de hojas). */
export const avisosDeInmueble = (db: DB, inmuebleId: string) =>
  avisosProteccionHonorarios(db).filter((a) => a.hoja.inmueble_id === inmuebleId);
