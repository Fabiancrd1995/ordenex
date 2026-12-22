import type { ReactNode } from "react";

/** Pantalla completa para errores, páginas inexistentes y accesos denegados. */
export function PantallaMensaje({ icono, titulo, children, acciones }: { icono: ReactNode; titulo: string; children: ReactNode; acciones: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-24 text-center">
      <span className="rounded-2xl border border-borde bg-superficie p-4 text-primario-claro">{icono}</span>
      <h1 className="mt-5 text-xl font-semibold">{titulo}</h1>
      <p className="mt-2 max-w-md text-sm text-texto-suave">{children}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">{acciones}</div>
    </div>
  );
}
