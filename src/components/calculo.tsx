import type { ReactNode } from "react";
import { Calculator, ChevronDown } from "lucide-react";
import type { Calculo } from "@/lib/calculo";
import { pesos } from "@/lib/formato";
import { cx } from "@/components/ui";

const pct = (n: number) => `${String(Number(n)).replace(".", ",")} %`;
const unidades = (n: number) => `${n} ${n === 1 ? "unidad" : "unidades"}`;

function Paso({ texto, cuenta, valor, resta = false, total = false }: { texto: ReactNode; cuenta?: ReactNode; valor: number; resta?: boolean; total?: boolean }) {
  return (
    <div className={cx("flex items-baseline justify-between gap-4 py-1.5", total && "mt-1 border-t border-borde-fuerte pt-2 font-semibold")}>
      <dt>
        <span className={total ? undefined : "text-texto-suave"}>{texto}</span>
        {cuenta && <span className="block text-xs font-normal text-texto-tenue">{cuenta}</span>}
      </dt>
      <dd className="whitespace-nowrap tabular-nums">
        {resta && "− "}
        {pesos(valor)}
      </dd>
    </div>
  );
}

const Nota = ({ children }: { children: ReactNode }) => <p className="mt-1.5 rounded-md bg-superficie-3 px-2.5 py-1.5 text-xs text-texto-suave">{children}</p>;

function Producto({ nombre, c }: { nombre: string; c: Calculo }) {
  const unitario = c.pagado / c.vendidas;
  if (c.devuelve === 0) {
    return (
      <section>
        <h4 className="text-sm font-medium">{nombre}</h4>
        <Nota>No se aceptó ninguna unidad: no se le reconoce valor.</Nota>
      </section>
    );
  }
  const directo = c.pagado - c.antes_valor - c.valor_conserva;
  const ajustado = Math.abs(directo - c.valor) >= 1;
  const sinPerder = unitario * c.devuelve;
  return (
    <section>
      <h4 className="text-sm font-medium">{nombre}</h4>
      <dl className="mt-1 text-sm">
        <Paso
          texto={`Pagó por ${unidades(c.vendidas)}`}
          cuenta={`${c.vendidas} × ${pesos(c.precio)}${c.descuento > 0 ? ` − ${pct(c.descuento)} = ${pesos(unitario)} cada una` : ""}`}
          valor={c.pagado}
        />
        {c.antes_unidades > 0 && <Paso texto={`Ya se le reconoció antes`} cuenta={`Por ${unidades(c.antes_unidades)} de otra devolución`} valor={c.antes_valor} resta />}
        {c.conserva > 0 && (
          <Paso
            texto={`Conserva ${unidades(c.conserva)}${c.pierde ? " a precio normal" : ""}`}
            cuenta={`${c.conserva} × ${pesos(c.pierde ? c.precio : c.valor_conserva / c.conserva)}${!c.pierde && c.descuento > 0 ? ", con su descuento" : ""}`}
            valor={c.valor_conserva}
            resta
          />
        )}
        <Paso texto={`Se le reconoce por ${unidades(c.devuelve)}`} valor={c.valor} total />
      </dl>
      {c.pierde && (
        <Nota>
          El descuento del {pct(c.descuento)} era por llevar {c.desde} o más y se queda con {c.conserva}, así que lo que conserva se cobra a precio normal.
          {!ajustado && c.antes_unidades === 0 && sinPerder - c.valor >= 1 && (
            <>
              {" "}
              Con el descuento serían {pesos(sinPerder)}; los {pesos(sinPerder - c.valor)} de diferencia son el descuento que ya no le corresponde.
            </>
          )}
        </Nota>
      )}
      {!c.pierde && c.desde > 1 && c.conserva > 0 && (
        <Nota>
          {c.protegidas > 0
            ? `No pierde el descuento: ${unidades(c.protegidas)} ${c.protegidas === 1 ? "llegó mal o se le repone" : "llegaron mal o se le reponen"}, y eso no depende del cliente.`
            : `No pierde el descuento: era desde ${c.desde} unidades y se queda con ${c.conserva}.`}
        </Nota>
      )}
      {ajustado && (
        <Nota>
          {c.valor > 0
            ? `La resta daría ${pesos(directo)}, pero ${c.protegidas === 1 ? "la unidad que llegó mal vale" : `las ${c.protegidas} unidades que llegaron mal valen`} siempre lo que pagó: ${pesos(c.valor)}.`
            : `La resta daría ${pesos(directo)}. Lo que se le reconoce nunca baja de $ 0: no recibe dinero, pero tampoco se le cobra de más.`}
        </Nota>
      )}
    </section>
  );
}

export type LineaNueva = { descripcion: string; cantidad: number; precio: number; total: number; repone: boolean };

/** Tarjeta desplegable con la cuenta paso a paso, para poder explicársela al cliente. */
export function DetalleCalculo({
  productos,
  cambio,
  abierto = false,
  className,
}: {
  productos: { nombre: string; calculo: Calculo }[];
  cambio?: { nuevos: LineaNueva[]; valorNuevo: number; reconocido: number };
  abierto?: boolean;
  className?: string;
}) {
  if (productos.length === 0) return null;
  const reconocido = cambio?.reconocido ?? productos.reduce((s, p) => s + p.calculo.valor, 0);
  const saldo = cambio ? cambio.valorNuevo - reconocido : 0;
  return (
    <details open={abierto} className={cx("group rounded-lg border border-borde bg-superficie-2", className)}>
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-4 py-3 text-sm font-medium hover:bg-superficie-3 [&::-webkit-details-marker]:hidden">
        <Calculator className="h-4 w-4 text-primario-claro" />
        <span className="flex-1">¿Cómo se calculó?</span>
        <ChevronDown className="h-4 w-4 text-texto-tenue transition group-open:rotate-180" />
      </summary>
      <div className="space-y-5 border-t border-borde px-4 py-4">
        {productos.map((p, i) => (
          <Producto key={i} nombre={p.nombre} c={p.calculo} />
        ))}
        {!cambio && productos.length > 1 && (
          <dl className="text-sm">
            <Paso texto="Total que se le reconoce" valor={reconocido} total />
          </dl>
        )}
        {cambio && (
          <section>
            <h4 className="text-sm font-medium">Saldo del cambio</h4>
            <dl className="mt-1 text-sm">
              {cambio.nuevos.length > 0 ? (
                cambio.nuevos.map((n, i) => (
                  <Paso key={i} texto={`Se lleva ${n.descripcion}`} cuenta={`${n.cantidad} × ${pesos(n.precio)}${n.repone ? ", al precio que ya pagó" : ", sin descuento"}`} valor={n.total} />
                ))
              ) : (
                <Paso texto="Lo que se lleva" valor={cambio.valorNuevo} />
              )}
              <Paso texto="Se le reconoce por lo que devuelve" valor={reconocido} resta />
              <Paso texto={saldo > 0 ? "Saldo a favor de la empresa" : saldo < 0 ? "Saldo a favor del cliente" : "Sin saldo por pagar"} valor={Math.abs(saldo)} total />
            </dl>
            {cambio.nuevos.some((n) => n.repone) && <Nota>Se repone el mismo producto por una falla que no es del cliente: conserva el precio que pagó.</Nota>}
          </section>
        )}
      </div>
    </details>
  );
}
