"use client";

import { useId, useRef, type ReactNode } from "react";
import { AlertTriangle, HelpCircle } from "lucide-react";
import { Boton, cx } from "@/components/ui";

/** Formulario que pide confirmación en una ventana propia antes de enviarse. */
export function FormularioConfirmado({
  accion,
  titulo,
  mensaje,
  confirmar,
  volver = "Volver",
  peligro = false,
  className,
  children,
}: {
  accion: (datos: FormData) => void;
  titulo: string;
  mensaje: ReactNode;
  confirmar: string;
  volver?: string;
  peligro?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const formulario = useRef<HTMLFormElement>(null);
  const ventana = useRef<HTMLDialogElement>(null);
  const confirmado = useRef(false);
  const id = useId();
  const Icono = peligro ? AlertTriangle : HelpCircle;

  return (
    <>
      <form
        ref={formulario}
        action={accion}
        className={className}
        onSubmit={(e) => {
          if (confirmado.current) {
            confirmado.current = false;
            return;
          }
          e.preventDefault();
          ventana.current?.showModal();
        }}
      >
        {children}
      </form>
      <dialog
        ref={ventana}
        role="alertdialog"
        aria-labelledby={`${id}-t`}
        aria-describedby={`${id}-m`}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        className="ventana m-auto w-[calc(100%-2rem)] max-w-md whitespace-normal rounded-2xl border border-borde-fuerte bg-superficie p-0 text-left text-texto shadow-2xl shadow-sombra"
      >
        <div className="p-6">
          <div className="flex gap-4">
            <span className={cx("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", peligro ? "tinte-peligro text-peligro" : "tinte-primario text-primario-claro")}>
              <Icono className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 id={`${id}-t`} className="text-base font-semibold">
                {titulo}
              </h2>
              <p id={`${id}-m`} className="mt-1.5 text-sm text-texto-suave">
                {mensaje}
              </p>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Boton type="button" variante="secundario" onClick={() => ventana.current?.close()}>
              {volver}
            </Boton>
            <Boton
              type="button"
              variante={peligro ? "peligro" : "primario"}
              onClick={() => {
                ventana.current?.close();
                confirmado.current = true;
                formulario.current?.requestSubmit();
                confirmado.current = false;
              }}
            >
              {confirmar}
            </Boton>
          </div>
        </div>
      </dialog>
    </>
  );
}
