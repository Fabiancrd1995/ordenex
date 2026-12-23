"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import type { Notificacion } from "@/lib/notificaciones";
import { EVENTO_MARCADA, FilaNotificacion, type Marcada } from "@/components/notificacion";
import { cx } from "@/components/ui";

const CADA = 60_000;
type Datos = { filas: Notificacion[]; sinLeer: number };

/** Campana de avisos: junto al nombre de la empresa y, en celular, al lado de la lupa. */
export function Campana({ conLupa }: { conLupa: boolean }) {
  const ruta = usePathname();
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const enCurso = useRef<AbortController | null>(null);
  const guardando = useRef(0);
  const [abierta, setAbierta] = useState(false);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [falla, setFalla] = useState(false);

  const cargar = useCallback(async () => {
    // Mientras se guarda una marca, la respuesta podría traer el estado anterior: se consulta al terminar.
    if (guardando.current > 0) return;
    enCurso.current?.abort();
    const control = new AbortController();
    enCurso.current = control;
    try {
      const r = await fetch("/api/notificaciones", { signal: control.signal, cache: "no-store" });
      if (!r.ok || r.redirected) throw new Error();
      const nuevos = (await r.json()) as Datos;
      if (control.signal.aborted) return;
      setDatos(nuevos);
      setFalla(false);
    } catch {
      if (!control.signal.aborted) setFalla(true);
    }
  }, []);

  // Al cambiar de pantalla, cada minuto y al volver a la pestaña.
  useEffect(() => {
    const primera = window.setTimeout(cargar, 0);
    const consultar = () => {
      if (!document.hidden) void cargar();
    };
    const reloj = window.setInterval(consultar, CADA);
    document.addEventListener("visibilitychange", consultar);
    return () => {
      window.clearTimeout(primera);
      window.clearInterval(reloj);
      document.removeEventListener("visibilitychange", consultar);
    };
  }, [ruta, cargar]);

  useEffect(() => {
    const alMarcar = (e: Event) => {
      const { id, leida, fase } = (e as CustomEvent<Marcada>).detail;
      guardando.current += fase === "cambio" ? 1 : -1;
      if (fase === "cambio") {
        enCurso.current?.abort();
        setDatos((d) => {
          if (!d) return d;
          const fila = d.filas.find((f) => f.id === id);
          if (fila?.leida === leida) return d;
          return { sinLeer: Math.max(0, d.sinLeer + (leida ? -1 : 1)), filas: d.filas.map((f) => (f.id === id ? { ...f, leida } : f)) };
        });
      } else void cargar();
    };
    window.addEventListener(EVENTO_MARCADA, alMarcar);
    return () => {
      window.removeEventListener(EVENTO_MARCADA, alMarcar);
      enCurso.current?.abort();
    };
  }, [cargar]);

  useEffect(() => {
    if (!abierta) return;
    const fuera = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierta(false);
    };
    const tecla = (e: KeyboardEvent) => {
      // Con el buscador abierto encima, Esc cierra solo el buscador.
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      setAbierta(false);
      boton.current?.focus();
    };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierta]);

  const cerrar = () => setAbierta(false);
  const sinLeer = datos?.sinLeer ?? 0;

  return (
    <div ref={caja} className="print:hidden">
      <button
        ref={boton}
        type="button"
        onClick={() => {
          if (!abierta) void cargar();
          setAbierta(!abierta);
        }}
        aria-expanded={abierta}
        aria-controls="panel-notificaciones"
        aria-label={sinLeer ? `Notificaciones: ${sinLeer} sin leer` : "Notificaciones"}
        className={cx(
          "fixed top-3 z-30 rounded-lg border p-2 lg:left-[202px] lg:right-auto lg:top-4",
          conLupa ? "right-[60px]" : "right-3",
          abierta || sinLeer ? "border-primario/50 bg-superficie text-primario-claro" : "border-borde bg-superficie text-texto-suave hover:text-texto",
        )}
      >
        <Bell className="h-5 w-5" />
        {sinLeer > 0 && (
          <span aria-hidden className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#c0263a] px-1 text-[11px] font-bold tabular-nums text-white">
            {sinLeer > 99 ? "99+" : sinLeer}
          </span>
        )}
      </button>
      {abierta && (
        <section
          id="panel-notificaciones"
          aria-label="Notificaciones"
          className="aparecer fixed inset-x-3 top-16 z-30 flex max-h-[calc(100dvh-5rem)] flex-col overflow-hidden rounded-2xl border border-borde-fuerte bg-superficie shadow-2xl shadow-sombra sm:left-auto sm:w-[25rem] lg:left-[264px] lg:right-auto lg:top-4"
        >
          <h2 className="border-b border-borde px-4 py-3 font-semibold">Notificaciones</h2>
          {datos?.filas.length ? (
            <ul className="min-h-0 flex-1 overflow-y-auto">
              {datos.filas.map((n) => (
                <FilaNotificacion key={n.id} n={n} onAbrir={cerrar} />
              ))}
            </ul>
          ) : (
            <p className="px-6 py-10 text-center text-sm text-texto-suave">
              {datos ? "No tienes notificaciones." : falla ? "No se pudieron cargar. Revisa tu conexión." : "Cargando…"}
            </p>
          )}
          <Link href="/notificaciones" onClick={cerrar} className="border-t border-borde px-4 py-3 text-center text-sm font-medium text-primario-claro hover:bg-superficie-2">
            Ver todas
          </Link>
        </section>
      )}
    </div>
  );
}
