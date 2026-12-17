"use client";

// Enlace público de firma remota (sin login). El visitante abre el enlace con
// su token, lee la hoja, consiente el tratamiento de datos y firma desde su
// móvil. Con Supabase todo pasa por la Edge Function «firma-remota»
// (service_role + token de un solo uso); sin credenciales, funciona en el
// mismo navegador que creó el enlace (demo offline).

import { CheckCircle2, FileSignature, Loader2 } from "lucide-react";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { SignaturePad } from "@/components/hojas/SignaturePad";
import { Button, Card } from "@/components/ui";
import { fechaHoraf, inmuebleTexto } from "@/lib/hojas";
import { consumirTokenLocal, resolverTokenLocal } from "@/lib/remoto";
import { readLocal, updateLocalRow } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import type { HojaVisita, HojaVisitaFirmante, Property } from "@/lib/types";

type Carga = { hoja: HojaVisita; firmantes: HojaVisitaFirmante[]; inmueble?: Pick<Property, "name" | "address" | "city"> };

export default function FirmarPage() {
  return (
    <Suspense fallback={<Pantalla><Cargando /></Pantalla>}>
      <Firmar />
    </Suspense>
  );
}

function Firmar() {
  const token = useSearchParams().get("token") ?? "";
  const [carga, setCarga] = useState<Carga | null>(null);
  const [estado, setEstado] = useState<"cargando" | "listo" | "error" | "firmado">("cargando");
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [rgpd, setRgpd] = useState(false);
  const [firmas, setFirmas] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    (async () => {
      if (!token) { setEstado("error"); setMensaje("Enlace no válido."); return; }
      try {
        if (supabase) {
          const { data, error } = await supabase.functions.invoke("firma-remota", { body: { action: "cargar", token } });
          if (error) throw new Error(error.message);
          const d = data as Carga & { error?: string };
          if (d.error) throw new Error(d.error);
          setCarga(d);
        } else {
          const hojaId = resolverTokenLocal(token);
          const db = readLocal();
          const hoja = db?.hojas_visita.find((h) => h.id === hojaId);
          if (!hojaId || !hoja) throw new Error("El enlace ha caducado o ya se ha usado.");
          const inmueble = db?.properties.find((p) => p.id === hoja.inmueble_id);
          setCarga({ hoja, firmantes: db!.hojas_visita_firmantes.filter((f) => f.hoja_id === hoja.id), inmueble });
        }
        setEstado("listo");
      } catch (e) {
        setEstado("error");
        setMensaje((e as Error).message);
      }
    })();
  }, [token]);

  const inmuebleStr = useMemo(() => (carga?.inmueble ? inmuebleTexto(carga.inmueble as Property) : "el inmueble"), [carga]);
  const todasFirmadas = !!carga && carga.firmantes.every((f) => firmas[f.id]);

  async function enviar() {
    if (!carga) return;
    if (!rgpd) { setMensaje("Debes aceptar el tratamiento de datos para firmar."); return; }
    if (!todasFirmadas) { setMensaje("Cada visitante debe firmar."); return; }
    setEnviando(true);
    setMensaje(null);

    // Geolocalización opcional (no bloquea si se deniega).
    const geo = await new Promise<{ lat: number; lng: number; acc: number } | null>((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
        () => resolve(null),
        { timeout: 4000 },
      );
    });

    const ahora = new Date().toISOString();
    try {
      if (supabase) {
        const { data, error } = await supabase.functions.invoke("firma-remota", {
          body: { action: "firmar", token, firmas: carga.firmantes.map((f) => ({ id: f.id, firma: firmas[f.id], acepta_comunicaciones: f.acepta_comunicaciones })), geo, user_agent: navigator.userAgent },
        });
        if (error) throw new Error(error.message);
        if ((data as { error?: string })?.error) throw new Error((data as { error?: string }).error!);
      } else {
        for (const f of carga.firmantes) {
          updateLocalRow("hojas_visita_firmantes", f.id, { firma_path: firmas[f.id], firmado_at: ahora });
        }
        updateLocalRow("hojas_visita", carga.hoja.id, { estado: "firmada", firma_user_agent: navigator.userAgent, geolocalizacion: geo });
        consumirTokenLocal(token);
      }
      setEstado("firmado");
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  if (estado === "cargando") return <Pantalla><Cargando /></Pantalla>;

  if (estado === "error")
    return (
      <Pantalla>
        <Card>
          <p className="text-center text-sm text-ink-2">{mensaje ?? "No se pudo abrir la hoja."}</p>
        </Card>
      </Pantalla>
    );

  if (estado === "firmado")
    return (
      <Pantalla>
        <div className="rounded-[var(--radius-card)] bg-card p-8 text-center shadow-[var(--shadow-card)]">
          <CheckCircle2 size={48} className="mx-auto text-[#15803D]" />
          <h2 className="mt-3 text-lg font-semibold">¡Hoja firmada!</h2>
          <p className="mt-1 text-sm text-muted">Gracias. Hemos registrado tu firma correctamente.</p>
        </div>
      </Pantalla>
    );

  const h = carga!.hoja;
  return (
    <Pantalla>
      <div className="flex flex-col gap-4">
        <Card>
          <p className="text-sm text-ink-2">Vas a firmar la <strong>hoja de visita {h.numero}</strong> de {inmuebleStr}, correspondiente a la visita del {fechaHoraf(h.fecha_hora_visita)}.</p>
        </Card>

        <Card title="Texto legal">
          <div className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl border border-line bg-page p-3 text-[13px] leading-relaxed text-ink-2">
            {h.texto_legal}
          </div>
        </Card>

        <Card title="Firma">
          <label className="mb-4 flex cursor-pointer items-start gap-2 text-sm text-ink-2">
            <input type="checkbox" checked={rgpd} onChange={(e) => setRgpd(e.target.checked)} className="mt-0.5 size-4 accent-[#3b82f6]" />
            <span>He leído y acepto el tratamiento de mis datos según el texto anterior. <span className="text-[#b54848]">*</span></span>
          </label>
          <div className="flex flex-col gap-5">
            {carga!.firmantes.map((f) => (
              <div key={f.id}>
                <p className="mb-2 text-sm font-semibold">{f.nombre}</p>
                {firmas[f.id] ? (
                  <div className="flex items-center gap-3">
                    <img src={firmas[f.id]} alt="Firma" className="h-16 rounded-lg border border-line bg-white" />
                    <Button size="sm" variant="ghost" onClick={() => setFirmas((s) => { const n = { ...s }; delete n[f.id]; return n; })}>Volver a firmar</Button>
                  </div>
                ) : (
                  <SignaturePad onConfirm={(png) => setFirmas((s) => ({ ...s, [f.id]: png }))} />
                )}
              </div>
            ))}
          </div>
          {mensaje && <p className="mt-3 rounded-xl bg-gasto/10 px-3 py-2 text-sm text-[#b54848]">{mensaje}</p>}
          <Button className="mt-4 w-full" disabled={enviando || !rgpd || !todasFirmadas} onClick={enviar}>{enviando ? "Enviando…" : "Firmar hoja"}</Button>
        </Card>
      </div>
    </Pantalla>
  );
}

function Pantalla({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-xl flex-col px-4 py-8">
      <header className="mb-6 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-xl bg-brand text-white"><FileSignature size={20} /></span>
        <div>
          <h1 className="text-xl font-bold">Firmar hoja de visita</h1>
          <p className="text-sm text-muted">A&P Real Estate</p>
        </div>
      </header>
      {children}
    </div>
  );
}

function Cargando() {
  return <p className="flex items-center justify-center gap-2 py-16 text-sm text-muted"><Loader2 size={16} className="animate-spin" /> Cargando…</p>;
}
