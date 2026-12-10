-- =====================================================================
-- ORDENEX · Esquema de base de datos · Fase 1 (seguridad y administración)
-- Ejecutar completo en Supabase → SQL Editor. Es idempotente: se puede
-- volver a ejecutar sin perder datos.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Configuración de la empresa (una sola fila)
-- ---------------------------------------------------------------------
create table if not exists public.empresa (
  id              int primary key default 1 check (id = 1),
  nombre          text not null default 'Mi Empresa',
  eslogan         text,
  logo_url        text,
  nit             text,
  telefono        text,
  direccion       text,
  actualizado_en  timestamptz not null default now()
);
insert into public.empresa (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Catálogo de permisos y roles
-- ---------------------------------------------------------------------
create table if not exists public.permisos (
  codigo       text primary key,
  modulo       text not null,
  descripcion  text not null,
  orden        int  not null default 0
);

create table if not exists public.roles (
  id           uuid primary key default gen_random_uuid(),
  codigo       text unique not null,
  nombre       text not null,
  descripcion  text,
  es_sistema   boolean not null default false,
  creado_en    timestamptz not null default now()
);

create table if not exists public.rol_permisos (
  rol_id   uuid not null references public.roles(id) on delete cascade,
  permiso  text not null references public.permisos(codigo) on delete cascade,
  primary key (rol_id, permiso)
);

-- ---------------------------------------------------------------------
-- Perfiles de usuario (1:1 con auth.users) y grupos de venta
-- ---------------------------------------------------------------------
create table if not exists public.perfiles (
  id                  uuid primary key references auth.users(id) on delete cascade,
  usuario             text unique not null check (usuario ~ '^[a-z0-9._-]{3,30}$'),
  nombre_completo     text not null,
  documento           text,
  telefono            text,
  rol_id              uuid not null references public.roles(id),
  grupo_id            uuid,
  activo              boolean not null default true,
  debe_cambiar_clave  boolean not null default true,
  ultimo_ingreso      timestamptz,
  creado_en           timestamptz not null default now(),
  actualizado_en      timestamptz not null default now()
);

create table if not exists public.grupos (
  id              uuid primary key default gen_random_uuid(),
  nombre          text unique not null,
  descripcion     text,
  coordinador_id  uuid references public.perfiles(id) on delete set null,
  meta_mensual    numeric(14,2) not null default 0,
  activo          boolean not null default true,
  creado_en       timestamptz not null default now()
);

do $$ begin
  alter table public.perfiles
    add constraint perfiles_grupo_fk foreign key (grupo_id)
    references public.grupos(id) on delete set null;
exception when duplicate_object then null; end $$;

-- Permisos individuales adicionales (además de los del rol)
create table if not exists public.usuario_permisos (
  perfil_id  uuid not null references public.perfiles(id) on delete cascade,
  permiso    text not null references public.permisos(codigo) on delete cascade,
  primary key (perfil_id, permiso)
);

-- ---------------------------------------------------------------------
-- Auditoría
-- ---------------------------------------------------------------------
create table if not exists public.auditoria (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.perfiles(id) on delete set null,
  accion      text not null,
  entidad     text not null,
  entidad_id  text,
  detalle     jsonb,
  creado_en   timestamptz not null default now()
);
create index if not exists auditoria_fecha_idx on public.auditoria (creado_en desc);

-- ---------------------------------------------------------------------
-- Funciones de seguridad (usadas por las políticas RLS y por la app)
-- ---------------------------------------------------------------------
create or replace function public.es_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from perfiles p join roles r on r.id = p.rol_id
    where p.id = auth.uid() and p.activo and r.codigo = 'admin'
  );
$$;

create or replace function public.mis_permisos()
returns setof text language sql stable security definer set search_path = public as $$
  select codigo from permisos where public.es_admin()
  union
  select rp.permiso from perfiles p join rol_permisos rp on rp.rol_id = p.rol_id
   where p.id = auth.uid() and p.activo
  union
  select up.permiso from perfiles p join usuario_permisos up on up.perfil_id = p.id
   where p.id = auth.uid() and p.activo;
