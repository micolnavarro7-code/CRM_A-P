"use client";

import { useMemo } from "react";
import { normKey, parseDate, parseNum } from "@/lib/export";
import { datef, eurf, monthISO, uid } from "@/lib/format";
import { useData } from "@/lib/store";
import type { Partner, Transaction } from "@/lib/types";
import { Badge } from "../ui";
import { CsvImporter, type ImportSpec, type Pick } from "../import/CsvImporter";

// La hoja de caja de la agencia: cada fila lleva el importe en la columna del
// socio que lo movió (Pedro o Alex). Importe positivo = ingreso, negativo =
// gasto. La fecha es irregular (mes, fecha real o nada): se interpreta lo mejor
// posible y, si no hay, va al 1 de enero marcada para revisar.

const AÑO = 2026;

const COLUMNS = ["Pedro", "Alex", "Concepto", "Fecha", "Nota"];

const ALIAS: Record<string, string[]> = {
  pedro: ["pedro"],
  alex: ["alex"],
  concepto: ["concepto", "concept", "descripcion", "detalle", "movimiento"],
  fecha: ["fecha", "mes", "date", "dia"],
  nota: ["nota", "notas", "observaciones", "pagado_por", "pagado", "quien_paga"],
};

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const MESES_KEY = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const mesEnTexto = (s: string) => MESES_KEY.findIndex((m) => sinTildes(s).includes(m));

/** Nº de serie de Excel (días desde 1899-12-30) → [año, mes0, día]. */
function serialAFecha(n: number): [number, number, number] {
  const d = new Date(Date.UTC(1899, 11, 30) + n * 86_400_000);
  return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()];
}

