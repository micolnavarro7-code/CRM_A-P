"use client";

// Formulario de nueva hoja de visita, a pantalla completa. Lee de la query los
// datos a precargar (inmueble, contacto, cita, fecha), para poder exportar la
// web como estática.

import { Suspense } from "react";
import { HojaForm } from "@/components/hojas/HojaForm";
import { Loading } from "@/components/ui";
import { useSearchParams } from "next/navigation";

export default function NuevaHojaPage() {
  return (
    <Suspense fallback={<Loading />}>
      <DesdeUrl />
    </Suspense>
  );
}

function DesdeUrl() {
  const sp = useSearchParams();
  return (
    <HojaForm
      inmuebleId={sp.get("inmueble")}
      contactoId={sp.get("contacto")}
      citaId={sp.get("cita")}
      fecha={sp.get("fecha")}
    />
  );
}
