alter table public.orders add column finalized_at timestamptz,
 add column paid_at_dispatch boolean;
create function megusta_private.cash_timing() returns trigger language plpgsql set search_path='' as $$
begin
 new.finalized_at := old.finalized_at;
 new.paid_at_dispatch := old.paid_at_dispatch;
 if new.status='Saiu para Entrega' and old.status is distinct from new.status then
   new.paid_at_dispatch := new.paid;
 end if;
 if new.status='Finalizado' and old.status is distinct from new.status then
   new.finalized_at := clock_timestamp();
 end if;
 return new;
end $$;
create trigger zz_cash_timing before insert or update on public.orders
for each row execute function megusta_private.cash_timing();

-- Keep the closing snapshot when the next shift replaces caixa_status.
create table public.cash_closings (
 shift_id text primary key, closed_at timestamptz not null default now(),
 operator_id uuid, snapshot jsonb not null
);
alter table public.cash_closings enable row level security;
revoke all on public.cash_closings from public, anon, authenticated;
grant select on public.cash_closings to authenticated;
create policy master_closings on public.cash_closings for select to authenticated
 using ((auth.jwt()->'app_metadata'->>'megusta_role')='master');
create function megusta_private.archive_cash() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.key='caixa_status' and old.value->>'isOpen'='true' and new.value->>'isOpen'='false' then
   if old.value->>'id' is distinct from new.value->>'id' then raise exception 'Turno alterado'; end if;
   insert into public.cash_closings(shift_id,operator_id,snapshot)
    values(new.value->>'id',auth.uid(),new.value);
 end if;
 return new;
end $$;
create trigger archive_cash after update on public.settings for each row execute function megusta_private.archive_cash();