/** Interpreta la celda de fecha. Fuerza el año al de la hoja. defecto=true si no se pudo leer. */
function parseFecha(raw: string | undefined): { date: string; defecto: boolean } {
  const s = (raw ?? "").trim();
  if (s) {
    const iso = parseDate(s); // ISO o DD/MM/AAAA
    if (iso) return { date: `${AÑO}-${iso.slice(5)}`, defecto: false };
    const t = Date.parse(s); // "Fri Jan 02 2026 …"
    if (!Number.isNaN(t)) {
      const d = new Date(t);
      return { date: `${AÑO}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, defecto: false };
    }
    const num = Number(s.replace(",", ".")); // nº de serie de Excel
    if (Number.isFinite(num) && num >= 20_000 && num < 60_000) {
      const [, m, d] = serialAFecha(num);
      return { date: `${AÑO}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`, defecto: false };
    }
    const mi = mesEnTexto(s); // "octubre", "27-29 junio", "Nov/dic"…
    if (mi >= 0) return { date: monthISO(AÑO, mi), defecto: false };
  }
  return { date: `${AÑO}-01-01`, defecto: true };
}

/** Categoría a partir del concepto, para que el resumen y la comisión cuadren. */
function categoriza(concepto: string, kind: Transaction["kind"]): string {
  const c = sinTildes(concepto);
  if (c.includes("comision")) return "Comisión";
  if (c.includes("limpieza") || c.includes("jesulina") || c.includes("kadiya") || c.includes("limpia")) return "Limpieza";
  if (c.includes("internet") || c.includes("luz") || c.includes("agua") || c.includes("gas ") || c.includes("suministro")) return "Suministros";
  if (c.includes("impuesto") || c.includes("multa") || c.includes("iva") || c.includes("irpf") || c.includes("hacienda")) return "Impuestos";
  if (c.includes("fianza")) return "Fianzas";
  if (c.includes("software") || c.includes(" ia ") || c.includes("elevenlabs") || c.includes("magnific")) return "Software";
  if (c.includes("reserva") || c.includes("renta") || c.includes("noche") || c.includes("pago denia") || c.includes("airbnb") || c.includes("booking")) return "Renta";
  return kind === "ingreso" ? "Ingreso" : "Gasto";
}

/** Un movimiento importado + si su fecha fue puesta por defecto (solo para la vista previa). */
type Mov = Transaction & { _defecto: boolean; _socio: string };

export function parseMovimientos(rows: Pick[], pedro: Partner, alex: Partner): (Mov | string)[] {
  return rows.map((pick) => {
    const vp = parseNum(pick("pedro"));
    const va = parseNum(pick("alex"));
    const socio = vp != null ? pedro : va != null ? alex : null;
    const v = vp != null ? vp : va;
    if (socio == null || v == null) return "Fila sin importe en Pedro ni en Alex";
    if (v === 0) return "Importe 0";
    const concepto = pick("concepto");
    if (!concepto) return "Falta el concepto";

    const kind: Transaction["kind"] = v >= 0 ? "ingreso" : "gasto";
    const { date, defecto } = parseFecha(pick("fecha"));
    const nota = pick("nota");
    // La nota (p. ej. «pagado por alex») se conserva en el concepto: no hay campo aparte.
    const concept = nota ? `${concepto} · ${nota}` : concepto;

    return {
      id: uid(),
      property_id: null,
      contact_id: null,
      kind,
      category: categoriza(concepto, kind),
      concept,
      amount: Math.abs(v),
      date,
      status: "conciliado", // es dinero ya movido
      source: "importado",
      payment_method: "efectivo", // hoja de caja; se puede matizar luego
      scope: "empresa",
      partner_id: socio.id, // quién lo movió
      partner_entry: null,
      has_receipt: false,
      invoice_ref: null,
      _defecto: defecto,
      _socio: socio.name,
    };
  });
}

export function ContabilidadImport({ onClose }: { onClose: () => void }) {
  const { db, insert } = useData();

  // Resuelve los dos socios: usa los existentes (por nombre) o crea Pedro/Alex.
  const { pedro, alex, nuevos } = useMemo(() => {
    const find = (n: string) => db.partners.find((p) => normKey(p.name) === n);
    const pedro = find("pedro") ?? { id: uid(), name: "Pedro" };
    const alex = find("alex") ?? { id: uid(), name: "Alex" };
    const nuevos = [pedro, alex].filter((s) => !db.partners.some((p) => p.id === s.id));
    return { pedro, alex, nuevos };
  }, [db.partners]);

  const spec: ImportSpec<Mov> = {
    title: "Importar contabilidad (caja Pedro/Alex)",
    noun: ["movimiento", "movimientos"],
    columns: COLUMNS,
    alias: ALIAS,
    help: (
      <>
        Cada fila lleva el importe en la columna del socio que lo movió, <b>Pedro</b> o <b>Alex</b> (solo una de las dos). Importe positivo = ingreso,
        negativo = gasto. Toda la hoja se toma como <b>{AÑO}</b>; la fecha puede ser un mes («octubre»), una fecha o quedar vacía (irá al 1 de enero,
        marcada). Se importan como movimientos de empresa en efectivo; podrás matizar la forma de pago después.
      </>
    ),
    template: {
      name: "plantilla-contabilidad",
      rows: [
        [595, "", "Comisión mes · Huertas", "octubre", ""],
        [-80, "", "Limpieza incienso y renedo", "febrero", ""],
        ["", 450, "Comisión Renedo y renta", "08/09/2026", "lo tiene Alex"],
      ],
    },
    parse: (rows) => parseMovimientos(rows, pedro, alex),
    preview: [
      { label: "Socio", cell: (m) => <Badge className={m._socio === "Pedro" ? "bg-[#DBEAFE] text-[#1D4ED8]" : "bg-[#EDE9FE] text-[#6D28D9]"}>{m._socio}</Badge> },
      { label: "Concepto", cell: (m) => m.concept },
      { label: "Fecha", cell: (m) => (m._defecto ? <span className="text-[#B45309]">{datef(m.date)} · por defecto</span> : datef(m.date)) },
      { label: "Categoría", cell: (m) => m.category },
      { label: "Importe", cell: (m) => <span className={m.kind === "ingreso" ? "text-ingreso" : "text-gasto"}>{m.kind === "gasto" ? "−" : ""}{eurf(m.amount)}</span>, right: true },
    ],
    key: (m) => m.id,
    save: async (items) => {
      if (nuevos.length) await insert("partners", nuevos);
      // Deja solo las columnas de la tabla (fuera los campos _ de vista previa).
      const limpio = items.map((m): Transaction => ({
        id: m.id, property_id: m.property_id, contact_id: m.contact_id, kind: m.kind, category: m.category,
        concept: m.concept, amount: m.amount, date: m.date, status: m.status, source: m.source,
        payment_method: m.payment_method, scope: m.scope, partner_id: m.partner_id, partner_entry: m.partner_entry,
        has_receipt: m.has_receipt, invoice_ref: m.invoice_ref,
      }));
      await insert("transactions", limpio);
    },
  };

  return <CsvImporter spec={spec} onClose={onClose} />;
}
