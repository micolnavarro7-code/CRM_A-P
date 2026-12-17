"use client";

// Tabla de hojas de visita (reutilizable: listado general, pestaña de inmueble
// y pestaña de contacto). Cada fila enlaza con el detalle de la hoja.

import { FileSignature } from "lucide-react";
import Link from "next/link";
import { HojaEstadoBadge, TIPO_OPERACION, hojaUrl } from "@/components/domain";
import { Empty, cx } from "@/components/ui";
import { datef } from "@/lib/format";
import { fechaHoraf, firmantesDe } from "@/lib/hojas";
import { useData } from "@/lib/store";
import type { HojaVisita } from "@/lib/types";

export function HojasTable({ hojas, sinInmueble }: { hojas: HojaVisita[]; sinInmueble?: boolean }) {
  const { db } = useData();
  if (!hojas.length) {
    return <Empty icon={<FileSignature size={30} />} title="No hay hojas de visita">Genera una desde la cita, el inmueble o el contacto.</Empty>;
  }
  const th = "px-3 py-3 font-medium whitespace-nowrap";
  const td = "px-3 py-2.5 whitespace-nowrap";
  return (
    <div className="scroll-thin overflow-x-auto">
      <table className="num w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th className={th}>Nº</th>
            {!sinInmueble && <th className={th}>Inmueble</th>}
            <th className={th}>Visitantes</th>
            <th className={th}>Operación</th>
            <th className={th}>Fecha visita</th>
            <th className={th}>Estado</th>
          </tr>
        </thead>
        <tbody>
          {hojas.map((h) => {
            const inmueble = db.properties.find((p) => p.id === h.inmueble_id);
            const fs = firmantesDe(db, h.id);
            return (
              <tr key={h.id} className="border-b border-line last:border-0 hover:bg-page/60">
                <td className={td}>
                  <Link href={hojaUrl(h.id)} className="font-semibold text-blue-brand hover:underline">{h.numero ?? "—"}</Link>
                </td>
                {!sinInmueble && <td className={cx(td, "max-w-48 truncate")}>{inmueble?.name ?? "—"}</td>}
                <td className={cx(td, "max-w-52 truncate")}>{fs.map((f) => f.nombre).join(", ") || "—"}</td>
                <td className={td}>{TIPO_OPERACION[h.tipo_operacion]}</td>
                <td className={td}>{h.fecha_hora_visita ? fechaHoraf(h.fecha_hora_visita) : datef(h.created_at)}</td>
                <td className={td}><HojaEstadoBadge estado={h.estado} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
