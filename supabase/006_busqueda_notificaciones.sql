-- =====================================================================
-- Ordenex v1.7.0 y v1.8.0 · Búsqueda mejorada y notificaciones
-- Ejecutar una vez en Supabase → SQL Editor. Se puede repetir sin riesgo.
-- Solo agrega una tabla, funciones y disparadores; no modifica los datos
-- existentes y la versión publicada de la app sigue funcionando igual.
--
-- Reversa:
--   drop trigger if exists ordenes_notificar on public.ordenes;
--   drop trigger if exists productos_notificar on public.productos;
--   drop trigger if exists prospectos_notificar on public.prospectos;
--   drop function if exists public._notificar_orden(), public._notificar_stock(), public._notificar_prospecto(),
--     public._notificar(uuid[], text, text, text, text), public._con_permiso(text), public._administradores(),
--     public._aprobadores(uuid);
--   drop table if exists public.notificaciones;
--   drop function if exists public.buscar_ordenes(text, text), public.buscar_clientes(text, text),
--     public.buscar_prospectos(text, text), public.buscar_productos(text, text),
--     public.coincidencia(text, text, text), public.sin_tildes(text);
-- =====================================================================
begin;

create schema if not exists extensions;
create extension if not exists fuzzystrmatch with schema extensions; -- levenshtein: cuántas letras cambian

-- ---------------------------------------------------------------------
-- 1. Búsqueda: sin tildes, en cualquier orden y con errores pequeños
-- ---------------------------------------------------------------------
create or replace function public.sin_tildes(t text)
returns text language sql immutable parallel safe as $$
  select translate(lower(coalesce(t, '')),
    'áàäâãéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ',
    'aaaaaeeeeiiiiooooouuuuncaaaaaeeeeiiiiooooouuuunc');
$$;

-- 2 = están todas las palabras · 1 = alguna está escrita parecido · 0 = no coincide.
-- p_numeros: teléfono y documento separados por «|», para buscarlos sin espacios ni puntos.
create or replace function public.coincidencia(p_texto text, p_numeros text, p_q text)
returns int language plpgsql immutable parallel safe set search_path = public, extensions as $$
declare v_texto text := sin_tildes(p_texto); v_q text := trim(sin_tildes(p_q)); v_num text; v_palabra text; v_otra text;
  v_max int; v_ok boolean; v_nivel int := 2;
begin
  if v_q = '' then return 0; end if;
  v_num := regexp_replace(v_q, '[\s.-]', '', 'g');
  if v_num ~ '^\d{7,20}$' and position(v_num in regexp_replace(coalesce(p_numeros, ''), '[^0-9|]', '', 'g')) > 0 then
    return 2;
  end if;
  foreach v_palabra in array regexp_split_to_array(v_q, '\s+') loop
    if position(v_palabra in v_texto) > 0 then continue; end if;
    -- Se toleran errores solo en palabras de 5 letras o más (1 letra; 2 desde 7), nunca en números ni códigos.
    if v_palabra !~ '^[a-z]{5,40}$' then return 0; end if;
    v_max := case when length(v_palabra) >= 7 then 2 else 1 end;
    v_ok := false;
    foreach v_otra in array regexp_split_to_array(v_texto, '[^a-z]+') loop
      if abs(length(v_otra) - length(v_palabra)) <= v_max and length(v_otra) <= 40
         and levenshtein_less_equal(v_palabra, v_otra, v_max) <= v_max then
        v_ok := true;
        exit;
      end if;
    end loop;
    if not v_ok then return 0; end if;
    v_nivel := 1;
  end loop;
  return v_nivel;
end $$;

-- p_modo: 'todas', 'exactas' o 'parecidas'.
-- Corren con los permisos de quien busca: las políticas RLS deciden qué filas aparecen.
create or replace function public.buscar_clientes(p_q text, p_modo text default 'todas')
returns setof public.clientes language sql stable security invoker set search_path = public as $$
  select c.* from clientes c
   cross join lateral (select coincidencia(concat_ws(' ', c.nombre, c.documento, c.telefono), concat_ws('|', c.documento, c.telefono), p_q) as n) x
   where case p_modo when 'exactas' then x.n = 2 when 'parecidas' then x.n = 1 else x.n > 0 end;
