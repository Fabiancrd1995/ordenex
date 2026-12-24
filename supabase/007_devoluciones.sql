-- =====================================================================
-- Ordenex v1.10.0 · Pedidos no recibidos, devoluciones y KO
-- Requiere 002 a 006. Ejecutar una vez en Supabase → SQL Editor. Se puede repetir sin riesgo.
-- No modifica las órdenes, comisiones ni existencias que ya hay.
--
--   Rechazo     el cliente no acepta o no recibe el pedido durante la entrega (orden → no_recibida → devuelta).
--   Devolución  el cliente ya recibió y devuelve todo o una parte (orden de devolución DEV-000001).
--   Los dos pasan por el reacondicionamiento de logística, y solo lo que está bien vuelve al inventario.
--   KO          unidades dañadas de fábrica o en el transporte: no cuentan en el stock hasta que se repongan.
--
-- La versión publicada de la app sigue funcionando igual después de ejecutarlo.
-- Reversa: solo si aún no hay devoluciones; pedirla antes de borrar nada, porque cambia órdenes y comisiones.
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 1. Datos
-- ---------------------------------------------------------------------
alter table public.empresa add column if not exists dias_devolucion int not null default 30;
alter table public.empresa drop constraint if exists empresa_dias_devolucion_valido;
alter table public.empresa add constraint empresa_dias_devolucion_valido check (dias_devolucion between 1 and 365);

alter table public.ordenes drop constraint if exists ordenes_estado_check;
alter table public.ordenes add constraint ordenes_estado_check check (estado in
  ('pendiente_aprobacion','rechazada','confirmada','en_preparacion','despachada','entregada','cancelada','no_recibida','devuelta'));

create table if not exists public.devoluciones (
  id                     uuid primary key default gen_random_uuid(),
  numero                 bigint unique,          -- solo las devoluciones; un rechazo se identifica por su orden
  tipo                   text not null check (tipo in ('rechazo','devolucion')),
  orden_id               uuid not null references public.ordenes(id) on delete cascade,
  estado                 text not null check (estado in ('solicitada','negada','anulada','aprobada','en_revision','aceptada','no_aceptada')),
  motivo                 text not null,
  detalle                text,
  motivo_estado          text,                   -- por qué se negó o se anuló
  nota_revision          text,                   -- qué encontró logística
  valor                  numeric(14,2) not null default 0,  -- lo que pagó el cliente por lo que quiere devolver
  valor_aceptado         numeric(14,2) not null default 0,  -- lo que se le devuelve después de la revisión
  comision_descontada    numeric(14,2) not null default 0,
  regreso                text check (regreso in ('pendiente','enviado')),  -- lo no aceptado vuelve al cliente
  regreso_transportadora text,
  regreso_guia           text,
  solicitada_por         uuid references public.perfiles(id) on delete set null,
  resuelta_por           uuid references public.perfiles(id) on delete set null,
  revisada_por           uuid references public.perfiles(id) on delete set null,
  creado_en              timestamptz not null default now(),
  resuelta_en            timestamptz,
  recibida_en            timestamptz,
  cerrada_en             timestamptz,
  regreso_en             timestamptz,
  check ((tipo = 'devolucion') = (numero is not null))
);
create index if not exists devoluciones_orden_idx on public.devoluciones (orden_id);
create index if not exists devoluciones_estado_idx on public.devoluciones (estado, creado_en desc);
create index if not exists devoluciones_cerrada_idx on public.devoluciones (cerrada_en);
create unique index if not exists devoluciones_rechazo_uq on public.devoluciones (orden_id) where tipo = 'rechazo';

create table if not exists public.devolucion_items (
  id             bigint generated always as identity primary key,
  devolucion_id  uuid not null references public.devoluciones(id) on delete cascade,
  orden_item_id  bigint not null references public.orden_items(id) on delete cascade,
  producto_id    uuid not null references public.productos(id),
  descripcion    text not null,
  cantidad       int not null check (cantidad > 0),
  valor          numeric(14,2) not null,
  comision_pct   numeric(5,2) not null default 0,
  buenas         int not null default 0 check (buenas >= 0),
  ko_fabrica     int not null default 0 check (ko_fabrica >= 0),
  ko_transporte  int not null default 0 check (ko_transporte >= 0),
  no_aceptadas   int not null default 0 check (no_aceptadas >= 0),
  unique (devolucion_id, orden_item_id),
  check (buenas + ko_fabrica + ko_transporte + no_aceptadas in (0, cantidad))
);
create index if not exists devolucion_items_linea_idx on public.devolucion_items (orden_item_id);

