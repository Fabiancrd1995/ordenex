import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

function variable(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre}`);
  return valor;
}

/**
 * Cliente con la sesión del usuario que hace la petición.
 * Todas las consultas pasan por las políticas RLS de la base de datos.
 */
export async function crearClienteServidor() {
  const almacen = await cookies();
  return createServerClient(
    variable("NEXT_PUBLIC_SUPABASE_URL"),
    variable("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
    {
      cookies: {
        getAll: () => almacen.getAll(),
        setAll: (lista) => {
          try {
            lista.forEach(({ name, value, options }) => almacen.set(name, value, options));
          } catch {
            // Llamado desde un Server Component: el proxy se encarga de refrescar la sesión.
          }
        },
      },
    },
  );
}

/**
 * Cliente con la clave secreta. SOLO para operaciones de administración de
 * cuentas (crear usuarios, restablecer claves) después de validar permisos, y para la
 * consulta pública de un pedido, que lee columnas fijas (src/lib/pedido-publico.ts).
 */
export function crearClienteAdmin() {
  return createSupabaseClient(
    variable("NEXT_PUBLIC_SUPABASE_URL"),
    variable("SUPABASE_SECRET_KEY"),
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}