$$;

create or replace function public.buscar_prospectos(p_q text, p_modo text default 'todas')
returns setof public.prospectos language sql stable security invoker set search_path = public as $$
  select p.* from prospectos p
   cross join lateral (select coincidencia(concat_ws(' ', p.nombre, p.telefono, p.correo), p.telefono, p_q) as n) x
   where case p_modo when 'exactas' then x.n = 2 when 'parecidas' then x.n = 1 else x.n > 0 end;
$$;

create or replace function public.buscar_productos(p_q text, p_modo text default 'todas')
returns setof public.productos language sql stable security invoker set search_path = public as $$
  select p.* from productos p
   cross join lateral (select coincidencia(concat_ws(' ', p.nombre, p.sku), null, p_q) as n) x
   where case p_modo when 'exactas' then x.n = 2 when 'parecidas' then x.n = 1 else x.n > 0 end;
$$;

-- Órdenes: «ORD-000012», «orden 12» y «12» buscan el número; lo demás, el cliente o la guía.
create or replace function public.buscar_ordenes(p_q text, p_modo text default 'todas')
returns setof public.ordenes language sql stable security invoker set search_path = public as $$
  with b as (
    select trim(p_q) as q, (regexp_match(trim(p_q), '^(?:orden|ord)?[\s#-]*0*(\d{1,15})$', 'i'))[1]::bigint as numero
  )
  select o.* from ordenes o
   cross join b
   left join clientes c on c.id = o.cliente_id
   cross join lateral (select case
       when b.q = '' then 0
       when b.numero is not null then
         case when o.numero = b.numero or (b.q ~ '^\d{4,}$' and position(b.q in coalesce(o.guia, '')) > 0) then 2 else 0 end
       when position(lower(b.q) in lower(coalesce(o.guia, ''))) > 0 then 2
       else coincidencia(c.nombre, null, b.q) end as n) x
   where case p_modo when 'exactas' then x.n = 2 when 'parecidas' then x.n = 1 else x.n > 0 end;
$$;

-- ---------------------------------------------------------------------
-- 2. Notificaciones
-- ---------------------------------------------------------------------
create table if not exists public.notificaciones (
  id         bigint generated always as identity primary key,
  perfil_id  uuid not null references public.perfiles(id) on delete cascade,
  tipo       text not null check (tipo in ('descuento_pendiente','descuento_aprobado','descuento_rechazado','orden_por_alistar',
                                           'orden_despachada','orden_entregada','orden_cancelada','poco_stock','prospecto_asignado')),
  titulo     text not null,
  detalle    text not null,
  enlace     text not null,
  leida_en   timestamptz,
  creado_en  timestamptz not null default now()
);
create index if not exists notificaciones_perfil_idx on public.notificaciones (perfil_id, creado_en desc);
create index if not exists notificaciones_fecha_idx on public.notificaciones (creado_en);

-- Cada persona ve solo las suyas y solo puede cambiar si están leídas; las crean los disparadores.
alter table public.notificaciones enable row level security;
drop policy if exists notificaciones_leer on public.notificaciones;
create policy notificaciones_leer on public.notificaciones for select to authenticated using (perfil_id = auth.uid());
drop policy if exists notificaciones_marcar on public.notificaciones;
create policy notificaciones_marcar on public.notificaciones for update to authenticated
  using (perfil_id = auth.uid()) with check (perfil_id = auth.uid());

-- Quién tiene un permiso asignado por su rol o de forma individual (el administrador se agrega aparte).
create or replace function public._con_permiso(p_permiso text)
returns setof uuid language sql stable security definer set search_path = public as $$
  select p.id from perfiles p join rol_permisos rp on rp.rol_id = p.rol_id and rp.permiso = p_permiso where p.activo
  union
  select p.id from perfiles p join usuario_permisos up on up.perfil_id = p.id and up.permiso = p_permiso where p.activo;
