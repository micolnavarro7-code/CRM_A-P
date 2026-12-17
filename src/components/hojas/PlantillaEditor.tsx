"use client";

// Editor del texto legal de la hoja de visita. Guardar crea una NUEVA versión y
// la deja activa; las versiones anteriores se conservan para que las hojas ya
// firmadas (que guardan su propio texto congelado) no cambien.

import { FileSignature, Save } from "lucide-react";
import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { uid } from "@/lib/format";
import { PLANTILLA_POR_DEFECTO } from "@/lib/hojas";
import { useData } from "@/lib/store";

const VARIABLES = ["{{agencia}}", "{{cif}}", "{{inmueble}}", "{{fecha}}", "{{plazo_meses}}", "{{honorarios}}"];

export function PlantillaEditor() {
  const { db, insert, update } = useData();
  const activa = db.plantillas_hoja_visita.find((p) => p.activa) ?? db.plantillas_hoja_visita[0];
  const [texto, setTexto] = useState(activa?.texto ?? PLANTILLA_POR_DEFECTO);
  const [nombre, setNombre] = useState(activa?.nombre ?? "Hoja de visita estándar");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const cambiado = texto !== (activa?.texto ?? PLANTILLA_POR_DEFECTO) || nombre !== (activa?.nombre ?? "Hoja de visita estándar");

  async function guardar() {
    setBusy(true);
    setMsg(null);
    try {
      // Desactiva la versión anterior y crea una nueva activa.
      for (const p of db.plantillas_hoja_visita.filter((p) => p.activa)) {
        await update("plantillas_hoja_visita", p.id, { activa: false });
      }
      await insert("plantillas_hoja_visita", {
        id: uid(), nombre: nombre.trim() || "Hoja de visita", texto, version: (activa?.version ?? 0) + 1, activa: true, created_at: new Date().toISOString(),
      });
      setMsg("Plantilla guardada como nueva versión.");
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    }
    setBusy(false);
  }

  return (
    <Card title={<span className="inline-flex items-center gap-2"><FileSignature size={16} /> Plantilla de la hoja de visita</span>}>
      <p className="text-sm text-ink-2">
        Texto legal que se propone al crear una hoja. Al guardar se crea una versión nueva; las hojas ya firmadas conservan la versión con la que se firmaron.
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {VARIABLES.map((v) => (
          <button key={v} type="button" onClick={() => setTexto((t) => `${t}${v}`)} className="num rounded-full bg-page px-2 py-0.5 text-xs text-ink-2 hover:bg-blue-brand/10 hover:text-blue-brand">{v}</button>
        ))}
      </div>
      <input
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        className="mt-3 h-10 w-full rounded-xl border border-line bg-card px-3 text-sm outline-none focus:border-blue-brand focus:ring-2 focus:ring-blue-brand/15"
        placeholder="Nombre de la plantilla"
      />
      <textarea
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        rows={12}
        className="mt-3 w-full rounded-xl border border-line bg-card p-3 text-[13px] leading-relaxed outline-none focus:border-blue-brand focus:ring-2 focus:ring-blue-brand/15"
      />
      <div className="mt-3 flex items-center gap-3">
        <Button icon={<Save size={16} />} onClick={guardar} disabled={busy || !cambiado}>{busy ? "Guardando…" : "Guardar nueva versión"}</Button>
        {activa && <span className="text-xs text-muted">Versión actual: {activa.version}</span>}
      </div>
      {msg && <p className={`mt-2 text-sm ${msg.startsWith("Error") ? "text-[#b54848]" : "text-ingreso"}`}>{msg}</p>}
    </Card>
  );
}
