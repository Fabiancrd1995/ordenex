"use client";

import { useActionState } from "react";
import { LogIn } from "lucide-react";
import { Aviso, Boton, Campo, Entrada } from "@/components/ui";
import { iniciarSesion } from "./acciones";

export function FormularioIngreso() {
  const [estado, accion, pendiente] = useActionState(iniciarSesion, undefined);

  return (
    <form action={accion} className="space-y-4">
      <Campo etiqueta="Usuario">
        <Entrada name="usuario" autoComplete="username" autoCapitalize="none" required autoFocus placeholder="ej. jperez" />
      </Campo>
      <Campo etiqueta="Contraseña">
        <Entrada name="clave" type="password" autoComplete="current-password" required />
      </Campo>
      {estado?.error && <Aviso>{estado.error}</Aviso>}
      <Boton type="submit" className="w-full" disabled={pendiente}>
        <LogIn className="h-4 w-4" />
        {pendiente ? "Ingresando…" : "Ingresar"}
      </Boton>
    </form>
  );
}
