"use client";

// Formulario de la hoja de visita, a pantalla completa y pensado para el móvil
// durante la visita. Datos de los visitantes, vista previa del texto legal,
// consentimiento RGPD y, o bien firma en el momento (un lienzo por visitante),
// o bien envío de un enlace para firmar en remoto.

import { ArrowLeft, Check, Copy, Plus, Trash2, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { TIPO_OPERACION, TIPO_POR_CATEGORIA, TIPOS_OPERACION, hojaUrl } from "@/components/domain";
import { Button, Card, Checkbox, Field, Input, Select, cx } from "@/components/ui";
import { todayISO, uid } from "@/lib/format";
import { PLANTILLA_POR_DEFECTO, renderPlantilla, siguienteNumero, variablesDe } from "@/lib/hojas";
import { crearEnlaceRemoto } from "@/lib/remoto";
import { useData } from "@/lib/store";
import { useUI } from "@/components/shell/ui-context";
import type { HojaTipoOperacion, HojaVisita, HojaVisitaFirmante } from "@/lib/types";
import { SignaturePad } from "./SignaturePad";

const AGENTE_LOCAL = "00000000-0000-4000-8000-0000000000aa";

type Draft = {
  id: string;
  nombre: string;
  dni: string;
  telefono: string;
  email: string;
  acepta_comunicaciones: boolean;
  firma: string | null; // PNG data URL
};

const nuevoFirmante = (): Draft => ({ id: uid(), nombre: "", dni: "", telefono: "", email: "", acepta_comunicaciones: false, firma: null });

export function HojaForm({ inmuebleId, contactoId, citaId, fecha }: { inmuebleId?: string | null; contactoId?: string | null; citaId?: string | null; fecha?: string | null }) {
  const router = useRouter();
  const { db, insert, update } = useData();
  const { userId, userEmail } = useUI();

  const contacto = contactoId ? db.contacts.find((c) => c.id === contactoId) : undefined;
  const [inmueble, setInmueble] = useState(inmuebleId ?? "");
  const propiedad = db.properties.find((p) => p.id === inmueble);
  const [tipo, setTipo] = useState<HojaTipoOperacion>(propiedad ? TIPO_POR_CATEGORIA[propiedad.category] : "alquiler");
  // datetime-local: "AAAA-MM-DDTHH:mm"
  const [fechaHora, setFechaHora] = useState(() => (fecha ? fecha.slice(0, 16) : `${todayISO()}T10:00`));
  const [plazo, setPlazo] = useState("12");
  const [honorarios, setHonorarios] = useState("");
  const [firmantes, setFirmantes] = useState<Draft[]>([
    contacto
      ? { ...nuevoFirmante(), nombre: contacto.name, dni: contacto.nif ?? "", telefono: contacto.phone ?? "", email: contacto.email ?? "" }
      : nuevoFirmante(),
  ]);
  const [rgpd, setRgpd] = useState(false);
  const [modo, setModo] = useState<"ahora" | "remoto">("ahora");
  const [firmando, setFirmando] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enlace, setEnlace] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  // Cuando cambia el inmueble, propón el tipo de operación de su categoría.
  const cambiarInmueble = (id: string) => {
    setInmueble(id);
    const p = db.properties.find((x) => x.id === id);
    if (p) setTipo(TIPO_POR_CATEGORIA[p.category]);
  };

  const plantilla = db.plantillas_hoja_visita.find((p) => p.activa) ?? db.plantillas_hoja_visita[0];
  const textoBase = plantilla?.texto ?? PLANTILLA_POR_DEFECTO;

  const preview = useMemo(() => {
    const vars = variablesDe(
      { fecha_hora_visita: fechaHora || null, plazo_meses: plazo ? Number(plazo) : null, honorarios: honorarios || null },
      propiedad,
    );
    return renderPlantilla(textoBase, vars);
  }, [textoBase, fechaHora, plazo, honorarios, propiedad]);

  const setF = (id: string, patch: Partial<Draft>) => setFirmantes((fs) => fs.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const quitarF = (id: string) => setFirmantes((fs) => (fs.length > 1 ? fs.filter((f) => f.id !== id) : fs));

  const conNombre = firmantes.filter((f) => f.nombre.trim());

  function validarComun(): string | null {
    if (!inmueble) return "Elige el inmueble de la visita.";
    if (!fechaHora) return "Indica la fecha y hora de la visita.";
    if (!conNombre.length) return "Añade al menos un visitante con su nombre.";
    return null;
  }

  /** Construye la hoja (sin firmas) con el texto legal ya congelado. */
  function construirHoja(estado: HojaVisita["estado"]): HojaVisita {
    const year = Number(fechaHora.slice(0, 4));
    return {
      id: uid(),
      numero: siguienteNumero(db.hojas_visita, year),
      inmueble_id: inmueble,
      cita_id: citaId ?? null,
      agente_id: userId ?? AGENTE_LOCAL,
      tipo_operacion: tipo,
      fecha_hora_visita: fechaHora,
      estado,
      pdf_path: null,
      pdf_hash: null,
      plantilla_id: plantilla?.id ?? null,
      plantilla_version: plantilla?.version ?? null,
      texto_legal: preview,
      plazo_meses: plazo ? Number(plazo) : null,
      honorarios: honorarios.trim() || null,
      geolocalizacion: null,
      firma_ip: null,
      firma_user_agent: typeof navigator !== "undefined" ? navigator.userAgent : null,
      motivo_anulacion: null,
      created_at: new Date().toISOString(),
    };
  }

  const firmanteRow = (hojaId: string, f: Draft, firmadoAt: string | null): HojaVisitaFirmante => ({
    id: f.id,
    hoja_id: hojaId,
    contacto_id: contacto && f.nombre === contacto.name ? contacto.id : null,
    nombre: f.nombre.trim(),
    dni: f.dni.trim() || null,
    telefono: f.telefono.trim() || null,
    email: f.email.trim() || null,
    acepta_comunicaciones: f.acepta_comunicaciones,
    firma_path: f.firma,
    firmado_at: firmadoAt,
  });

  async function firmarAhora() {
    const err = validarComun();
    if (err) return setError(err);
    if (!rgpd) return setError("Falta el consentimiento de protección de datos.");
    if (conNombre.some((f) => !f.firma)) return setError("Cada visitante debe firmar antes de guardar.");
    setGuardando(true);
    setError(null);
    try {
      const hoja = construirHoja("firmada");
      const ahora = new Date().toISOString();
      await insert("hojas_visita", hoja);
      await insert("hojas_visita_firmantes", conNombre.map((f) => firmanteRow(hoja.id, f, ahora)));
      if (citaId) await update("citas", citaId, { estado: "realizada" });
      // Best-effort: PDF oficial + email en Supabase (si falla, la hoja ya está firmada).
      try {
        if (typeof window !== "undefined") {
          const { supabase } = await import("@/lib/supabase");
          if (supabase) await supabase.functions.invoke("generar-hoja", { body: { hoja_id: hoja.id } });
        }
      } catch {}
      router.push(hojaUrl(hoja.id));
    } catch (e) {
      setError(`No se pudo guardar: ${(e as Error).message}`);
      setGuardando(false);
    }
  }

  async function enviarRemoto() {
    const err = validarComun();
    if (err) return setError(err);
    setGuardando(true);
    setError(null);
    try {
      const hoja = construirHoja("pendiente_firma");
      await insert("hojas_visita", hoja);
      await insert("hojas_visita_firmantes", conNombre.map((f) => firmanteRow(hoja.id, f, null)));
      if (citaId) await update("citas", citaId, { estado: "realizada" });
      const url = await crearEnlaceRemoto(hoja.id);
      setEnlace(url);
    } catch (e) {
      setError(`No se pudo crear el enlace: ${(e as Error).message}`);
    } finally {
      setGuardando(false);
    }
  }

  // Pantalla final del envío remoto: el enlace listo para compartir.
  if (enlace) {
    return (
      <div className="mx-auto max-w-xl px-4 py-8">
        <Card title="Enlace de firma remota">
          <p className="text-sm text-ink-2">
            Comparte este enlace con el visitante (caduca en 48 horas y solo sirve una vez). Al firmar desde su móvil, la hoja quedará firmada.
          </p>
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-page px-3 py-2">
            <span className="flex-1 truncate text-sm">{enlace}</span>
            <Button
              size="sm"
              variant="secondary"
              icon={copiado ? <Check size={14} /> : <Copy size={14} />}
              onClick={() => { navigator.clipboard?.writeText(enlace); setCopiado(true); }}
            >
              {copiado ? "Copiado" : "Copiar"}
            </Button>
          </div>
          <div className="mt-5 flex gap-2">
            <Button variant="secondary" onClick={() => router.push("/hojas")}>Ir a las hojas</Button>
            <a href={enlace} target="_blank" rel="noreferrer"><Button variant="ghost">Abrir enlace</Button></a>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <Link href="/hojas" className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-2 hover:text-ink">
        <ArrowLeft size={15} /> Hojas de visita
      </Link>
      <h1 className="mb-5 text-2xl font-bold tracking-tight">Nueva hoja de visita</h1>

      <div className="flex flex-col gap-4">
        {/* Datos de la visita */}
        <Card title="Datos de la visita">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Inmueble *" className="sm:col-span-2">
              <Select value={inmueble} onChange={(e) => cambiarInmueble(e.target.value)}>
                <option value="">Elige el inmueble</option>
                {db.properties.map((p) => <option key={p.id} value={p.id}>{p.name}{p.city ? ` · ${p.city}` : ""}</option>)}
              </Select>
            </Field>
            <Field label="Operación">
              <Select value={tipo} onChange={(e) => setTipo(e.target.value as HojaTipoOperacion)}>
                {TIPOS_OPERACION.map((t) => <option key={t} value={t}>{TIPO_OPERACION[t]}</option>)}
              </Select>
            </Field>
            <Field label="Fecha y hora *">
              <Input type="datetime-local" value={fechaHora} onChange={(e) => setFechaHora(e.target.value)} />
            </Field>
            <Field label="Plazo de protección (meses)">
              <Input type="number" min={0} value={plazo} onChange={(e) => setPlazo(e.target.value)} />
            </Field>
            <Field label="Honorarios">
              <Input value={honorarios} onChange={(e) => setHonorarios(e.target.value)} placeholder="p. ej. una mensualidad de renta + IVA" />
            </Field>
          </div>
          <p className="mt-3 text-xs text-muted">Agente: {userEmail ?? "sesión local"}</p>
        </Card>

        {/* Visitantes */}
        <Card title="Visitantes" action={<Button size="sm" variant="secondary" icon={<UserPlus size={14} />} onClick={() => setFirmantes((fs) => [...fs, nuevoFirmante()])}>Añadir</Button>}>
          <div className="flex flex-col gap-4">
            {firmantes.map((f, i) => (
              <div key={f.id} className="rounded-xl border border-line p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-semibold">Visitante {i + 1}</span>
                  {firmantes.length > 1 && (
                    <button type="button" onClick={() => quitarF(f.id)} className="text-muted hover:text-[#b54848]" aria-label="Quitar visitante"><Trash2 size={15} /></button>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Nombre y apellidos *"><Input value={f.nombre} onChange={(e) => setF(f.id, { nombre: e.target.value })} /></Field>
                  <Field label="DNI / NIE"><Input value={f.dni} onChange={(e) => setF(f.id, { dni: e.target.value })} /></Field>
                  <Field label="Teléfono"><Input type="tel" value={f.telefono} onChange={(e) => setF(f.id, { telefono: e.target.value })} /></Field>
                  <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF(f.id, { email: e.target.value })} /></Field>
                </div>
                <div className="mt-3">
                  <Checkbox label="Acepta recibir comunicaciones comerciales (opcional)" checked={f.acepta_comunicaciones} onChange={(v) => setF(f.id, { acepta_comunicaciones: v })} />
                </div>
                {modo === "ahora" && f.nombre.trim() && (
                  <div className="mt-3 border-t border-line pt-3">
                    {f.firma ? (
                      <div className="flex items-center gap-3">
                        <img src={f.firma} alt="Firma" className="h-16 rounded-lg border border-line bg-white" />
                        <Button size="sm" variant="ghost" onClick={() => { setF(f.id, { firma: null }); setFirmando(f.id); }}>Volver a firmar</Button>
                      </div>
                    ) : firmando === f.id ? (
                      <SignaturePad onConfirm={(png) => { setF(f.id, { firma: png }); setFirmando(null); }} />
                    ) : (
                      <Button size="sm" variant="secondary" icon={<Plus size={14} />} onClick={() => setFirmando(f.id)}>Firmar aquí</Button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>

        {/* Texto legal */}
        <Card title="Texto legal">
          <div className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl border border-line bg-page p-3 text-[13px] leading-relaxed text-ink-2">
            {preview}
          </div>
        </Card>

        {/* Consentimiento y acción */}
        <Card>
          <label className="flex cursor-pointer items-start gap-2 text-sm text-ink-2">
            <input type="checkbox" checked={rgpd} onChange={(e) => setRgpd(e.target.checked)} className="mt-0.5 size-4 accent-[#3b82f6]" />
            <span>He informado a los visitantes del tratamiento de sus datos y consienten según el texto anterior (obligatorio). <span className="text-[#b54848]">*</span></span>
          </label>

          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => setModo("ahora")} className={cx("rounded-xl px-4 py-2 text-sm font-semibold transition", modo === "ahora" ? "bg-brand text-white" : "bg-page text-ink-2")}>Firmar ahora</button>
            <button type="button" onClick={() => setModo("remoto")} className={cx("rounded-xl px-4 py-2 text-sm font-semibold transition", modo === "remoto" ? "bg-brand text-white" : "bg-page text-ink-2")}>Enviar para firmar en remoto</button>
          </div>

          {error && <p className="mt-3 rounded-xl bg-gasto/10 px-3 py-2 text-sm text-[#b54848]">{error}</p>}

          <div className="mt-4">
            {modo === "ahora" ? (
              <Button className="w-full sm:w-auto" disabled={guardando} onClick={firmarAhora}>{guardando ? "Guardando…" : "Guardar hoja firmada"}</Button>
            ) : (
              <Button className="w-full sm:w-auto" disabled={guardando} onClick={enviarRemoto}>{guardando ? "Creando enlace…" : "Crear enlace de firma remota"}</Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