create table if not exists public.productos_ko (
  id             bigint generated always as identity primary key,
  devolucion_id  uuid not null references public.devoluciones(id) on delete cascade,
  orden_id       uuid not null references public.ordenes(id) on delete cascade,
  producto_id    uuid not null references public.productos(id),
  descripcion    text not null,
  tipo           text not null check (tipo in ('fabrica','transporte')),
  responsable    text not null check (responsable in ('fabricante','mensajeria','empresa')),
  cantidad       int not null check (cantidad > 0),
  estado         text not null default 'pendiente' check (estado in ('pendiente','repuesto','perdida')),
  nota           text,
  creado_en      timestamptz not null default now(),
  cerrado_en     timestamptz,
  cerrado_por    uuid references public.perfiles(id) on delete set null
);
create index if not exists productos_ko_estado_idx on public.productos_ko (estado, creado_en desc);

-- Una comisión por orden, más un descuento (valor negativo) por cada devolución aceptada.
alter table public.comisiones add column if not exists devolucion_id uuid references public.devoluciones(id) on delete cascade;
alter table public.comisiones drop constraint if exists comisiones_orden_id_key;
create unique index if not exists comisiones_orden_uq on public.comisiones (orden_id) where devolucion_id is null;
create unique index if not exists comisiones_devolucion_uq on public.comisiones (devolucion_id) where devolucion_id is not null;

create or replace function public.codigo_devolucion(n bigint)
returns text language sql immutable as $$ select 'DEV-' || lpad(n::text, 6, '0') $$;

-- ---------------------------------------------------------------------
-- 2. Permisos y visibilidad
-- ---------------------------------------------------------------------
insert into public.permisos (codigo, modulo, descripcion, orden) values
  ('devoluciones.solicitar', 'Devoluciones', 'Solicitar la devolución de una orden entregada', 85),
  ('devoluciones.aprobar',   'Devoluciones', 'Aprobar o negar solicitudes de devolución', 86),
  ('devoluciones.revisar',   'Devoluciones', 'Recibir y revisar lo devuelto, y cerrar los KO', 87)
on conflict (codigo) do update set modulo = excluded.modulo, descripcion = excluded.descripcion, orden = excluded.orden;

insert into public.rol_permisos (rol_id, permiso)
select r.id, p.permiso from public.roles r
join (values ('vendedor','devoluciones.solicitar'), ('coordinador','devoluciones.solicitar'),
             ('coordinador','devoluciones.aprobar'), ('logistica','devoluciones.revisar')) as p(rol, permiso) on p.rol = r.codigo
on conflict do nothing;

-- Logística también ve las órdenes no recibidas y devueltas.
create or replace function public.orden_visible(p_orden uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from ordenes o where o.id = p_orden and (
      public.en_alcance(o.vendedor_id, 'ordenes.ver_propias', 'ordenes.ver_grupo', 'ordenes.ver_todas')
      or (public.tiene_permiso('logistica.ver')
          and o.estado in ('confirmada','en_preparacion','despachada','entregada','no_recibida','devuelta'))
    ));
$$;

create or replace function public.cliente_visible(p_cliente uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from clientes c where c.id = p_cliente and public.tiene_permiso('clientes.ver') and (
      public.en_alcance(c.vendedor_id, 'ordenes.ver_propias', 'ordenes.ver_grupo', 'ordenes.ver_todas')
      or public.tiene_permiso('prospectos.ver_todos')
      or exists (select 1 from ordenes o where o.cliente_id = c.id and o.vendedor_id = auth.uid())
    ))
    or exists (select 1 from ordenes o where o.cliente_id = p_cliente and public.tiene_permiso('logistica.ver')
               and o.estado in ('confirmada','en_preparacion','despachada','entregada','no_recibida','devuelta'));
$$;

drop policy if exists ordenes_leer on public.ordenes;
create policy ordenes_leer on public.ordenes for select to authenticated using (
  public.en_alcance(vendedor_id, 'ordenes.ver_propias', 'ordenes.ver_grupo', 'ordenes.ver_todas')
  or (public.tiene_permiso('logistica.ver')
      and estado in ('confirmada','en_preparacion','despachada','entregada','no_recibida','devuelta')));

-- Lectura: quien puede ver la orden. Escritura: solo mediante las funciones de abajo.
alter table public.devoluciones     enable row level security;
alter table public.devolucion_items enable row level security;
alter table public.productos_ko     enable row level security;
drop policy if exists devoluciones_leer on public.devoluciones;
create policy devoluciones_leer on public.devoluciones for select to authenticated using (public.orden_visible(orden_id));
drop policy if exists devolucion_items_leer on public.devolucion_items;
create policy devolucion_items_leer on public.devolucion_items for select to authenticated using (
  exists (select 1 from public.devoluciones d where d.id = devolucion_id));
