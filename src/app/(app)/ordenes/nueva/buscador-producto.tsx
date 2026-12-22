"use client";

import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Search } from "lucide-react";
import { Entrada, cx } from "@/components/ui";
import type { ProductoVenta } from "./editor";

const normalizar = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const etiqueta = (p: ProductoVenta) => `${p.sku} · ${p.nombre}`;
const agotado = (p: ProductoVenta) => p.tipo === "bien" && p.stock === 0;

/** Selector de producto con búsqueda por SKU o por nombre (sin tildes ni mayúsculas). */
export function BuscadorProducto({
  productos,
  valor,
  onElegir,
}: {
  productos: ProductoVenta[];
  valor: string;
  onElegir: (id: string) => void;
}) {
  const idLista = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [activo, setActivo] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);

  const elegido = productos.find((p) => p.id === valor);

  const resultados = useMemo(() => {
    const palabras = normalizar(texto).split(/\s+/).filter(Boolean);
    const filtrados = productos.filter((p) => {
      const base = normalizar(`${p.sku} ${p.nombre} ${p.categoria ?? ""}`);
      return palabras.every((w) => base.includes(w));
    });
    return Object.values(Object.groupBy(filtrados, (p) => p.categoria ?? "Sin categoría")).flatMap((g) => g ?? []);
  }, [productos, texto]);

  // La tabla tiene desplazamiento horizontal: la lista se dibuja fuera de ella para no quedar recortada.
  useLayoutEffect(() => {
    if (!abierto) return;
    const ubicar = () => {
      const r = entrada.current?.getBoundingClientRect();
      if (r) setPos({ top: r.bottom + 4, left: r.left, width: Math.max(r.width, 360) });
    };
    ubicar();
    window.addEventListener("scroll", ubicar, true);
    window.addEventListener("resize", ubicar);
    return () => {
      window.removeEventListener("scroll", ubicar, true);
      window.removeEventListener("resize", ubicar);
    };
  }, [abierto]);

  const abrir = () => {
    setTexto("");
    setActivo(0);
    setAbierto(true);
  };

  const elegir = (p: ProductoVenta) => {
    if (agotado(p)) return;
    onElegir(p.id);
    setAbierto(false);
    entrada.current?.blur();
  };

  const mover = (paso: number) => {
    if (!resultados.length) return;
    let i = activo;
    for (let n = 0; n < resultados.length; n++) {
      i = (i + paso + resultados.length) % resultados.length;
      if (!agotado(resultados[i])) break;
    }
    setActivo(i);
    document.getElementById(`${idLista}-${i}`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-texto-tenue" />
      <Entrada
        ref={entrada}
        role="combobox"
        required
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-autocomplete="list"
        aria-activedescendant={abierto && resultados[activo] ? `${idLista}-${activo}` : undefined}
        autoComplete="off"
        placeholder="Buscar por SKU o nombre…"
        title={elegido ? etiqueta(elegido) : undefined}
        value={abierto ? texto : elegido ? etiqueta(elegido) : ""}
        onFocus={abrir}
        onClick={() => !abierto && abrir()}
        onBlur={() => setAbierto(false)}
        onChange={(e) => {
          setTexto(e.target.value);
          setActivo(0);
          setAbierto(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            if (abierto) mover(1);
            else abrir();
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            mover(-1);
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (abierto && resultados[activo]) elegir(resultados[activo]);
          } else if (e.key === "Escape") {
            setAbierto(false);
            entrada.current?.blur();
          }
        }}
        className="truncate pl-9 pr-8"
      />
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-texto-tenue" />

      {abierto &&
        pos &&
        createPortal(
          <ul
            id={idLista}
            role="listbox"
            style={{ top: pos.top, left: pos.left, width: pos.width }}
            className="fixed z-50 max-h-72 overflow-y-auto rounded-lg border border-borde-fuerte bg-superficie-2 py-1 text-sm shadow-xl shadow-black/40"
            onMouseDown={(e) => e.preventDefault()}
          >
            {resultados.length === 0 && <li className="px-3 py-2 text-texto-tenue">Sin resultados para «{texto}».</li>}
            {resultados.map((p, i) => {
              const nuevaCategoria = i === 0 || resultados[i - 1].categoria !== p.categoria;
              return (
                <li key={p.id} role="presentation">
                  {nuevaCategoria && (
                    <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-texto-tenue">
                      {p.categoria ?? "Sin categoría"}
                    </p>
                  )}
                  <div
                    id={`${idLista}-${i}`}
                    role="option"
                    aria-selected={p.id === valor}
                    aria-disabled={agotado(p)}
                    onMouseEnter={() => !agotado(p) && setActivo(i)}
                    onClick={() => elegir(p)}
                    className={cx(
                      "flex cursor-pointer items-baseline gap-2 px-3 py-1.5",
                      i === activo && "bg-primario/20",
                      p.id === valor && "text-primario-claro",
                      agotado(p) && "cursor-not-allowed opacity-50",
                    )}
                  >
                    <span className="shrink-0 font-mono text-xs text-texto-suave">{p.sku}</span>
                    <span className="truncate">{p.nombre}</span>
                    {agotado(p) && <span className="ml-auto shrink-0 text-xs text-peligro">agotado</span>}
                  </div>
                </li>
              );
            })}
          </ul>,
          document.body,
        )}
    </div>
  );
}
