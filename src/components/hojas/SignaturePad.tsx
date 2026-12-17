"use client";

// Lienzo de firma táctil (signature_pad). Pensado para el móvil: ocupa el
// ancho disponible, se adapta a la densidad de pantalla y expone «Borrar» y
// «Confirmar». Al confirmar devuelve la firma como PNG (data URL).

import { Eraser } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import SignaturePadLib from "signature_pad";
import { Button } from "../ui";

export function SignaturePad({ onConfirm, disabled }: { onConfirm: (pngDataUrl: string) => void; disabled?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePadLib | null>(null);
  const [vacio, setVacio] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Ajusta el lienzo a su tamaño real en píxeles para que la firma no salga pixelada.
    const resize = () => {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const { width } = canvas.getBoundingClientRect();
      canvas.width = width * ratio;
      canvas.height = 180 * ratio;
      const ctx = canvas.getContext("2d");
      ctx?.scale(ratio, ratio);
      padRef.current?.clear();
      setVacio(true);
    };

    const pad = new SignaturePadLib(canvas, { penColor: "#1f2430", backgroundColor: "#ffffff" });
    padRef.current = pad;
    pad.addEventListener("endStroke", () => setVacio(pad.isEmpty()));
    resize();
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      pad.off();
    };
  }, []);

  const borrar = () => {
    padRef.current?.clear();
    setVacio(true);
  };

  const confirmar = () => {
    const pad = padRef.current;
    if (!pad || pad.isEmpty()) return;
    onConfirm(pad.toDataURL("image/png"));
  };

  return (
    <div>
      <canvas
        ref={canvasRef}
        className="h-[180px] w-full touch-none rounded-xl border border-line bg-white"
        aria-label="Lienzo de firma"
      />
      <div className="mt-2 flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" icon={<Eraser size={14} />} onClick={borrar} disabled={disabled}>Borrar</Button>
        <Button size="sm" onClick={confirmar} disabled={disabled || vacio}>Confirmar firma</Button>
      </div>
    </div>
  );
}
