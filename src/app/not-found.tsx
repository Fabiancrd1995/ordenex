import type { Metadata } from "next";
import NoEncontrado from "./(app)/not-found";

export const metadata: Metadata = { title: "Página no encontrada" };

/** Direcciones que no existen (fuera del menú de la app). */
export default function PaginaInexistente() {
  return (
    <main className="fondo-ingreso flex min-h-screen items-center justify-center">
      <NoEncontrado />
    </main>
  );
}
