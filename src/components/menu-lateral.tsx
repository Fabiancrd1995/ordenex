"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  Tags,
  BadgePercent,
  BarChart3,
  Boxes,
  Building2,
  ClipboardList,
  Contact,
  LayoutDashboard,
  Menu,
  ScrollText,
  ShieldCheck,
  Truck,
  Undo2,
  UserRoundSearch,
  Users,
  UsersRound,
  X,
} from "lucide-react";
import type { SeccionMenu } from "@/lib/navegacion";
import { cx } from "@/components/ui";

const ICONOS: Record<string, typeof Users> = {
  inicio: LayoutDashboard,
  prospectos: UserRoundSearch,
  clientes: Contact,
  ordenes: ClipboardList,
  comisiones: BadgePercent,
  descuentos: Tags,
  logistica: Truck,
  devoluciones: Undo2,
  productos: Boxes,
  reportes: BarChart3,
  usuarios: Users,
  roles: ShieldCheck,
  grupos: UsersRound,
  empresa: Building2,
  auditoria: ScrollText,
};

export function MenuLateral({
  secciones,
  cabecera,
  buscador,
  pie,
}: {
  secciones: SeccionMenu[];
  cabecera: ReactNode;
  buscador?: ReactNode;
  pie: ReactNode;
}) {
  const ruta = usePathname();
  const [abierto, setAbierto] = useState(false);

  const contenido = (
    <div className="flex h-full flex-col">
      <div className="border-b border-borde px-4 py-4">{cabecera}</div>
      {/* En celular el buscador es la lupa fija de arriba a la derecha. */}
      {buscador && <div className="hidden px-3 pt-4 lg:block">{buscador}</div>}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {secciones.map((s) => (
          <div key={s.titulo}>
            <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-texto-tenue">{s.titulo}</p>
            <ul className="space-y-0.5">
              {s.items.map((i) => {
                const Icono = ICONOS[i.icono] ?? LayoutDashboard;
                const activo = ruta === i.href || ruta.startsWith(i.href + "/");
                if (i.pronto) {
                  return (
                    <li key={i.href}>
                      <span
                        className="flex cursor-default items-center gap-3 rounded-lg px-2.5 py-2 text-sm text-texto-tenue/70"
                        title="Disponible en la siguiente fase"
                      >
                        <Icono className="h-4 w-4" />
                        <span className="flex-1">{i.etiqueta}</span>
                        <span className="rounded border border-borde px-1.5 text-[10px] uppercase">pronto</span>
                      </span>
                    </li>
                  );
                }
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      onClick={() => setAbierto(false)}
                      className={cx(
                        "relative flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition",
                        activo
                          ? "bg-primario/15 font-medium text-texto"
                          : "text-texto-suave hover:bg-superficie-3 hover:text-texto",
                      )}
                    >
                      {activo && <span className="degradado-marca absolute inset-y-1.5 left-0 w-1 rounded-full" />}
                      <Icono className={cx("h-4 w-4", activo && "text-primario-claro")} />
                      {i.etiqueta}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-borde px-4 py-3">{pie}</div>
    </div>
  );

  return (
    <>
      <button
        onClick={() => setAbierto(true)}
        className="fixed left-3 top-3 z-30 rounded-lg border border-borde bg-superficie p-2 lg:hidden"
        aria-label="Abrir menú"
      >
        <Menu className="h-5 w-5" />
      </button>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 border-r border-borde bg-superficie lg:block">{contenido}</aside>
      {abierto && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setAbierto(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-borde bg-superficie">
            <button onClick={() => setAbierto(false)} className="absolute right-3 top-4 text-texto-suave" aria-label="Cerrar menú">
              <X className="h-5 w-5" />
            </button>
            {contenido}
          </aside>
        </div>
      )}
    </>
  );
}
