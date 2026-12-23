"use client";

import Link from "next/link";
import { useEffect } from "react";
import { CloudOff, RotateCcw } from "lucide-react";
import { PantallaMensaje } from "@/components/pantalla-mensaje";
import { Boton } from "@/components/ui";

export default function ErrorPagina({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => console.error(error), [error]);
  return (
    <PantallaMensaje
      icono={<CloudOff className="h-8 w-8" />}
      titulo="No pudimos cargar esta página"
      acciones={
        <>
          <Boton type="button" onClick={() => window.location.reload()}>
            <RotateCcw className="h-4 w-4" /> Intentar de nuevo
          </Boton>
          <Link href="/inicio">
            <Boton type="button" variante="secundario">Volver al inicio</Boton>
          </Link>
        </>
      }
    >
      Puede ser un problema pasajero de conexión. Si se repite, avísale al administrador
      {error.digest ? (
        <>
          {" "}
          con este código: <span className="font-mono text-texto">{error.digest}</span>
        </>
      ) : null}
      .
    </PantallaMensaje>
  );
}
