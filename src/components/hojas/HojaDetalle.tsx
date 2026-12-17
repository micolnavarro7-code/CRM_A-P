"use client";

// Detalle de una hoja de visita: datos, visitantes y firmas, texto legal
// congelado, trazabilidad y acciones (descargar PDF, anular). Una hoja firmada
// no se edita: solo se puede anular indicando un motivo.

import { ArrowLeft, Ban, Download, FileSignature, MapPin, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { HojaEstadoBadge, TIPO_OPERACION, fichaUrl } from "@/components/domain";
import { Button, Card, Empty, Field } from "@/components/ui";
import { datef } from "@/lib/format";
import { avisosProteccionHonorarios, fechaHoraf, firmantesDe } from "@/lib/hojas";
import { descargarHojaPDF } from "@/lib/hojaPdf";
import { useData } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { useUI } from "@/components/shell/ui-context";

export function HojaDetalle({ id }: { id: string }) {
  const { db, update } = useData();
  const { userEmail } = useUI();
  const [anulando, setAnulando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [bajando, setBajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const h = db.hojas_visita.find((x) => x.id === id);
  if (!h) {
    return (
      <Card>
        <Empty icon={<FileSignature size={30} />} title="Hoja no encontrada">
          <Link href="/hojas" className="text-blue-brand hover:underline">Volver a las hojas</Link>
        </Empty>
      </Card>
    );
  }

  const inmueble = db.properties.find((p) => p.id === h.inmueble_id);
  const firmantes = firmantesDe(db, h.id);
  const avisos = avisosProteccionHonorarios(db).filter((a) => a.hoja.id === h.id);
  const puedeAnular = h.estado !== "anulada";

  async function descargar() {
    setBajando(true);
    setError(null);
    try {
      if (supabase && h!.pdf_path) {
        const { data, error } = await supabase.storage.from("hojas-visita").createSignedUrl(h!.pdf_path, 120);
        if (error) throw new Error(error.message);
        if (data?.signedUrl) { window.open(data.signedUrl, "_blank"); return; }
      }
      await descargarHojaPDF({ hoja: h!, firmantes, inmueble, agente: userEmail ?? "A&P Real Estate" });
    } catch (e) {
      setError(`No se pudo descargar el PDF: ${(e as Error).message}`);
    } finally {
      setBajando(false);
    }
  }

  async function anular() {
    if (!motivo.trim()) return setError("Indica el motivo de la anulación.");
    await update("hojas_visita", h!.id, { estado: "anulada", motivo_anulacion: motivo.trim() });
    setAnulando(false);
    setMotivo("");
  }

  const datos: [string, React.ReactNode][] = [
    ["Inmueble", inmueble ? <Link href={fichaUrl(inmueble.id)} className="text-blue-brand hover:underline">{inmueble.name}</Link> : "—"],
    ["Operación", TIPO_OPERACION[h.tipo_operacion]],
    ["Fecha de la visita", fechaHoraf(h.fecha_hora_visita)],
    ["Plazo de protección", h.plazo_meses != null ? `${h.plazo_meses} meses` : "—"],
    ["Honorarios", h.honorarios ?? "—"],
    ["Plantilla", h.plantilla_version != null ? `versión ${h.plantilla_version}` : "—"],
    ["Creada", datef(h.created_at)],
  ];

  return (
    <>
      <Link href="/hojas" className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-2 hover:text-ink">
        <ArrowLeft size={15} /> Hojas de visita
      </Link>

      <header className="bg-brand mb-5 flex flex-col gap-3 rounded-[var(--radius-card)] px-5 py-6 text-white shadow-[var(--shadow-card)] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{h.numero ?? "Hoja de visita"}</h1>
          <p className="mt-1 inline-flex items-center gap-1 text-sm text-white/80"><MapPin size={14} />{inmueble?.name ?? "Sin inmueble"}</p>
        </div>
        <div className="flex items-center gap-2">
          <HojaEstadoBadge estado={h.estado} className="bg-white/20 text-white" />
          <Button variant="onDark" icon={<Download size={16} />} onClick={descargar} disabled={bajando}>{bajando ? "Generando…" : "Descargar PDF"}</Button>
        </div>
      </header>

      {error && <p className="mb-4 rounded-xl bg-gasto/10 px-3 py-2 text-sm text-[#b54848]">{error}</p>}

      {avisos.length > 0 && (
        <Card className="mb-4 border border-[#F6D3DA] !bg-rosa">
          <div className="flex items-start gap-3">
            <ShieldAlert size={20} className="mt-0.5 shrink-0 text-[#b54848]" />
            <div className="text-sm">
              <p className="font-semibold text-[#b54848]">Protección de honorarios</p>
              {avisos.map((a, i) => (
                <p key={i} className="mt-1 text-ink-2">{a.firmante.nombre} firmó esta hoja y ahora figura como <strong>{a.via}</strong> del mismo inmueble. Revisa que la operación no haya entrado por otra vía.</p>
              ))}
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Datos de la visita">
          <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            {datos.map(([k, v]) => (
              <div key={k} className="border-b border-line pb-2">
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="mt-0.5 font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {h.estado === "anulada" && h.motivo_anulacion && (
            <p className="mt-4 rounded-xl bg-gasto/10 px-3 py-2 text-sm text-[#b54848]"><strong>Anulada:</strong> {h.motivo_anulacion}</p>
          )}
        </Card>

        <Card title={`Visitantes (${firmantes.length})`}>
          <div className="flex flex-col gap-3">
            {firmantes.map((f) => (
              <div key={f.id} className="rounded-xl border border-line p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{f.nombre}</p>
                    <p className="text-xs text-muted">{[f.dni && `DNI ${f.dni}`, f.telefono, f.email].filter(Boolean).join(" · ") || "Sin más datos"}</p>
                    <p className="mt-1 text-xs text-muted">
                      {f.firmado_at ? `Firmado el ${fechaHoraf(f.firmado_at)}` : "Pendiente de firmar"}
                      {f.acepta_comunicaciones && " · acepta comunicaciones"}
                    </p>
                  </div>
                  {f.firma_path?.startsWith("data:image") && <img src={f.firma_path} alt={`Firma de ${f.nombre}`} className="h-14 w-28 rounded-lg border border-line bg-white object-contain" />}
                </div>
              </div>
            ))}
            {!firmantes.length && <p className="text-sm text-muted">Sin visitantes.</p>}
          </div>
        </Card>
      </div>

      <Card className="mt-4" title="Texto legal">
        <div className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-line bg-page p-3 text-[13px] leading-relaxed text-ink-2">
          {h.texto_legal || "Sin texto legal (hoja en borrador)."}
        </div>
      </Card>

      {(h.firma_ip || h.firma_user_agent || h.pdf_hash || h.geolocalizacion) && (
        <Card className="mt-4" title="Trazabilidad de la firma">
          <dl className="grid gap-x-8 gap-y-2 text-[13px] sm:grid-cols-2">
            {h.firma_ip && <div><dt className="text-xs text-muted">IP</dt><dd className="num">{h.firma_ip}</dd></div>}
            {h.geolocalizacion && <div><dt className="text-xs text-muted">Geolocalización</dt><dd className="num">{h.geolocalizacion.lat.toFixed(5)}, {h.geolocalizacion.lng.toFixed(5)}</dd></div>}
            {h.firma_user_agent && <div className="sm:col-span-2"><dt className="text-xs text-muted">Dispositivo</dt><dd className="break-all">{h.firma_user_agent}</dd></div>}
            {h.pdf_hash && <div className="sm:col-span-2"><dt className="text-xs text-muted">SHA-256 del PDF</dt><dd className="num break-all">{h.pdf_hash}</dd></div>}
          </dl>
        </Card>
      )}

      {puedeAnular && (
        <Card className="mt-4">
          {anulando ? (
            <div className="flex flex-col gap-3">
              <Field label="Motivo de la anulación *">
                <input value={motivo} onChange={(e) => setMotivo(e.target.value)} className="h-10 w-full rounded-xl border border-line bg-card px-3 text-sm outline-none focus:border-blue-brand focus:ring-2 focus:ring-blue-brand/15" placeholder="p. ej. El cliente desistió de la operación." />
              </Field>
              <div className="flex gap-2">
                <Button variant="danger" onClick={anular}>Anular hoja</Button>
                <Button variant="ghost" onClick={() => { setAnulando(false); setError(null); }}>Cancelar</Button>
              </div>
            </div>
          ) : (
            <Button variant="danger" icon={<Ban size={15} />} onClick={() => setAnulando(true)}>Anular hoja</Button>
          )}
        </Card>
      )}
    </>
  );
}
