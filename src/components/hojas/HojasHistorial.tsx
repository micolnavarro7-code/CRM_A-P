"use client";

// Historial de hojas de visita para las pestañas de inmueble y contacto.

import { ShieldAlert } from "lucide-react";
import { GenerarHojaButton } from "@/components/hojas/GenerarHojaButton";
import { HojasTable } from "@/components/hojas/HojasTable";
import { Card } from "@/components/ui";
import { avisosDeInmueble } from "@/lib/hojas";
import { useData } from "@/lib/store";

const norm = (s: string | null | undefined) => (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function HojasDeInmueble({ propertyId }: { propertyId: string }) {
  const { db } = useData();
  const hojas = db.hojas_visita.filter((h) => h.inmueble_id === propertyId);
  const avisos = avisosDeInmueble(db, propertyId);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <GenerarHojaButton inmuebleId={propertyId} size="sm" variant="secondary" />
      </div>
      {avisos.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-[#F6D3DA] bg-rosa p-3 text-sm">
          <ShieldAlert size={18} className="mt-0.5 shrink-0 text-[#b54848]" />
          <div>
            <p className="font-semibold text-[#b54848]">Protección de honorarios</p>
            {avisos.map((a, i) => (
              <p key={i} className="mt-0.5 text-ink-2">{a.firmante.nombre} firmó la hoja {a.hoja.numero} y ahora figura como {a.via}.</p>
            ))}
          </div>
        </div>
      )}
      <HojasTable hojas={hojas} sinInmueble />
    </div>
  );
}

export function HojasDeContacto({ contactId }: { contactId: string }) {
  const { db } = useData();
  const contacto = db.contacts.find((c) => c.id === contactId);
  // Hojas donde el contacto es firmante: por vínculo directo o por coincidencia
  // de DNI, email o nombre (pudo firmar antes de existir como contacto).
  const ids = new Set(
    db.hojas_visita_firmantes
      .filter((f) => {
        if (f.contacto_id === contactId) return true;
        if (!contacto) return false;
        return (
          (!!f.dni && norm(f.dni) === norm(contacto.nif)) ||
          (!!f.email && norm(f.email) === norm(contacto.email)) ||
          norm(f.nombre) === norm(contacto.name)
        );
      })
      .map((f) => f.hoja_id),
  );
  const hojas = db.hojas_visita.filter((h) => ids.has(h.id));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <GenerarHojaButton contactoId={contactId} size="sm" variant="secondary" />
      </div>
      <HojasTable hojas={hojas} />
    </div>
  );
}