drop policy if exists productos_ko_leer on public.productos_ko;
create policy productos_ko_leer on public.productos_ko for select to authenticated using (public.orden_visible(orden_id));

-- ---------------------------------------------------------------------
-- 3. Funciones de negocio
-- ---------------------------------------------------------------------
create or replace function public._subir_stock(p_producto uuid, p_cantidad int, p_tipo text, p_motivo text, p_orden uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_stock int;
begin
  perform set_config('ordenex.stock', 'ok', true);
  update productos set stock = stock + p_cantidad where id = p_producto returning stock into v_stock;
  perform set_config('ordenex.stock', '', true);
  insert into movimientos_inventario (producto_id, tipo, cantidad, stock_final, motivo, orden_id, usuario_id)
  values (p_producto, p_tipo, p_cantidad, v_stock, p_motivo, p_orden, auth.uid());
end $$;

create or replace function public._auditar(p_accion text, p_entidad text, p_id uuid, p_detalle jsonb)
returns void language sql security definer set search_path = public as $$
  insert into auditoria (actor_id, accion, entidad, entidad_id, detalle) values (auth.uid(), p_accion, p_entidad, p_id, p_detalle);
$$;

-- Rechazo: el cliente no aceptó o no recibió el pedido. Vuelve completo.
create or replace function public.registrar_no_recibida(p_orden uuid, p_motivo text, p_detalle text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_o ordenes%rowtype; v_dev uuid;
begin
  if not public.tiene_permiso('logistica.despachar') then raise exception 'No tienes permiso para mover esta orden'; end if;
  select * into v_o from ordenes where id = p_orden for update;
  if not found or not public.orden_visible(p_orden) then raise exception 'La orden no existe o no está en tu alcance'; end if;
  if v_o.estado <> 'despachada' then raise exception 'Solo una orden despachada se puede marcar como no recibida'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Indica por qué no la recibió'; end if;

  insert into devoluciones (tipo, orden_id, estado, motivo, detalle, valor, solicitada_por)
  values ('rechazo', p_orden, 'aprobada', left(trim(p_motivo), 80), nullif(left(trim(p_detalle), 300), ''), v_o.total, auth.uid())
  returning id into v_dev;
  insert into devolucion_items (devolucion_id, orden_item_id, producto_id, descripcion, cantidad, valor, comision_pct)
  select v_dev, i.id, i.producto_id, i.descripcion, i.cantidad, i.total, i.comision_pct
    from orden_items i where i.orden_id = p_orden and i.tipo = 'bien';
  update ordenes set estado = 'no_recibida', motivo_estado = left(trim(p_motivo), 80) where id = p_orden;
  perform _auditar('no_recibida', 'orden', p_orden, jsonb_build_object('numero', codigo_orden(v_o.numero), 'motivo', p_motivo));
  return v_dev;
end $$;

-- Devolución: p_items = [{"item": id de la línea, "cantidad": n}]
create or replace function public.solicitar_devolucion(p_orden uuid, p_items jsonb, p_motivo text, p_detalle text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_o ordenes%rowtype; v_i orden_items%rowtype; r record; v_dev uuid; v_num bigint; v_dias int; v_usadas int; v_valor numeric; v_total numeric := 0;
begin
  if not public.tiene_permiso('devoluciones.solicitar') then raise exception 'No tienes permiso para solicitar devoluciones'; end if;
  select * into v_o from ordenes where id = p_orden for update;
  if not found or not public.orden_visible(p_orden) then raise exception 'La orden no existe o no está en tu alcance'; end if;
  if v_o.estado <> 'entregada' then raise exception 'Solo se puede devolver una orden entregada'; end if;
  select dias_devolucion into v_dias from empresa where id = 1;
  if (now() at time zone 'America/Bogota')::date - (v_o.entregada_en at time zone 'America/Bogota')::date > coalesce(v_dias, 30) then
    raise exception 'El plazo para devolver esta orden (% días) ya venció', coalesce(v_dias, 30);
  end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Indica el motivo de la devolución'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Elige al menos un producto para devolver';
  end if;

  -- Consecutivo sin huecos: se piden de a uno.
  perform pg_advisory_xact_lock(hashtext('ordenex.devoluciones'));
  select coalesce(max(numero), 0) + 1 into v_num from devoluciones;
  insert into devoluciones (numero, tipo, orden_id, estado, motivo, detalle, solicitada_por)
  values (v_num, 'devolucion', p_orden, 'solicitada', left(trim(p_motivo), 80), nullif(left(trim(p_detalle), 300), ''), auth.uid())
  returning id into v_dev;

  for r in select (x->>'item')::bigint as item, (x->>'cantidad')::int as cantidad from jsonb_array_elements(p_items) x loop
    select * into v_i from orden_items where id = r.item and orden_id = p_orden;
    if not found then raise exception 'Un producto no pertenece a esta orden'; end if;
    if v_i.tipo <> 'bien' then raise exception 'Los servicios no se pueden devolver: «%»', v_i.descripcion; end if;
    if r.cantidad is null or r.cantidad < 1 then raise exception 'La cantidad de «%» no es válida', v_i.descripcion; end if;
    select coalesce(sum(di.cantidad), 0) into v_usadas
      from devolucion_items di join devoluciones d on d.id = di.devolucion_id
     where di.orden_item_id = v_i.id and d.id <> v_dev and d.estado not in ('negada','anulada');
    if r.cantidad > v_i.cantidad - v_usadas then
      raise exception 'De «%» solo se pueden devolver % unidad(es)', v_i.descripcion, v_i.cantidad - v_usadas;
    end if;
    v_valor := round(v_i.total * r.cantidad / v_i.cantidad, 2);  -- lo que pagó, con su descuento
    insert into devolucion_items (devolucion_id, orden_item_id, producto_id, descripcion, cantidad, valor, comision_pct)
    values (v_dev, v_i.id, v_i.producto_id, v_i.descripcion, r.cantidad, v_valor, v_i.comision_pct);
    v_total := v_total + v_valor;
  end loop;
  update devoluciones set valor = v_total where id = v_dev;
  perform _auditar('solicitar_devolucion', 'devolucion', v_dev,
    jsonb_build_object('numero', codigo_devolucion(v_num), 'orden', codigo_orden(v_o.numero), 'valor', v_total, 'motivo', p_motivo));
  return v_dev;
end $$;

create or replace function public.resolver_devolucion(p_devolucion uuid, p_aprobar boolean, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_d devoluciones%rowtype;
begin
  if not public.tiene_permiso('devoluciones.aprobar') then raise exception 'No tienes permiso para aprobar devoluciones'; end if;
  select * into v_d from devoluciones where id = p_devolucion for update;
  if not found or not public.orden_visible(v_d.orden_id) then raise exception 'La devolución no existe o no está en tu alcance'; end if;
  if v_d.estado <> 'solicitada' then raise exception 'Esta devolución ya fue resuelta'; end if;
  if v_d.solicitada_por = auth.uid() and not public.es_admin() then raise exception 'No puedes aprobar una devolución que solicitaste tú'; end if;
  if not p_aprobar and coalesce(trim(p_motivo), '') = '' then raise exception 'Indica por qué se niega la devolución'; end if;
  update devoluciones set estado = case when p_aprobar then 'aprobada' else 'negada' end, motivo_estado = nullif(left(trim(p_motivo), 300), ''),
         resuelta_por = auth.uid(), resuelta_en = now()
   where id = p_devolucion;
  perform _auditar(case when p_aprobar then 'aprobar_devolucion' else 'negar_devolucion' end, 'devolucion', p_devolucion,
    jsonb_build_object('numero', codigo_devolucion(v_d.numero), 'motivo', p_motivo));
end $$;

-- El cliente cambió de opinión antes de que logística recibiera los productos.
create or replace function public.anular_devolucion(p_devolucion uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare v_d devoluciones%rowtype;
begin
  select * into v_d from devoluciones where id = p_devolucion for update;
  if not found or not public.orden_visible(v_d.orden_id) then raise exception 'La devolución no existe o no está en tu alcance'; end if;
  if not (public.tiene_permiso('devoluciones.aprobar')
          or (public.tiene_permiso('devoluciones.solicitar') and v_d.solicitada_por = auth.uid())) then
    raise exception 'No tienes permiso para anular esta devolución';
  end if;
  if v_d.tipo <> 'devolucion' or v_d.estado not in ('solicitada','aprobada') then raise exception 'Esta devolución ya no se puede anular'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Indica por qué se anula'; end if;
  update devoluciones set estado = 'anulada', motivo_estado = left(trim(p_motivo), 300), cerrada_en = now() where id = p_devolucion;
  perform _auditar('anular_devolucion', 'devolucion', p_devolucion, jsonb_build_object('numero', codigo_devolucion(v_d.numero), 'motivo', p_motivo));
end $$;

create or replace function public.recibir_devolucion(p_devolucion uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_d devoluciones%rowtype;
begin
  if not public.tiene_permiso('devoluciones.revisar') then raise exception 'No tienes permiso para recibir devoluciones'; end if;
  select * into v_d from devoluciones where id = p_devolucion for update;
  if not found or not public.orden_visible(v_d.orden_id) then raise exception 'La devolución no existe o no está en tu alcance'; end if;
  if v_d.estado <> 'aprobada' then raise exception 'Esta devolución no está esperando productos'; end if;
  update devoluciones set estado = 'en_revision', recibida_en = now() where id = p_devolucion;
  perform _auditar('recibir_devolucion', 'devolucion', p_devolucion, jsonb_build_object('numero', codigo_devolucion(v_d.numero)));
end $$;

-- Reacondicionamiento: p_items = [{"item": id de la línea devuelta, "buenas": n, "ko_fabrica": n, "ko_transporte": n, "no_aceptadas": n}]
create or replace function public.revisar_devolucion(p_devolucion uuid, p_items jsonb, p_nota text, p_responsable text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_d devoluciones%rowtype; v_num bigint; v_ref text; r record; v_no int := 0; v_ok int := 0; v_ko int := 0; v_parte numeric;
        v_valor numeric := 0; v_com numeric := 0; v_c comisiones%rowtype;
begin
  if not public.tiene_permiso('devoluciones.revisar') then raise exception 'No tienes permiso para revisar devoluciones'; end if;
  select * into v_d from devoluciones where id = p_devolucion for update;
  if not found or not public.orden_visible(v_d.orden_id) then raise exception 'La devolución no existe o no está en tu alcance'; end if;
  if v_d.estado <> 'en_revision' then raise exception 'Esta devolución no está en reacondicionamiento'; end if;
  if coalesce(trim(p_nota), '') = '' then raise exception 'Escribe qué encontraste en la revisión'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'Falta el resultado de la revisión'; end if;
  if (select count(*) <> count(distinct e->>'item') from jsonb_array_elements(p_items) e) then raise exception 'Hay un producto repetido en la revisión'; end if;
  select numero into v_num from ordenes where id = v_d.orden_id;
  v_ref := case v_d.tipo when 'devolucion' then codigo_devolucion(v_d.numero) || ' · ' else 'No recibida · ' end || codigo_orden(v_num);

  for r in
    select i.id, i.producto_id, i.descripcion, i.cantidad, i.valor, i.comision_pct, x.*
      from devolucion_items i
      left join (select (e->>'item')::bigint as item, coalesce((e->>'buenas')::int, 0) as buenas, coalesce((e->>'ko_fabrica')::int, 0) as fab,
                        coalesce((e->>'ko_transporte')::int, 0) as tra, coalesce((e->>'no_aceptadas')::int, 0) as noa
                   from jsonb_array_elements(p_items) e) x on x.item = i.id
     where i.devolucion_id = p_devolucion order by i.producto_id, i.id
  loop
    if r.item is null or least(r.buenas, r.fab, r.tra, r.noa) < 0 or r.buenas + r.fab + r.tra + r.noa <> r.cantidad then
      raise exception 'Reparte las % unidad(es) de «%» entre los resultados', r.cantidad, r.descripcion;
    end if;
    if v_d.tipo = 'rechazo' and r.noa > 0 then raise exception 'El cliente no recibió el pedido: el daño no puede ser suyo'; end if;
    if r.tra > 0 and coalesce(p_responsable, '') not in ('mensajeria','empresa') then
      raise exception 'Indica quién responde por el daño en el transporte';
    end if;
    update devolucion_items set buenas = r.buenas, ko_fabrica = r.fab, ko_transporte = r.tra, no_aceptadas = r.noa where id = r.id;
    if r.buenas > 0 then perform _subir_stock(r.producto_id, r.buenas, 'devolucion', v_ref, v_d.orden_id); end if;
    if r.fab > 0 then
      insert into productos_ko (devolucion_id, orden_id, producto_id, descripcion, tipo, responsable, cantidad)
      values (p_devolucion, v_d.orden_id, r.producto_id, r.descripcion, 'fabrica', 'fabricante', r.fab);
    end if;
    if r.tra > 0 then
      insert into productos_ko (devolucion_id, orden_id, producto_id, descripcion, tipo, responsable, cantidad)
      values (p_devolucion, v_d.orden_id, r.producto_id, r.descripcion, 'transporte', p_responsable, r.tra);
    end if;
    v_ok := v_ok + r.cantidad - r.noa; v_no := v_no + r.noa; v_ko := v_ko + r.fab + r.tra;
    v_parte := round(r.valor * (r.cantidad - r.noa) / r.cantidad, 2);
    v_valor := v_valor + v_parte;
    v_com := v_com + v_parte * r.comision_pct / 100;
  end loop;

  if v_d.tipo = 'rechazo' then
    v_valor := 0; v_com := 0;  -- nunca se entregó: no hubo comisión que descontar
    update ordenes set estado = 'devuelta' where id = v_d.orden_id;
  else
    -- El descuento queda en el mes en que se cierra la devolución, aunque la comisión original ya esté pagada.
    v_com := round(v_com, 2);
    select * into v_c from comisiones where orden_id = v_d.orden_id and devolucion_id is null;
    if found and v_com > 0 then
      insert into comisiones (orden_id, devolucion_id, vendedor_id, grupo_id, base, valor, periodo)
      values (v_d.orden_id, p_devolucion, v_c.vendedor_id, v_c.grupo_id, -v_valor, -v_com,
              date_trunc('month', now() at time zone 'America/Bogota')::date);
    else v_com := 0;
    end if;
  end if;

  update devoluciones set estado = case when v_ok > 0 then 'aceptada' else 'no_aceptada' end, nota_revision = left(trim(p_nota), 300),
         valor_aceptado = v_valor, comision_descontada = v_com, regreso = case when v_no > 0 then 'pendiente' end,
         revisada_por = auth.uid(), cerrada_en = now()
   where id = p_devolucion;
  perform _auditar('revisar_devolucion', 'devolucion', p_devolucion,
    jsonb_build_object('referencia', v_ref, 'aceptadas', v_ok, 'no_aceptadas', v_no, 'ko', v_ko, 'por_devolver', v_valor));
end $$;

-- Lo que no se aceptó vuelve al cliente, y el cobro sigue.
create or replace function public.registrar_regreso(p_devolucion uuid, p_transportadora text, p_guia text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_d devoluciones%rowtype;
begin
  if not public.tiene_permiso('devoluciones.revisar') then raise exception 'No tienes permiso para registrar el regreso'; end if;
  select * into v_d from devoluciones where id = p_devolucion for update;
  if not found or not public.orden_visible(v_d.orden_id) then raise exception 'La devolución no existe o no está en tu alcance'; end if;
  if v_d.regreso is distinct from 'pendiente' then raise exception 'No hay productos pendientes de regresar al cliente'; end if;
  if coalesce(trim(p_transportadora), '') = '' then raise exception 'Indica cómo se le regresa al cliente'; end if;
  update devoluciones set regreso = 'enviado', regreso_en = now(), regreso_transportadora = left(trim(p_transportadora), 60),
         regreso_guia = nullif(left(trim(p_guia), 60), '')
   where id = p_devolucion;
  perform _auditar('regresar_devolucion', 'devolucion', p_devolucion, jsonb_build_object('numero', codigo_devolucion(v_d.numero), 'guia', p_guia));
end $$;

-- Cierra todo o una parte de un KO: repuesto sube al inventario; pérdida, no.
create or replace function public.cerrar_ko(p_ko bigint, p_cantidad int, p_resultado text, p_nota text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_k productos_ko%rowtype;
begin
  if not public.tiene_permiso('devoluciones.revisar') then raise exception 'No tienes permiso para cerrar un KO'; end if;
  select * into v_k from productos_ko where id = p_ko for update;
  if not found or not public.orden_visible(v_k.orden_id) then raise exception 'El KO no existe o no está en tu alcance'; end if;
  if v_k.estado <> 'pendiente' then raise exception 'Este KO ya está cerrado'; end if;
  if coalesce(p_resultado, '') not in ('repuesto','perdida') then raise exception 'Resultado no válido'; end if;
  if p_cantidad is null or p_cantidad < 1 or p_cantidad > v_k.cantidad then raise exception 'La cantidad debe estar entre 1 y %', v_k.cantidad; end if;
  if p_resultado = 'perdida' and coalesce(trim(p_nota), '') = '' then raise exception 'Explica por qué queda como pérdida'; end if;
  if p_cantidad < v_k.cantidad then
    insert into productos_ko (devolucion_id, orden_id, producto_id, descripcion, tipo, responsable, cantidad, creado_en)
    values (v_k.devolucion_id, v_k.orden_id, v_k.producto_id, v_k.descripcion, v_k.tipo, v_k.responsable, v_k.cantidad - p_cantidad, v_k.creado_en);
  end if;
  update productos_ko set cantidad = p_cantidad, estado = p_resultado, nota = nullif(left(trim(p_nota), 300), ''), cerrado_en = now(), cerrado_por = auth.uid()
   where id = p_ko;
  if p_resultado = 'repuesto' then
    perform _subir_stock(v_k.producto_id, p_cantidad, 'entrada',
      'KO ' || case v_k.tipo when 'fabrica' then 'fábrica' else 'transporte' end || ' repuesto', v_k.orden_id);
  end if;
  perform _auditar('cerrar_ko', 'devolucion', v_k.devolucion_id,
    jsonb_build_object('producto', v_k.descripcion, 'cantidad', p_cantidad, 'resultado', p_resultado, 'nota', p_nota));
end $$;

-- No se liquida un vendedor cuyo descuento por devoluciones supera lo que se le va a pagar.
create or replace function public.liquidar_comisiones(p_ids bigint[])
returns int language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if not public.tiene_permiso('comisiones.liquidar') then raise exception 'No tienes permiso para liquidar comisiones'; end if;
  if exists (select 1 from comisiones where id = any(p_ids) and estado = 'causada' group by vendedor_id having sum(valor) < 0) then
    raise exception 'El descuento por devoluciones supera la comisión por pagar: queda para la siguiente liquidación';
  end if;
  update comisiones set estado = 'pagada', pagada_en = now(), pagada_por = auth.uid()
   where id = any(p_ids) and estado = 'causada';
  get diagnostics v_n = row_count;
  insert into auditoria (actor_id, accion, entidad, entidad_id, detalle)
  values (auth.uid(), 'liquidar_comisiones', 'comision', null, jsonb_build_object('cantidad', v_n));
  return v_n;
end $$;

-- Igual que en 004; cambia solo cómo evita repetir la comisión de una orden.
create or replace function public.avanzar_orden(
  p_orden uuid, p_estado text, p_transportadora text default null, p_guia text default null,
  p_recibido_por text default null, p_nota text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_o ordenes%rowtype; v_uid uuid := auth.uid(); v_valido boolean; v_base numeric; v_valor numeric;
begin
  select * into v_o from ordenes where id = p_orden for update;
  if not found or not public.orden_visible(p_orden) then raise exception 'La orden no existe o no está en tu alcance'; end if;
  if not (public.tiene_permiso('logistica.despachar')
          or (p_estado = 'entregada' and not v_o.requiere_envio and v_o.vendedor_id = v_uid)) then
    raise exception 'No tienes permiso para mover esta orden';
  end if;

  v_valido := case
    when v_o.estado = 'confirmada'     and p_estado = 'en_preparacion' then true
    when v_o.estado = 'confirmada'     and p_estado = 'entregada' then not v_o.requiere_envio
    when v_o.estado = 'en_preparacion' and p_estado in ('despachada','entregada') then true
    when v_o.estado = 'despachada'     and p_estado = 'entregada' then true
    else false end;
  if not v_valido then raise exception 'La orden no puede pasar de «%» a «%»', v_o.estado, p_estado; end if;

  if p_estado = 'despachada' and (coalesce(trim(p_transportadora), '') = '' or coalesce(trim(p_guia), '') = '') then
    raise exception 'Indica la transportadora y el número de guía';
  end if;

  update ordenes set
    estado         = p_estado,
    preparacion_en = case when p_estado = 'en_preparacion' then now() else preparacion_en end,
    despachada_en  = case when p_estado = 'despachada' then now() else despachada_en end,
    transportadora = case when p_estado = 'despachada' then trim(p_transportadora) else transportadora end,
    guia           = case when p_estado = 'despachada' then trim(p_guia) else guia end,
    entregada_en   = case when p_estado = 'entregada' then now() else entregada_en end,
    recibido_por   = case when p_estado = 'entregada' then nullif(trim(p_recibido_por), '') else recibido_por end,
    nota_entrega   = case when p_estado = 'entregada' then nullif(trim(p_nota), '') else nota_entrega end
  where id = p_orden;

  if p_estado = 'entregada' then
    select coalesce(sum(total), 0), coalesce(round(sum(total * comision_pct / 100), 2), 0)
      into v_base, v_valor from orden_items where orden_id = p_orden;
    if v_valor > 0 and v_o.vendedor_id is not null then
      insert into comisiones (orden_id, vendedor_id, grupo_id, base, valor, periodo)
      values (p_orden, v_o.vendedor_id, v_o.grupo_id, v_base, v_valor,
              date_trunc('month', now() at time zone 'America/Bogota')::date)
      on conflict (orden_id) where devolucion_id is null do nothing;
    end if;
  end if;

  insert into auditoria (actor_id, accion, entidad, entidad_id, detalle)
  values (v_uid, case p_estado when 'en_preparacion' then 'alistar_orden' when 'despachada' then 'despachar_orden' else 'entregar_orden' end,
          'orden', p_orden, jsonb_build_object('numero', codigo_orden(v_o.numero), 'guia', p_guia));
end $$;

-- ---------------------------------------------------------------------
-- 4. Avisos de la campana
-- ---------------------------------------------------------------------
alter table public.notificaciones drop constraint if exists notificaciones_tipo_check;
alter table public.notificaciones add constraint notificaciones_tipo_check check (tipo in (
  'descuento_pendiente','descuento_aprobado','descuento_rechazado','orden_por_alistar','orden_despachada','orden_entregada',
  'orden_cancelada','poco_stock','prospecto_asignado',
  'orden_no_recibida','devolucion_solicitada','devolucion_aprobada','devolucion_negada','devolucion_por_recibir','devolucion_revisada'));

-- Coordinador del grupo del vendedor (o quien vea todas las órdenes) con permiso para aprobar devoluciones, y administradores.
create or replace function public._aprobadores_devolucion(p_vendedor uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select a from _con_permiso('devoluciones.aprobar') a
   where a in (select _con_permiso('ordenes.ver_todas'))
      or (a in (select _con_permiso('ordenes.ver_grupo'))
          and exists (select 1 from perfiles v join grupos g on g.id = v.grupo_id where v.id = p_vendedor and g.coordinador_id = a))
  union select _administradores();
$$;

create or replace function public._notificar_devolucion()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_o ordenes%rowtype; v_cod text; v_url text := '/devoluciones/' || new.id; v_ref text;
begin
  select * into v_o from ordenes where id = new.orden_id;
  v_cod := codigo_orden(v_o.numero);
  v_ref := concat_ws(' · ', codigo_devolucion(new.numero), v_cod);

  if tg_op = 'INSERT' then
    if new.tipo = 'rechazo' then
      perform _notificar(array(select v_o.vendedor_id union select _aprobadores_devolucion(v_o.vendedor_id)), 'orden_no_recibida',
        'El cliente no recibió el pedido', concat_ws(' · ', v_cod, new.motivo), v_url);
    else
      perform _notificar(array(select _aprobadores_devolucion(v_o.vendedor_id)), 'devolucion_solicitada',
        'Devolución por aprobar', concat_ws(' · ', v_ref, new.motivo), v_url);
    end if;
  elsif new.estado is distinct from old.estado then
    if new.estado = 'aprobada' then
      perform _notificar(array[v_o.vendedor_id, new.solicitada_por], 'devolucion_aprobada', 'Devolución aprobada', v_ref, v_url);
      perform _notificar(array(select _con_permiso('devoluciones.revisar')), 'devolucion_por_recibir', 'Devolución por recibir', v_ref, v_url);
    elsif new.estado = 'negada' then
      perform _notificar(array[v_o.vendedor_id, new.solicitada_por], 'devolucion_negada', 'Devolución negada', concat_ws(' · ', v_ref, new.motivo_estado), v_url);
    elsif new.estado = 'anulada' and old.estado = 'aprobada' then
      perform _notificar(array(select _con_permiso('devoluciones.revisar')), 'devolucion_negada', 'Devolución anulada: no la esperes', concat_ws(' · ', v_ref, new.motivo_estado), v_url);
    elsif new.estado in ('aceptada','no_aceptada') then
      perform _notificar(array(select v_o.vendedor_id union select new.solicitada_por union select _aprobadores_devolucion(v_o.vendedor_id)), 'devolucion_revisada',
        case when new.tipo = 'rechazo' then 'Pedido devuelto y revisado' when new.estado = 'no_aceptada' then 'Devolución no aceptada'
             when new.regreso is not null then 'Devolución aceptada en parte' else 'Devolución aceptada' end,
        concat_ws(' · ', v_ref, new.nota_revision), v_url);
    end if;
  end if;
  return null;
exception when others then
  raise warning 'No se pudo notificar la devolución %: %', new.id, sqlerrm;
  return null;
end $$;

drop trigger if exists devoluciones_notificar on public.devoluciones;
create trigger devoluciones_notificar after insert or update of estado on public.devoluciones
  for each row execute function public._notificar_devolucion();

-- ---------------------------------------------------------------------
-- 5. Permisos explícitos
-- ---------------------------------------------------------------------
revoke all on public.devoluciones, public.devolucion_items, public.productos_ko from public, anon, authenticated;
grant select on public.devoluciones, public.devolucion_items, public.productos_ko to authenticated;
grant all on public.devoluciones, public.devolucion_items, public.productos_ko to service_role;

revoke execute on function public._subir_stock(uuid, int, text, text, uuid), public._auditar(text, text, uuid, jsonb),
  public._aprobadores_devolucion(uuid), public._notificar_devolucion() from public, anon, authenticated;
revoke execute on function public.registrar_no_recibida(uuid, text, text), public.solicitar_devolucion(uuid, jsonb, text, text),
  public.resolver_devolucion(uuid, boolean, text), public.anular_devolucion(uuid, text), public.recibir_devolucion(uuid),
  public.revisar_devolucion(uuid, jsonb, text, text), public.registrar_regreso(uuid, text, text), public.cerrar_ko(bigint, int, text, text)
  from public, anon;
grant execute on function public.registrar_no_recibida(uuid, text, text), public.solicitar_devolucion(uuid, jsonb, text, text),
  public.resolver_devolucion(uuid, boolean, text), public.anular_devolucion(uuid, text), public.recibir_devolucion(uuid),
  public.revisar_devolucion(uuid, jsonb, text, text), public.registrar_regreso(uuid, text, text), public.cerrar_ko(bigint, int, text, text)
  to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
