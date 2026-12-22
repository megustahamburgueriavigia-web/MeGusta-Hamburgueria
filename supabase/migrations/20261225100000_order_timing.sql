alter table public.orders
 add column accepted_at timestamptz,
 add column dispatched_at timestamptz,
 add column completed_at timestamptz;

-- Preserve known times on retries. Legacy HH:mm values have no reliable date.
create function megusta_private.order_timing() returns trigger
language plpgsql set search_path='' as $$
declare stamp timestamptz := clock_timestamp();
begin
 new.accepted_at := old.accepted_at;
 new.dispatched_at := old.dispatched_at;
 new.completed_at := old.completed_at;
 if new.status in ('Aceito','Em Preparação') and new.accepted_at is null
    and (tg_op='INSERT' or old.status='Novo') then
   new.accepted_at := stamp;
 end if;
 if new.status='Saiu para Entrega' and (tg_op='INSERT' or old.status is distinct from new.status
    or old.entregador_id is distinct from new.entregador_id) then
   new.dispatched_at := stamp;
   new.completed_at := null;
 elsif new.status='Finalizado' and old.status='Saiu para Entrega' and new.origin='Delivery' then
   new.completed_at := stamp;
 end if;
 return new;
end $$;
create trigger zz_order_timing before insert or update on public.orders
for each row execute function megusta_private.order_timing();
