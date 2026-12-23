import type { ComponentProps, ReactNode } from "react";

export function cx(...clases: (string | false | null | undefined)[]) {
  return clases.filter(Boolean).join(" ");
}

type Variante = "primario" | "secundario" | "fantasma" | "peligro";

const estilosBoton: Record<Variante, string> = {
  primario:
    "degradado-marca text-sobre-marca shadow-lg shadow-primario/20 hover:brightness-110 disabled:opacity-60",
  secundario:
    "bg-superficie-3 text-texto border border-borde-fuerte hover:bg-borde disabled:opacity-60",
  fantasma: "text-texto-suave hover:bg-superficie-3 hover:text-texto",
  peligro: "tinte-peligro text-peligro border border-peligro/30 hover:brightness-110",
};

export function Boton({
  variante = "primario",
  className,
  ...props
}: ComponentProps<"button"> & { variante?: Variante }) {
  return (
    <button
      {...props}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primario-claro",
        "disabled:cursor-not-allowed",
        estilosBoton[variante],
        className,
      )}
    />
  );
}

const estiloCampo =
  "w-full rounded-lg border border-borde bg-superficie-2 px-3 py-2 text-sm text-texto placeholder:text-texto-tenue " +
  "focus:border-primario-claro focus:outline-none focus:ring-2 focus:ring-primario/30 disabled:opacity-60";

export function Entrada({ className, ...props }: ComponentProps<"input">) {
  return <input {...props} className={cx(estiloCampo, className)} />;
}

export function Selector({ className, ...props }: ComponentProps<"select">) {
  return <select {...props} className={cx(estiloCampo, "pr-8", className)} />;
}

export function AreaTexto({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea {...props} className={cx(estiloCampo, "min-h-20", className)} />;
}

export function Campo({
  etiqueta,
  ayuda,
  children,
  className,
}: {
  etiqueta: string;
  ayuda?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cx("block space-y-1.5", className)}>
      <span className="text-xs font-medium uppercase tracking-wide text-texto-suave">{etiqueta}</span>
      {children}
      {ayuda && <span className="block text-xs text-texto-tenue">{ayuda}</span>}
    </label>
  );
}

export function Tarjeta({
  titulo,
  descripcion,
  acciones,
  children,
  className,
}: {
  titulo?: ReactNode;
  descripcion?: ReactNode;
  acciones?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx("min-w-0 rounded-xl border border-borde bg-superficie", className)}>
      {(titulo || acciones) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-borde px-5 py-4">
          <div>
            {titulo && <h2 className="text-base font-semibold text-texto">{titulo}</h2>}
            {descripcion && <p className="mt-0.5 text-sm text-texto-suave">{descripcion}</p>}
          </div>
          {acciones}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

type Tono = "neutro" | "primario" | "exito" | "alerta" | "peligro" | "violeta" | "info";
const tonos: Record<Tono, string> = {
  neutro: "bg-superficie-3 text-texto-suave border-borde-fuerte",
  primario: "tinte-primario text-primario-claro border-primario/30",
  violeta: "tinte-violeta text-violeta-claro border-violeta/30",
  exito: "tinte-exito text-exito border-exito/30",
  alerta: "tinte-alerta text-alerta border-alerta/30",
  peligro: "tinte-peligro text-peligro border-peligro/30",
  info: "tinte-info text-info border-info/30",
};

export function Etiqueta({ tono = "neutro", children }: { tono?: Tono; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium", tonos[tono])}>
      {children}
    </span>
  );
}

export function TonoRol(codigo: string): Tono {
  return (
    ({ admin: "violeta", coordinador: "primario", vendedor: "info", logistica: "alerta" } as Record<string, Tono>)[
      codigo
    ] ?? "neutro"
  );
}

export function Encabezado({
  titulo,
  descripcion,
  acciones,
}: {
  titulo: string;
  descripcion?: string;
  acciones?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-texto">{titulo}</h1>
        {descripcion && <p className="mt-1 text-sm text-texto-suave">{descripcion}</p>}
      </div>
      {acciones && <div className="flex gap-2">{acciones}</div>}
    </div>
  );
}

export function Tabla({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-borde bg-(--base-clara)">
      <table className="w-full text-left text-sm">{children}</table>
    </div>
  );
}
export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <th
      className={cx(
        "border-b border-borde bg-superficie-2 px-4 py-3 text-xs font-medium uppercase tracking-wide text-texto-tenue",
        className,
      )}
    >
      {children}
    </th>
  );
}
export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={cx("border-b border-borde/60 px-4 py-3 align-middle", className)}>{children}</td>;
}

export function Aviso({ tono = "peligro", children }: { tono?: "peligro" | "exito" | "info"; children: ReactNode }) {
  const t = { peligro: tonos.peligro, exito: tonos.exito, info: tonos.info }[tono];
  return <div className={cx("rounded-lg border px-3 py-2 text-sm", t)}>{children}</div>;
}

export function Vacio({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-sm text-texto-tenue">{children}</p>;
}