$$;

create or replace function public.tiene_permiso(p_permiso text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mis_permisos() m where m = p_permiso);
$$;

-- Grupos que coordina el usuario actual
create or replace function public.mis_grupos_coordinados()
returns setof uuid language sql stable security definer set search_path = public as $$
  select id from grupos where coordinador_id = auth.uid();
$$;

-- Mantener actualizado_en
create or replace function public.tocar_actualizado()
returns trigger language plpgsql as $$
begin new.actualizado_en = now(); return new; end $$;

drop trigger if exists perfiles_actualizado on public.perfiles;
create trigger perfiles_actualizado before update on public.perfiles
  for each row execute function public.tocar_actualizado();

drop trigger if exists empresa_actualizado on public.empresa;
create trigger empresa_actualizado before update on public.empresa
  for each row execute function public.tocar_actualizado();

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.empresa          enable row level security;
alter table public.permisos         enable row level security;
alter table public.roles            enable row level security;
alter table public.rol_permisos     enable row level security;
alter table public.perfiles         enable row level security;
alter table public.grupos           enable row level security;
alter table public.usuario_permisos enable row level security;
alter table public.auditoria        enable row level security;

-- Empresa: la marca es visible incluso en la pantalla de ingreso
drop policy if exists empresa_leer on public.empresa;
create policy empresa_leer on public.empresa for select to anon, authenticated using (true);
drop policy if exists empresa_editar on public.empresa;
create policy empresa_editar on public.empresa for update to authenticated
  using (public.tiene_permiso('empresa.configurar'))
  with check (public.tiene_permiso('empresa.configurar'));

-- Catálogo de permisos: solo lectura
drop policy if exists permisos_leer on public.permisos;
create policy permisos_leer on public.permisos for select to authenticated using (true);

-- Roles
drop policy if exists roles_leer on public.roles;
create policy roles_leer on public.roles for select to authenticated using (true);
drop policy if exists roles_escribir on public.roles;
create policy roles_escribir on public.roles for all to authenticated
  using (public.tiene_permiso('roles.gestionar'))
  with check (public.tiene_permiso('roles.gestionar'));

drop policy if exists rol_permisos_leer on public.rol_permisos;
create policy rol_permisos_leer on public.rol_permisos for select to authenticated using (true);
drop policy if exists rol_permisos_escribir on public.rol_permisos;
create policy rol_permisos_escribir on public.rol_permisos for all to authenticated
  using (public.tiene_permiso('roles.gestionar'))
  with check (public.tiene_permiso('roles.gestionar'));

-- Perfiles: cada quien ve el suyo; el coordinador ve su grupo; quien
-- tenga usuarios.ver ve todos. Las altas se hacen desde el servidor.
drop policy if exists perfiles_leer on public.perfiles;
create policy perfiles_leer on public.perfiles for select to authenticated using (
  id = auth.uid()
  or public.tiene_permiso('usuarios.ver')
  or grupo_id in (select public.mis_grupos_coordinados())
);
drop policy if exists perfiles_editar on public.perfiles;
create policy perfiles_editar on public.perfiles for update to authenticated
  using (public.tiene_permiso('usuarios.gestionar'))
  with check (public.tiene_permiso('usuarios.gestionar'));

-- Grupos
drop policy if exists grupos_leer on public.grupos;
create policy grupos_leer on public.grupos for select to authenticated using (true);
drop policy if exists grupos_escribir on public.grupos;
create policy grupos_escribir on public.grupos for all to authenticated
  using (public.tiene_permiso('grupos.gestionar'))
  with check (public.tiene_permiso('grupos.gestionar'));

-- Permisos individuales
drop policy if exists usuario_permisos_leer on public.usuario_permisos;
create policy usuario_permisos_leer on public.usuario_permisos for select to authenticated
  using (perfil_id = auth.uid() or public.tiene_permiso('usuarios.ver'));
