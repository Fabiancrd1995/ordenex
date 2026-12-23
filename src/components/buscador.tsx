"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Boxes, ClipboardList, Contact, LoaderCircle, Search, UserRoundSearch } from "lucide-react";
import type { GrupoBusqueda } from "@/lib/buscador";
import { Etiqueta, cx } from "@/components/ui";

const EVENTO = "ordenex:buscar";
const ESPERA = 220; // ms sin escribir antes de consultar
const ICONOS = { ordenes: ClipboardList, clientes: Contact, prospectos: UserRoundSearch, productos: Boxes };
const TECLA = "rounded border border-borde-fuerte bg-superficie-3 px-1.5 py-0.5 font-sans text-[11px] font-semibold text-texto-suave";

const abrirBuscador = () => window.dispatchEvent(new Event(EVENTO));

/** Casilla "Buscar…" del menú lateral. */
export function BotonBuscar() {
  return (
    <button
      type="button"
      onClick={abrirBuscador}
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K"
      className="flex w-full items-center gap-2.5 rounded-lg border border-borde bg-superficie-2 px-2.5 py-2 text-sm text-texto-suave transition hover:border-borde-fuerte hover:text-texto"
    >
      <Search className="h-4 w-4" />
      <span className="flex-1 text-left">Buscar…</span>
      <kbd className={TECLA}>Ctrl K</kbd>
    </button>
  );
}

/** Minúsculas y sin tildes, letra por letra. */
const plano = (t: string) =>
  t
    .split("")
    .map((c) => c.normalize("NFD")[0].toLowerCase()[0])
    .join("");

/** Marca cada palabra buscada, en cualquier orden y sin importar las tildes. */
function Resaltado({ texto, termino }: { texto: string; termino: string }) {
  const palabras = plano(termino).split(/\s+/).filter((p) => p.length > 1 || /\d/.test(p));
  if (!palabras.length) return texto;
  // `plano` conserva el largo del texto, así las posiciones coinciden con el original.
  const base = plano(texto);
  const marcado = new Array<boolean>(texto.length).fill(false);
  for (const p of palabras) for (let i = base.indexOf(p); i >= 0; i = base.indexOf(p, i + p.length)) marcado.fill(true, i, i + p.length);
  const trozos: { t: string; m: boolean }[] = [];
  for (let i = 0; i < texto.length; i++) {
    const ultimo = trozos.at(-1);
    if (ultimo && ultimo.m === marcado[i]) ultimo.t += texto[i];
    else trozos.push({ t: texto[i], m: marcado[i] });
  }
  return trozos.map(({ t, m }, i) =>
    m ? (
      <mark key={i} className="rounded-sm bg-primario/30 text-texto">
        {t}
      </mark>
    ) : (
      t
    ),
  );
}

type Estado = "quieto" | "buscando" | "listo" | "sesion" | "error";