$$;

create or replace function public._administradores()
returns setof uuid language sql stable security definer set search_path = public as $$
  select p.id from perfiles p join roles r on r.id = p.rol_id where p.activo and r.codigo = 'admin';
$$;

-- Coordinador del grupo del vendedor (o quien vea todas las órdenes) con permiso para aprobar descuentos.
create or replace function public._aprobadores(p_vendedor uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select a from _con_permiso('ordenes.aprobar_descuento') a
   where a in (select _con_permiso('ordenes.ver_todas'))
      or (a in (select _con_permiso('ordenes.ver_grupo'))
          and exists (select 1 from perfiles v join grupos g on g.id = v.grupo_id where v.id = p_vendedor and g.coordinador_id = a));
$$;

-- Crea el aviso para cada persona, menos para quien hizo la acción. De paso borra los de más de 60 días.
create or replace function public._notificar(p_para uuid[], p_tipo text, p_titulo text, p_detalle text, p_enlace text)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from notificaciones where creado_en < now() - interval '60 days';
  insert into notificaciones (perfil_id, tipo, titulo, detalle, enlace)
  select distinct p.id, p_tipo, p_titulo, left(p_detalle, 200), p_enlace
    from perfiles p
   where p.id = any (p_para) and p.activo and p.id is distinct from auth.uid();
end $$;

create or replace function public._notificar_orden()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_cod text := codigo_orden(new.numero); v_url text := '/ordenes/' || new.id; v_vendedor text; v_max numeric;
begin
  select nombre_completo into v_vendedor from perfiles where id = new.vendedor_id;

  if new.estado = 'pendiente_aprobacion' and old.estado <> 'pendiente_aprobacion' then
    select max(descuento_pct) into v_max from orden_items where orden_id = new.id;
    perform _notificar(array(select _aprobadores(new.vendedor_id) union select _administradores()), 'descuento_pendiente',
      'Descuento por aprobar', concat_ws(' · ', v_cod, coalesce(v_vendedor, 'Sin vendedor') || ' pide ' || replace(trim_scale(v_max)::text, '.', ',') || ' %'), v_url);
  end if;

  if old.estado = 'pendiente_aprobacion' and new.estado = 'confirmada' then
    perform _notificar(array[new.vendedor_id], 'descuento_aprobado', 'Descuento aprobado', v_cod || ' ya está confirmada', v_url);
  elsif old.estado = 'pendiente_aprobacion' and new.estado = 'rechazada' then
    perform _notificar(array[new.vendedor_id], 'descuento_rechazado', 'Descuento rechazado', concat_ws(' · ', v_cod, new.motivo_estado), v_url);
  end if;

  -- Entra a la cola de logística: al crearse ya confirmada o al aprobarse su descuento.
  if old.confirmada_en is null and new.confirmada_en is not null and new.estado = 'confirmada' and new.requiere_envio then
    perform _notificar(array(select _con_permiso('logistica.despachar')), 'orden_por_alistar', 'Orden por alistar',
      concat_ws(' · ', v_cod, new.ciudad_envio), v_url);
  end if;

  if new.estado = 'despachada' and old.estado <> 'despachada' then
    perform _notificar(array[new.vendedor_id], 'orden_despachada', 'Tu orden fue despachada',
      concat_ws(' · ', v_cod, new.transportadora, 'Guía ' || new.guia), v_url);
  elsif new.estado = 'entregada' and old.estado <> 'entregada' then
    perform _notificar(array[new.vendedor_id], 'orden_entregada', 'Tu orden fue entregada', v_cod, v_url);
  elsif new.estado = 'cancelada' and old.estado <> 'cancelada' then
    perform _notificar(array[new.vendedor_id], 'orden_cancelada', 'Tu orden fue cancelada', concat_ws(' · ', v_cod, new.motivo_estado), v_url);
    perform _notificar(array(select a from _aprobadores(new.vendedor_id) a where a is distinct from new.vendedor_id), 'orden_cancelada',
      'Orden cancelada', concat_ws(' · ', v_cod, v_vendedor, new.motivo_estado), v_url);
    -- Logística ya no puede abrir una orden cancelada: el aviso lleva a su tablero.
    if old.estado in ('confirmada', 'en_preparacion') and new.requiere_envio then
      perform _notificar(array(select a from _con_permiso('logistica.despachar') a
                                where a is distinct from new.vendedor_id and a not in (select _aprobadores(new.vendedor_id))),
        'orden_cancelada', 'Orden cancelada: no la alistes', concat_ws(' · ', v_cod, new.motivo_estado), '/logistica');
    end if;
  end if;
  return null;
exception when others then
  raise warning 'No se pudo notificar la orden %: %', new.id, sqlerrm; -- un aviso nunca debe impedir una venta
  return null;
end $$;

create or replace function public._notificar_stock()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Avisa al cruzar el mínimo y al agotarse, no en cada venta.
  if new.activo and new.tipo = 'bien' and new.stock < old.stock
     and ((old.stock > new.stock_minimo and new.stock <= new.stock_minimo) or new.stock = 0) then
    perform _notificar(array(select _con_permiso('inventario.ajustar') union select _administradores()), 'poco_stock',
      case when new.stock = 0 then 'Producto agotado' else 'Poco stock' end,
      new.nombre || case when new.stock = 0 then '' when new.stock = 1 then ': queda 1' else ': quedan ' || new.stock end
                 || ' (mínimo ' || new.stock_minimo || ')', '/productos/' || new.id);
  end if;
  return null;
exception when others then
  raise warning 'No se pudo notificar el stock de %: %', new.id, sqlerrm;
  return null;
end $$;

create or replace function public._notificar_prospecto()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.vendedor_id is not null and (tg_op = 'INSERT' or new.vendedor_id is distinct from old.vendedor_id) then
    perform _notificar(array[new.vendedor_id], 'prospecto_asignado', 'Te asignaron un prospecto',
      concat_ws(' · ', new.nombre, new.ciudad), '/prospectos/' || new.id);
  end if;
  return null;
exception when others then
  raise warning 'No se pudo notificar el prospecto %: %', new.id, sqlerrm;
  return null;
end $$;

drop trigger if exists ordenes_notificar on public.ordenes;
create trigger ordenes_notificar after update on public.ordenes
  for each row execute function public._notificar_orden();
drop trigger if exists productos_notificar on public.productos;
create trigger productos_notificar after update of stock on public.productos
  for each row execute function public._notificar_stock();
drop trigger if exists prospectos_notificar on public.prospectos;
create trigger prospectos_notificar after insert or update of vendedor_id on public.prospectos
  for each row execute function public._notificar_prospecto();

-- ---------------------------------------------------------------------
-- 3. Permisos explícitos
-- ---------------------------------------------------------------------
revoke all on public.notificaciones from public, anon, authenticated;
grant select on public.notificaciones to authenticated;
grant update (leida_en) on public.notificaciones to authenticated;
grant all on public.notificaciones to service_role;

revoke execute on function public._con_permiso(text), public._administradores(), public._aprobadores(uuid),
  public._notificar(uuid[], text, text, text, text), public._notificar_orden(), public._notificar_stock(), public._notificar_prospecto()
  from public, anon, authenticated;
revoke execute on function public.sin_tildes(text), public.coincidencia(text, text, text), public.buscar_clientes(text, text),
  public.buscar_prospectos(text, text), public.buscar_productos(text, text), public.buscar_ordenes(text, text) from public, anon;
grant execute on function public.sin_tildes(text), public.coincidencia(text, text, text), public.buscar_clientes(text, text),
  public.buscar_prospectos(text, text), public.buscar_productos(text, text), public.buscar_ordenes(text, text) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
