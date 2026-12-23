"use client";

import { useActionState, useEffect, useState, useSyncExternalStore } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";

// Avisos cortos en la esquina («Orden creada»). Viven fuera de los formularios: así se ven
// aunque la acción cierre el panel o lleve a otra pantalla. Los errores siguen junto al formulario.

type TipoAviso = "exito" | "error";
type AvisoCorto = { id: number; texto: string; tipo: TipoAviso };

const DURACION = 5000;
const NINGUNO: AvisoCorto[] = [];
let lista = NINGUNO;
let siguiente = 1;
const oyentes = new Set<() => void>();

function cambiar(nueva: AvisoCorto[]) {
  lista = nueva;
  oyentes.forEach((avisar) => avisar());
}
function suscribir(avisar: () => void) {
  oyentes.add(avisar);
  return () => {
    oyentes.delete(avisar);
  };
}

export function mostrarAviso(texto: string, tipo: TipoAviso = "exito") {
  cambiar([...lista, { id: siguiente++, texto, tipo }].slice(-3));
}
const quitar = (id: number) => cambiar(lista.filter((a) => a.id !== id));

function Tarjetita({ aviso }: { aviso: AvisoCorto }) {
  const [enPausa, setEnPausa] = useState(false);
  useEffect(() => {
    if (enPausa) return;
    const t = setTimeout(() => quitar(aviso.id), DURACION);
    return () => clearTimeout(t);
  }, [aviso.id, enPausa]);
  return (
    <div
      onMouseEnter={() => setEnPausa(true)}
      onMouseLeave={() => setEnPausa(false)}
      className="aparecer pointer-events-auto flex items-start gap-3 rounded-xl border border-borde-fuerte bg-superficie-2 px-4 py-3 text-sm text-texto shadow-xl shadow-sombra"
    >
      {aviso.tipo === "error" ? (
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-peligro" />
      ) : (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-exito" />
      )}
      <span className="flex-1">{aviso.texto}</span>
      <button type="button" onClick={() => quitar(aviso.id)} className="text-texto-tenue hover:text-texto" aria-label="Cerrar aviso">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function Avisos() {
  const avisos = useSyncExternalStore(suscribir, () => lista, () => NINGUNO);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col gap-2 sm:left-auto sm:w-96 print:hidden">
      {avisos.map((a) => (
        <Tarjetita key={a.id} aviso={a} />
      ))}
    </div>
  );
}

type Resultado = { error?: string; ok?: string } | undefined;

const codigoNext = (e: unknown) => String((e as { digest?: unknown } | null)?.digest ?? "");

/**
 * Igual que useActionState, pero muestra el mensaje de éxito como aviso corto.
 * `alRedirigir` es el mensaje de las acciones que terminan llevando a otra pantalla.
 */
export function useAccion<T extends Resultado>(accion: (previo: T, datos: FormData) => Promise<T>, alRedirigir?: string) {
  return useActionState<T, FormData>(async (previo, datos) => {
    try {
      const resultado = await accion(previo as T, datos);
      if (resultado?.ok) mostrarAviso(resultado.ok);
      return resultado;
    } catch (e) {
      // Next usa excepciones internas para redirigir: se dejan pasar.
      if (codigoNext(e).startsWith("NEXT_")) {
        if (alRedirigir && codigoNext(e).startsWith("NEXT_REDIRECT")) mostrarAviso(alRedirigir);
        throw e;
      }
      return { error: "No recibimos respuesta del servidor. Revisa tu conexión y confirma si el cambio quedó guardado antes de repetirlo." } as T;
    }
  }, undefined as Awaited<T>);
}
