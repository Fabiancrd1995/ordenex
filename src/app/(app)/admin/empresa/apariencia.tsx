"use client";

import { useActionState, useEffect, useState } from "react";
import { Check, RotateCcw, Save } from "lucide-react";
import { Aviso, Boton, cx } from "@/components/ui";
import { COLORES_SUGERIDOS, TEMAS, TEMA_INICIAL, variablesTema, type CodigoTema } from "@/lib/tema";
import { guardarApariencia } from "./acciones";

function aplicar(tema: string, color: string | null) {
  for (const [nombre, valor] of Object.entries(variablesTema(tema, color))) {
    document.documentElement.style.setProperty(nombre, valor);
  }
}

export function FormularioApariencia({ temaGuardado, colorGuardado }: { temaGuardado: CodigoTema; colorGuardado: string | null }) {
  const [estado, accion, pendiente] = useActionState(guardarApariencia, undefined);
  const [tema, setTema] = useState<CodigoTema>(temaGuardado);
  const [color, setColor] = useState<string | null>(colorGuardado);
  const marca = color ?? TEMAS[tema].marca;
  const sinGuardar = tema !== temaGuardado || color !== colorGuardado;

  // Vista previa sobre toda la pantalla, solo en este navegador. Al salir sin guardar se deshace.
  useEffect(() => {
    aplicar(tema, color);
    return () => aplicar(temaGuardado, colorGuardado);
  }, [tema, color, temaGuardado, colorGuardado]);

  return (
    <form action={accion} className="space-y-6">
      <input type="hidden" name="tema" value={tema} />
      <input type="hidden" name="color_marca" value={color ?? ""} />

      <div role="group" aria-label="Tema de fondo">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-texto-suave">Tema de fondo</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {(Object.keys(TEMAS) as CodigoTema[]).map((codigo) => {
            const t = TEMAS[codigo];
            const v = variablesTema(codigo, color);
            return (
              <button
                key={codigo}
                type="button"
                aria-pressed={codigo === tema}
                onClick={() => setTema(codigo)}
                className={cx(
                  "rounded-xl border-2 p-2 text-left transition",
                  codigo === tema ? "border-primario-claro" : "border-borde hover:border-borde-fuerte",
                )}
              >
                <span className="block rounded-lg border border-borde p-2.5" style={{ background: t.fondo }} aria-hidden>
                  <span className="block space-y-1.5 rounded-md border p-2" style={{ background: t.superficies[0], borderColor: t.bordes[0] }}>
                    <span className="block h-1.5 w-3/4 rounded-full" style={{ background: t.textos[0] }} />
                    <span className="block h-1.5 w-1/2 rounded-full" style={{ background: t.textos[2] }} />
                    <span className="block h-3 w-full rounded" style={{ background: v["--color-primario"] }} />
                  </span>
                </span>
                <span className="mt-2 flex items-center justify-between gap-1 px-0.5 text-sm font-medium">
                  {t.nombre}
                  {codigo === tema && <Check className="h-4 w-4 shrink-0 text-primario-claro" />}
                </span>
                <span className="block px-0.5 text-xs text-texto-tenue">{t.descripcion}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div role="group" aria-label="Color de marca">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-texto-suave">Color de marca</p>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            aria-pressed={color === null}
            onClick={() => setColor(null)}
            className={cx(
              "h-9 rounded-lg border-2 px-3 text-sm",
              color === null ? "border-primario-claro font-medium" : "border-borde text-texto-suave hover:border-borde-fuerte",
            )}
          >
            El del tema
          </button>
          {COLORES_SUGERIDOS.map((c) => (
            <button
              key={c.valor}
              type="button"
              title={c.nombre}
              aria-label={c.nombre}
              aria-pressed={color === c.valor}
              onClick={() => setColor(c.valor)}
              className={cx(
                "h-9 w-9 rounded-full border border-borde-fuerte ring-offset-2 ring-offset-superficie",
                color === c.valor && "ring-2 ring-texto",
              )}
              style={{ background: c.valor }}
            />
          ))}
          <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-borde bg-superficie-2 px-2.5 text-sm text-texto-suave">
            <input
              type="color"
              value={marca}
              onChange={(e) => setColor(e.target.value.toLowerCase())}
              className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
            />
            Otro color <span className="font-mono text-xs">{marca}</span>
          </label>
        </div>
        <p className="mt-2 text-xs text-texto-tenue">
          Se usa en botones, enlaces, menú activo y gráficas. El tono de las letras se ajusta solo para que siempre se lean.
        </p>
      </div>

      {estado?.error && <Aviso>{estado.error}</Aviso>}
      {estado?.ok && !sinGuardar && <Aviso tono="exito">{estado.ok}</Aviso>}
      {sinGuardar && <Aviso tono="info">Vista previa: por ahora solo tú ves este cambio. Guárdalo para aplicarlo a todo el equipo.</Aviso>}

      <div className="flex flex-wrap gap-2">
        <Boton type="submit" disabled={pendiente || !sinGuardar}>
          <Save className="h-4 w-4" /> {pendiente ? "Guardando…" : "Guardar apariencia"}
        </Boton>
        <Boton
          type="button"
          variante="secundario"
          disabled={pendiente || (tema === TEMA_INICIAL && color === null)}
          onClick={() => {
            setTema(TEMA_INICIAL);
            setColor(null);
          }}
        >
          <RotateCcw className="h-4 w-4" /> Restablecer originales
        </Boton>
      </div>
    </form>
  );
}