drop policy if exists usuario_permisos_escribir on public.usuario_permisos;
create policy usuario_permisos_escribir on public.usuario_permisos for all to authenticated
  using (public.tiene_permiso('usuarios.gestionar'))
  with check (public.tiene_permiso('usuarios.gestionar'));

-- Auditoría: cualquiera registra sus propias acciones; solo auditores leen
drop policy if exists auditoria_leer on public.auditoria;
create policy auditoria_leer on public.auditoria for select to authenticated
  using (public.tiene_permiso('auditoria.ver'));
drop policy if exists auditoria_insertar on public.auditoria;
create policy auditoria_insertar on public.auditoria for insert to authenticated
  with check (actor_id = auth.uid());

-- ---------------------------------------------------------------------
-- Permisos explícitos (los proyectos nuevos de Supabase no los otorgan
-- automáticamente a tablas creadas por SQL)
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant select on public.empresa to anon;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Almacenamiento: bucket público para el logo de la empresa
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('marca', 'marca', true, 2097152, array['image/png','image/jpeg','image/webp','image/svg+xml'])
on conflict (id) do nothing;

drop policy if exists marca_leer on storage.objects;
create policy marca_leer on storage.objects for select to anon, authenticated
  using (bucket_id = 'marca');
drop policy if exists marca_subir on storage.objects;
create policy marca_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'marca' and public.tiene_permiso('empresa.configurar'));
drop policy if exists marca_actualizar on storage.objects;
create policy marca_actualizar on storage.objects for update to authenticated
  using (bucket_id = 'marca' and public.tiene_permiso('empresa.configurar'));
drop policy if exists marca_borrar on storage.objects;
create policy marca_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'marca' and public.tiene_permiso('empresa.configurar'));

-- =====================================================================
-- DATOS INICIALES: permisos y roles del sistema
-- =====================================================================
insert into public.permisos (codigo, modulo, descripcion, orden) values
  ('dashboard.ver',                'Panel',        'Ver el panel principal', 10),
  ('usuarios.ver',                 'Administración','Ver la lista de usuarios', 20),
  ('usuarios.gestionar',           'Administración','Crear, editar, activar y restablecer claves de usuarios', 21),
  ('roles.gestionar',              'Administración','Crear roles y asignar permisos', 22),
  ('grupos.gestionar',             'Administración','Crear grupos y asignar coordinadores', 23),
  ('empresa.configurar',           'Administración','Editar nombre, logo y eslogan de la empresa', 24),
  ('auditoria.ver',                'Administración','Consultar el registro de auditoría', 25),
  ('productos.ver',                'Catálogo',     'Consultar productos y servicios', 30),
  ('productos.gestionar',          'Catálogo',     'Crear y editar productos, precios y categorías', 31),
  ('inventario.ver',               'Inventario',   'Consultar existencias', 40),
  ('inventario.ajustar',           'Inventario',   'Registrar entradas y ajustes de inventario', 41),
  ('prospectos.crear',             'Prospectos',   'Registrar prospectos', 50),
  ('prospectos.ver_propios',       'Prospectos',   'Ver los prospectos asignados a uno mismo', 51),
  ('prospectos.ver_grupo',         'Prospectos',   'Ver los prospectos del grupo que coordina', 52),
  ('prospectos.ver_todos',         'Prospectos',   'Ver todos los prospectos', 53),
  ('prospectos.asignar',           'Prospectos',   'Asignar o reasignar prospectos a vendedores', 54),
  ('clientes.ver',                 'Clientes',     'Ver la ficha de clientes', 60),
  ('clientes.gestionar',           'Clientes',     'Crear y editar clientes', 61),
  ('ordenes.crear',                'Órdenes',      'Crear órdenes de venta', 70),
  ('ordenes.ver_propias',          'Órdenes',      'Ver las órdenes propias', 71),
  ('ordenes.ver_grupo',            'Órdenes',      'Ver las órdenes del grupo que coordina', 72),
  ('ordenes.ver_todas',            'Órdenes',      'Ver todas las órdenes', 73),
  ('ordenes.aprobar_descuento',    'Órdenes',      'Aprobar descuentos por encima del tope', 74),
  ('ordenes.cancelar',             'Órdenes',      'Cancelar órdenes', 75),
  ('logistica.ver',                'Logística',    'Ver la cola de pedidos por despachar', 80),
  ('logistica.despachar',          'Logística',    'Alistar, despachar y marcar entregas', 81),
  ('descuentos.configurar_topes',  'Descuentos',   'Definir el tope máximo de descuento por rol', 90),
  ('descuentos.gestionar_campanas','Descuentos',   'Crear campañas de descuento para su grupo', 91),
  ('comisiones.configurar',        'Comisiones',   'Definir el porcentaje de comisión por producto', 100),
  ('comisiones.ver_propias',       'Comisiones',   'Ver las comisiones propias', 101),
  ('comisiones.ver_grupo',         'Comisiones',   'Ver las comisiones del grupo', 102),
  ('comisiones.ver_todas',         'Comisiones',   'Ver todas las comisiones', 103),
  ('reportes.propios',             'Reportes',     'Ver reportes de su propia gestión', 110),
  ('reportes.grupo',               'Reportes',     'Ver reportes y KPIs de su grupo', 111),
  ('reportes.global',              'Reportes',     'Ver reportes de toda la empresa', 112)
