// Generación del PDF de la hoja de visita con pdf-lib.
// Cabecera con la agencia y el número, datos de la visita, texto legal, firmas
// con su fecha y un pie con el hash SHA-256 del documento en todas las páginas.

import { PDFDocument, StandardFonts, rgb } from "https://esm.sh/pdf-lib@1.17.1";

const AGENCIA = { nombre: "A&P Real Estate S.L.", cif: "B00000000" };

type Firmante = { nombre: string; dni: string | null; telefono: string | null; email: string | null; firma_path: string | null; firmado_at: string | null };
type Hoja = { numero: string | null; tipo_operacion: string; fecha_hora_visita: string | null; texto_legal: string | null };
type Inmueble = { name: string; address: string | null; city: string | null } | null;

/** Cadena canónica que se hashea (coincide con la del cliente en lib/hojaPdf.ts). */
export function cadenaHash(hoja: Hoja, firmantes: Firmante[]): string {
  return [
    hoja.numero ?? "",
    hoja.texto_legal ?? "",
    ...firmantes.map((f) => `${f.nombre}|${f.dni ?? ""}|${f.firmado_at ?? ""}`),
  ].join("\n");
}

export async function sha256Hex(texto: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function dataUrlABytes(dataUrl: string): Uint8Array | null {
  const i = dataUrl.indexOf("base64,");
  if (i < 0) return null;
  const bin = atob(dataUrl.slice(i + 7));
  const bytes = new Uint8Array(bin.length);
  for (let j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
  return bytes;
}

function fechaHoraf(iso: string | null): string {
  if (!iso) return "—";
  const d = iso.slice(0, 10).split("-");
  const fecha = d.length === 3 ? `${d[2]}/${d[1]}/${d[0]}` : iso;
  const hora = iso.length > 10 ? iso.slice(11, 16) : "";
  return hora ? `${fecha} ${hora}` : fecha;
}

function inmuebleTexto(p: Inmueble): string {
  if (!p) return "—";
  const dir = [p.address, p.city].filter(Boolean).join(", ");
  return dir ? `${p.name} (${dir})` : p.name;
}

function envolver(texto: string, font: { widthOfTextAtSize: (t: string, s: number) => number }, size: number, max: number): string[] {
  const out: string[] = [];
  for (const parrafo of texto.split("\n")) {
    if (!parrafo.trim()) { out.push(""); continue; }
    let linea = "";
    for (const palabra of parrafo.split(/\s+/)) {
      const prueba = linea ? `${linea} ${palabra}` : palabra;
      if (font.widthOfTextAtSize(prueba, size) > max && linea) {
        out.push(linea);
        linea = palabra;
      } else {
        linea = prueba;
      }
    }
    if (linea) out.push(linea);
  }
  return out;
}

/** Devuelve { bytes, hash } del PDF de la hoja. */
export async function construirPdf(hoja: Hoja, firmantes: Firmante[], inmueble: Inmueble, agente: string): Promise<{ bytes: Uint8Array; hash: string }> {
  const hash = await sha256Hex(cadenaHash(hoja, firmantes));
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const A4: [number, number] = [595.28, 841.89];
  const M = 50;
  const tinta = rgb(0.12, 0.14, 0.19);
  const gris = rgb(0.47, 0.49, 0.55);
  const azul = rgb(0.23, 0.51, 0.96);

  let page = pdf.addPage(A4);
  const W = A4[0];
  const H = A4[1];
  let y = H - M;

  const texto = (t: string, x: number, yy: number, size: number, f = font, color = tinta) => page.drawText(t, { x, y: yy, size, font: f, color });

  const nuevaPaginaSi = (necesario: number) => {
    if (y - necesario < M + 40) { page = pdf.addPage(A4); y = H - M; }
  };

  // Cabecera
  page.drawRectangle({ x: 0, y: H - 8, width: W, height: 8, color: rgb(0.29, 0.31, 0.36) });
  texto(AGENCIA.nombre, M, y - 6, 16, bold);
  texto(`CIF ${AGENCIA.cif}`, M, y - 22, 9, font, gris);
  const num = hoja.numero ?? "HOJA DE VISITA";
  texto(num, W - M - bold.widthOfTextAtSize(num, 12), y - 6, 12, bold, azul);
  y -= 44;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, color: rgb(0.9, 0.91, 0.94), thickness: 1 });
  y -= 24;

  // Datos de la visita
  const fila = (k: string, v: string) => {
    texto(k, M, y, 10, bold, gris);
    texto(v || "—", M + 110, y, 10);
    y -= 18;
  };
  fila("Inmueble", inmuebleTexto(inmueble));
  fila("Agente", agente);
  fila("Fecha de la visita", fechaHoraf(hoja.fecha_hora_visita));
  fila("Operación", hoja.tipo_operacion);
  y -= 10;

  // Texto legal
  texto("Condiciones", M, y, 12, bold);
  y -= 18;
  const lineas = envolver(hoja.texto_legal ?? "", font, 9.5, W - M * 2);
  for (const ln of lineas) {
    nuevaPaginaSi(16);
    if (ln) texto(ln, M, y, 9.5, font, rgb(0.24, 0.25, 0.3));
    y -= 13;
  }
  y -= 14;

  // Firmantes
  nuevaPaginaSi(40);
  texto("Visitantes y firmas", M, y, 12, bold);
  y -= 24;
  for (const f of firmantes) {
    nuevaPaginaSi(110);
    texto(f.nombre, M, y, 11, bold);
    y -= 14;
    const detalle = [f.dni && `DNI ${f.dni}`, f.telefono, f.email].filter(Boolean).join("  ·  ");
    if (detalle) { texto(detalle, M, y, 8.5, font, gris); y -= 14; }
    // Recuadro de firma
    const boxW = 220, boxH = 70;
    page.drawRectangle({ x: M, y: y - boxH, width: boxW, height: boxH, borderColor: rgb(0.9, 0.91, 0.94), borderWidth: 1 });
    if (f.firma_path?.startsWith("data:image")) {
      const bytes = dataUrlABytes(f.firma_path);
      if (bytes) {
        try {
          const img = await pdf.embedPng(bytes);
          const escala = Math.min((boxW - 10) / img.width, (boxH - 10) / img.height);
          page.drawImage(img, { x: M + 5, y: y - boxH + 5, width: img.width * escala, height: img.height * escala });
        } catch { /* firma ilegible: se deja el recuadro vacío */ }
      }
    }
    y -= boxH + 4;
    texto(f.firmado_at ? `Firmado: ${fechaHoraf(f.firmado_at)}` : "Sin firmar", M, y, 8, font, gris);
    y -= 22;
  }

  // Pie con el hash en todas las páginas
  const paginas = pdf.getPages();
  paginas.forEach((p, i) => {
    p.drawText(`SHA-256: ${hash}`, { x: M, y: 28, size: 6.5, font, color: rgb(0.6, 0.62, 0.66) });
    const pie = `${AGENCIA.nombre} · ${num} · pág. ${i + 1}/${paginas.length}`;
    p.drawText(pie, { x: W - M - font.widthOfTextAtSize(pie, 6.5), y: 28, size: 6.5, font, color: rgb(0.6, 0.62, 0.66) });
  });

  const bytes = await pdf.save();
  return { bytes, hash };
}
