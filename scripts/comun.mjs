// Utilidades compartidas por los scripts de arranque. Se ejecutan con:
//   node --env-file=.env.local scripts/<script>.mjs
import { createClient } from "@supabase/supabase-js";

export const DOMINIO_INTERNO = "usuarios.ordenex.app";

export function requerir(nombre) {
  const v = process.env[nombre];
  if (!v) {
    console.error(`✖ Falta la variable ${nombre} en .env.local`);
    process.exit(1);
  }
  return v;
}

export function clienteAdmin() {
  return createClient(requerir("NEXT_PUBLIC_SUPABASE_URL"), requerir("SUPABASE_SECRET_KEY"), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function idRol(sb, codigo) {
  const { data, error } = await sb.from("roles").select("id").eq("codigo", codigo).single();
  if (error) throw new Error(`No se encontró el rol ${codigo}. ¿Ejecutaste supabase/schema.sql? (${error.message})`);
  return data.id;
}

/** Crea (o actualiza) una cuenta con su perfil. Devuelve el id. */
export async function asegurarUsuario(sb, { usuario, nombre, clave, rol, grupoId = null, debeCambiar = false, documento = null, telefono = null }) {
  const email = `${usuario}@${DOMINIO_INTERNO}`;
  const rolId = await idRol(sb, rol);
  const { data: existente } = await sb.from("perfiles").select("id").eq("usuario", usuario).maybeSingle();

  let id = existente?.id;
  if (id) {
    const { error } = await sb.auth.admin.updateUserById(id, { password: clave, ban_duration: "none" });
    if (error) throw new Error(`${usuario}: ${error.message}`);
  } else {
    const { data, error } = await sb.auth.admin.createUser({
      email,
      password: clave,
      email_confirm: true,
      user_metadata: { usuario, nombre },
    });
    if (error) throw new Error(`${usuario}: ${error.message}`);
    id = data.user.id;
  }

  const { error } = await sb.from("perfiles").upsert({
    id,
    usuario,
    nombre_completo: nombre,
    rol_id: rolId,
    grupo_id: grupoId,
    activo: true,
    debe_cambiar_clave: debeCambiar,
    documento,
    telefono,
  });
  if (error) throw new Error(`${usuario}: ${error.message}`);
  return id;
}
