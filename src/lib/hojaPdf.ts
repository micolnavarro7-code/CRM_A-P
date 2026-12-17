// PDF de la hoja de visita en el cliente (jsPDF). Se usa en modo local y como
// descarga de respaldo. En modo Supabase, el PDF «oficial» (con su hash en el
// pie y guardado en el bucket privado) lo genera la Edge Function con pdf-lib;
// este genera el mismo documento para que la descarga funcione siempre.

import { jsPDF } from "jspdf";
import { AGENCIA, fechaHoraf, inmuebleTexto } from "./hojas";
import type { HojaVisita, HojaVisitaFirmante, Property } from "./types";

/** SHA-256 en hexadecimal de un texto (para el pie del documento). */
export async function sha256Hex(texto: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

type Datos = {
  hoja: HojaVisita;
  firmantes: HojaVisitaFirmante[];
  inmueble: Property | undefined;
  agente: string;
};

/** Cadena canónica que se hashea (debe coincidir con la de la Edge Function). */
export function cadenaHash({ hoja, firmantes }: Pick<Datos, "hoja" | "firmantes">): string {
  return [
    hoja.numero ?? "",
    hoja.texto_legal ?? "",
    ...firmantes.map((f) => `${f.nombre}|${f.dni ?? ""}|${f.firmado_at ?? ""}`),
  ].join("\n");
}

/** Devuelve el PDF como Blob. */
export async function generarHojaPDF({ hoja, firmantes, inmueble, agente }: Datos): Promise<Blob> {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 18;
  let y = M;

  const hash = await sha256Hex(cadenaHash({ hoja, firmantes }));

  // --- Cabecera: marca de agencia + número de hoja ---------------------
  doc.setFillColor(74, 79, 92); // --color-slate-brand
  doc.rect(0, 0, W, 4, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(31, 36, 48);
  doc.text(AGENCIA.nombre, M, y + 6);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(120, 126, 140);
  doc.text(`CIF ${AGENCIA.cif}${AGENCIA.direccion ? ` · ${AGENCIA.direccion}` : ""}`, M, y + 11);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(59, 130, 246);
  doc.text(hoja.numero ?? "HOJA DE VISITA", W - M, y + 6, { align: "right" });
  y += 20;

  doc.setDrawColor(230, 233, 239);
  doc.line(M, y, W - M, y);
  y += 8;

  // --- Datos de la visita ---------------------------------------------
  doc.setFontSize(10);
  const fila = (k: string, v: string) => {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(91, 97, 112);
    doc.text(k, M, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(31, 36, 48);
    doc.text(v || "—", M + 34, y);
    y += 6;
  };
  fila("Inmueble", inmuebleTexto(inmueble));
  fila("Agente", agente);
  fila("Fecha de la visita", fechaHoraf(hoja.fecha_hora_visita));
  fila("Operación", hoja.tipo_operacion);
  y += 4;

  // --- Texto legal -----------------------------------------------------
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(31, 36, 48);
  doc.text("Condiciones", M, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(60, 64, 76);
  const parrafos = (hoja.texto_legal ?? "").split("\n").filter((p) => p.trim());
  for (const p of parrafos) {
    const lineas = doc.splitTextToSize(p, W - M * 2) as string[];
    for (const ln of lineas) {
      if (y > H - 60) { doc.addPage(); y = M; }
      doc.text(ln, M, y);
      y += 5;
    }
    y += 2;
  }

  // --- Firmantes y firmas ---------------------------------------------
  y += 4;
  if (y > H - 70) { doc.addPage(); y = M; }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(31, 36, 48);
  doc.text("Visitantes y firmas", M, y);
  y += 8;

  const colW = (W - M * 2 - 8) / 2;
  let col = 0;
  let filaY = y;
  for (const f of firmantes) {
    if (filaY > H - 55) { doc.addPage(); filaY = M; col = 0; }
    const x = M + col * (colW + 8);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(31, 36, 48);
    doc.text(f.nombre, x, filaY);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(120, 126, 140);
    const detalle = [f.dni && `DNI ${f.dni}`, f.telefono, f.email].filter(Boolean).join(" · ");
    if (detalle) doc.text(doc.splitTextToSize(detalle, colW) as string[], x, filaY + 4);
    // Recuadro de firma
    const boxY = filaY + 8;
    doc.setDrawColor(230, 233, 239);
    doc.rect(x, boxY, colW, 24);
    if (f.firma_path?.startsWith("data:image")) {
      try { doc.addImage(f.firma_path, "PNG", x + 2, boxY + 2, colW - 4, 20); } catch {}
    }
    doc.setFontSize(7.5);
    doc.setTextColor(120, 126, 140);
    doc.text(f.firmado_at ? `Firmado: ${fechaHoraf(f.firmado_at)}` : "Sin firmar", x, boxY + 29);
    col = col === 0 ? 1 : 0;
    if (col === 0) filaY = boxY + 36;
  }

  // --- Pie con hash en todas las páginas -------------------------------
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(150, 155, 168);
    doc.text(`SHA-256: ${hash}`, M, H - 10);
    doc.text(`${AGENCIA.nombre} · ${hoja.numero ?? ""} · pág. ${i}/${paginas}`, W - M, H - 10, { align: "right" });
  }

  return doc.output("blob");
}

/** Genera y descarga el PDF en el navegador. */
export async function descargarHojaPDF(datos: Datos): Promise<void> {
  const blob = await generarHojaPDF(datos);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${datos.hoja.numero ?? "hoja-visita"}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}