/** Ventana del buscador general: Ctrl+K, la casilla del menú o la lupa en celular. */
export function Buscador() {
  const router = useRouter();
  const id = useId();
  const ventana = useRef<HTMLDialogElement>(null);
  const reloj = useRef<number | undefined>(undefined);
  const enCurso = useRef<AbortController | null>(null);
  const [texto, setTexto] = useState("");
  const [estado, setEstado] = useState<Estado>("quieto");
  const [respuesta, setRespuesta] = useState<{ termino: string; grupos: GrupoBusqueda[] }>({ termino: "", grupos: [] });
  const [activo, setActivo] = useState(0);

  const grupos = respuesta.grupos;
  const filas = grupos.flatMap((g) => g.filas);

  useEffect(() => {
    const abrir = () => {
      // No se abre encima de una ventana de confirmación.
      if (!document.querySelector("dialog[open]")) ventana.current?.showModal();
    };
    const teclas = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      if (ventana.current?.open) ventana.current.close();
      else abrir();
    };
    window.addEventListener(EVENTO, abrir);
    window.addEventListener("keydown", teclas);
    return () => {
      window.removeEventListener(EVENTO, abrir);
      window.removeEventListener("keydown", teclas);
      window.clearTimeout(reloj.current);
      enCurso.current?.abort();
    };
  }, []);

  function detener() {
    window.clearTimeout(reloj.current);
    enCurso.current?.abort();
    enCurso.current = null;
  }

  function limpiar() {
    detener();
    setTexto("");
    setEstado("quieto");
    setRespuesta({ termino: "", grupos: [] });
    setActivo(0);
  }

  async function consultar(termino: string) {
    const control = new AbortController();
    enCurso.current = control;
    try {
      const r = await fetch("/api/buscar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: termino }),
        signal: control.signal,
      });
      // Sin sesión, el servidor responde 401 o lleva a la página de ingreso.
      if (r.status === 401 || r.redirected) return setEstado("sesion");
      if (!r.ok) throw new Error();
      const { grupos } = (await r.json()) as { grupos: GrupoBusqueda[] };
      if (control.signal.aborted) return;
      setRespuesta({ termino, grupos });
      setActivo(0);
      setEstado("listo");
    } catch {
      if (!control.signal.aborted) setEstado("error");
    }
  }

  function escribir(valor: string) {
    detener();
    setTexto(valor);
    const termino = valor.trim();
    if (!termino || (termino.length < 2 && !/\d/.test(termino))) {
      setEstado("quieto");
      setRespuesta({ termino: "", grupos: [] });
      return;
    }
    setEstado("buscando");
    reloj.current = window.setTimeout(() => consultar(termino), ESPERA);
  }

  function mover(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && filas.length) {
      e.preventDefault();
      const n = (activo + (e.key === "ArrowDown" ? 1 : -1) + filas.length) % filas.length;
      setActivo(n);
      document.getElementById(`${id}-${n}`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      // Mientras busca, lo que se ve es del texto anterior: no se abre nada equivocado.
      if (estado !== "listo" || !filas[activo]) return;
      ventana.current?.close();
      router.push(filas[activo].href);
    }
  }

  const cerrar = () => ventana.current?.close();
  const mensaje =
    estado === "sesion"
      ? "Tu sesión terminó. Vuelve a ingresar para buscar."
      : estado === "error"
        ? "No se pudo buscar. Revisa tu conexión e inténtalo de nuevo."
        : estado === "listo" && !filas.length
          ? `No encontramos nada con «${respuesta.termino}».`
          : estado === "quieto"
            ? "Escribe un número de orden o guía, un nombre, documento, teléfono, producto o SKU."
            : estado === "buscando" && !filas.length
              ? "Buscando…"
              : null;

  return (
    <>
      <button
        type="button"
        onClick={abrirBuscador}
        aria-haspopup="dialog"
        aria-label="Buscar"
        className="fixed right-3 top-3 z-30 rounded-lg border border-borde bg-superficie p-2 lg:hidden"
      >
        <Search className="h-5 w-5" />
      </button>
      <dialog
        ref={ventana}
        aria-label="Buscador general"
        onClose={limpiar}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        className="ventana m-0 h-dvh max-h-none w-full max-w-none bg-superficie p-0 text-texto shadow-2xl shadow-sombra sm:mx-auto sm:mt-[10vh] sm:h-fit sm:max-w-2xl sm:rounded-2xl sm:border sm:border-borde-fuerte"
      >
        <div className="flex h-full flex-col sm:max-h-[78vh]">
          <div className="flex items-center gap-3 border-b border-borde px-4 py-3.5">
            {estado === "buscando" ? (
              <LoaderCircle className="h-5 w-5 shrink-0 animate-spin text-primario-claro" />
            ) : (
              <Search className="h-5 w-5 shrink-0 text-texto-suave" />
            )}
            <input
              autoFocus
              value={texto}
              onChange={(e) => escribir(e.target.value)}
              onKeyDown={mover}
              maxLength={60}
              placeholder="Buscar órdenes, clientes, productos…"
              role="combobox"
              aria-label="Buscar"
              aria-expanded={filas.length > 0}
              aria-controls={`${id}-lista`}
              aria-activedescendant={filas.length ? `${id}-${activo}` : undefined}
              aria-autocomplete="list"
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-texto-tenue"
            />
            <button type="button" onClick={cerrar} className="shrink-0 text-sm text-texto-suave hover:text-texto">
              <span className="sm:hidden">Cerrar</span>
              <kbd className={cx(TECLA, "hidden sm:inline")}>Esc</kbd>
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto pb-2">
            <p role="status" className={mensaje ? "px-6 py-9 text-center text-sm text-texto-suave" : "sr-only"}>
              {mensaje ?? `${filas.length} resultados`}
            </p>
            {!mensaje && (
              <div id={`${id}-lista`} role="listbox" aria-label="Resultados" className={cx(estado === "buscando" && "opacity-60")}>
                {grupos.map((g, ig) => {
                  const Icono = ICONOS[g.tipo];
                  const antes = grupos.slice(0, ig).reduce((s, x) => s + x.filas.length, 0);
                  return (
                    <div key={g.tipo} role="group" aria-label={g.titulo}>
                      <div className="flex items-center justify-between px-4 pb-1.5 pt-3.5 text-xs">
                        <p className="font-semibold uppercase tracking-wider text-texto-tenue">{g.titulo}</p>
                        {g.verTodos && (
                          <Link href={g.verTodos} onClick={cerrar} className="font-medium text-primario-claro hover:underline">
                            Ver {g.tipo === "ordenes" ? "todas" : "todos"} ({g.total})
                          </Link>
                        )}
                      </div>
                      {g.filas.map((f, i) => {
                        const n = antes + i;
                        return (
                          <Link
                            key={f.href}
                            id={`${id}-${n}`}
                            href={f.href}
                            prefetch={false}
                            role="option"
                            aria-selected={n === activo}
                            tabIndex={-1}
                            onClick={cerrar}
                            onMouseMove={() => n !== activo && setActivo(n)}
                            className={cx(
                              "mx-2 flex items-center gap-3 rounded-lg border px-2.5 py-2",
                              n === activo ? "border-primario/60 bg-primario/15" : "border-transparent",
                            )}
                          >
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-superficie-3 text-primario-claro">
                              <Icono className="h-4 w-4" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold">
                                <Resaltado texto={f.titulo} termino={respuesta.termino} />
                              </span>
                              <span className="block truncate text-xs text-texto-suave">
                                <Resaltado texto={f.detalle} termino={respuesta.termino} />
                              </span>
                            </span>
                            <span className="flex shrink-0 flex-col items-end gap-1 text-sm tabular-nums">
                              {f.valor}
                              {f.estado && <Etiqueta tono={f.estado.tono}>{f.estado.texto}</Etiqueta>}
                              {f.nota && <span className="text-xs text-texto-suave">{f.nota}</span>}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div aria-hidden className="hidden gap-5 border-t border-borde px-4 py-2.5 text-xs text-texto-suave sm:flex">
            <span>
              <kbd className={TECLA}>↑ ↓</kbd> Moverse
            </span>
            <span>
              <kbd className={TECLA}>Enter</kbd> Abrir
            </span>
            <span>
              <kbd className={TECLA}>Esc</kbd> Cerrar
            </span>
          </div>
        </div>
      </dialog>
    </>
  );
}
