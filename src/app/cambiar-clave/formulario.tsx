"use client";

import { useActionState } from "react";
import { KeyRound } from "lucide-react";
import { Aviso, Boton, Campo, Entrada } from "@/components/ui";
import { cambiarClave } from "./acciones";

export function FormularioClave({ origen }: { origen: "primer-ingreso" | "perfil" }) {
  const [estado, accion, pendiente] = useActionState(cambiarClave, undefined);

  return (
    <form action={accion} className="space-y-4">
      <input type="hidden" name="origen" value={origen} />
      <Campo etiqueta={origen === "primer-ingreso" ? "Contraseña temporal" : "Contraseña actual"}>
        <Entrada name="actual" type="password" autoComplete="current-password" required />
      </Campo>
      <Campo etiqueta="Nueva contraseña" ayuda="Mínimo 8 caracteres, con letras y números.">
        <Entrada name="nueva" type="password" autoComplete="new-password" required minLength={8} />
      </Campo>
      <Campo etiqueta="Confirmar nueva contraseña">
        <Entrada name="confirmacion" type="password" autoComplete="new-password" required minLength={8} />
      </Campo>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      {estado?.ok && <Aviso tono="exito">{estado.ok}</Aviso>}
      <Boton type="submit" disabled={pendiente} className={origen === "primer-ingreso" ? "w-full" : ""}>
        <KeyRound className="h-4 w-4" />
        {pendiente ? "Guardando…" : "Cambiar contraseña"}
      </Boton>
    </form>
  );
}