on conflict (codigo) do update
  set modulo = excluded.modulo, descripcion = excluded.descripcion, orden = excluded.orden;

insert into public.roles (codigo, nombre, descripcion, es_sistema) values
  ('admin',       'Administrador',         'Acceso total. Gestiona usuarios, roles, permisos y configuración.', true),
  ('coordinador', 'Coordinador de grupo',  'Supervisa un grupo de vendedores: avances, métricas, KPIs e informes.', true),
  ('vendedor',    'Vendedor',              'Atiende prospectos, completa datos del cliente y registra órdenes.', true),
  ('logistica',   'Logística / Almacén',   'Recibe órdenes confirmadas, alista, despacha y controla inventario.', true)
on conflict (codigo) do nothing;

-- Permisos por rol (el admin no necesita filas: tiene todos por definición)
insert into public.rol_permisos (rol_id, permiso)
select r.id, p.permiso from public.roles r
join (values
  ('coordinador','dashboard.ver'), ('coordinador','usuarios.ver'), ('coordinador','productos.ver'),
  ('coordinador','inventario.ver'), ('coordinador','prospectos.crear'), ('coordinador','prospectos.ver_grupo'),
  ('coordinador','prospectos.asignar'), ('coordinador','clientes.ver'), ('coordinador','clientes.gestionar'),
  ('coordinador','ordenes.ver_grupo'), ('coordinador','ordenes.aprobar_descuento'),
  ('coordinador','descuentos.gestionar_campanas'), ('coordinador','comisiones.ver_grupo'),
  ('coordinador','reportes.grupo'),
  ('vendedor','dashboard.ver'), ('vendedor','productos.ver'), ('vendedor','inventario.ver'),
  ('vendedor','prospectos.crear'), ('vendedor','prospectos.ver_propios'), ('vendedor','clientes.ver'),
  ('vendedor','clientes.gestionar'), ('vendedor','ordenes.crear'), ('vendedor','ordenes.ver_propias'),
  ('vendedor','comisiones.ver_propias'), ('vendedor','reportes.propios'),
  ('logistica','dashboard.ver'), ('logistica','productos.ver'), ('logistica','inventario.ver'),
  ('logistica','inventario.ajustar'), ('logistica','logistica.ver'), ('logistica','logistica.despachar')
) as p(rol, permiso) on p.rol = r.codigo
on conflict do nothing;
