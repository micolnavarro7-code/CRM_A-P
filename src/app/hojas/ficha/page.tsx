"use client";

// Detalle de una hoja de visita (por query ?id=…, para la web estática).

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { HojaDetalle } from "@/components/hojas/HojaDetalle";
import { Loading } from "@/components/ui";

export default function HojaFichaPage() {
  return (
    <Suspense fallback={<Loading />}>
      <DesdeUrl />
    </Suspense>
  );
}

function DesdeUrl() {
  const sp = useSearchParams();
  return <HojaDetalle id={sp.get("id") ?? ""} />;
}
