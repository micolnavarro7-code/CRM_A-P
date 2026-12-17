"use client";

// Botón «Generar hoja de visita». Lleva al formulario a pantalla completa
// (/hojas/nueva) precargando lo que ya se sabe: inmueble, contacto, cita y la
// fecha/hora de la visita.

import { FileSignature } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "../ui";

type Props = {
  inmuebleId?: string | null;
  contactoId?: string | null;
  citaId?: string | null;
  fecha?: string | null; // ISO con hora
  variant?: "primary" | "secondary" | "ghost" | "onDark";
  size?: "sm" | "md";
  className?: string;
  children?: React.ReactNode;
};

export function GenerarHojaButton({ inmuebleId, contactoId, citaId, fecha, variant = "primary", size = "md", className, children }: Props) {
  const router = useRouter();
  const ir = () => {
    const q = new URLSearchParams();
    if (inmuebleId) q.set("inmueble", inmuebleId);
    if (contactoId) q.set("contacto", contactoId);
    if (citaId) q.set("cita", citaId);
    if (fecha) q.set("fecha", fecha);
    const qs = q.toString();
    router.push(`/hojas/nueva${qs ? `?${qs}` : ""}`);
  };
  return (
    <Button variant={variant} size={size} icon={<FileSignature size={size === "sm" ? 14 : 16} />} className={className} onClick={ir}>
      {children ?? "Generar hoja de visita"}
    </Button>
  );
}
