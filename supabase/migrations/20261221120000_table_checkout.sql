-- Orders are the ledger. Serialize table arrivals and settlement on the same row.
create index orders_live_table on public.orders(origin,id)
 where status not in ('Finalizado','Cancelado','Arquivado');

create function megusta_private.table_arrival() returns trigger
language plpgsql security definer set search_path='' as $$
declare t public.tables%rowtype;
begin
 if new.origin !~ '^Mesa [0-9]{1,4}$' then return new; end if;
 if tg_op='UPDATE' then
   if old.status in ('Finalizado','Cancelado','Arquivado') and (new.status not in ('Finalizado','Cancelado','Arquivado') or (old.paid and not new.paid))
   then raise exception 'Comanda encerrada'; end if;
   return new;
 end if;
 if new.status in ('Finalizado','Cancelado','Arquivado') then return new; end if;
 select * into strict t from public.tables where ltrim(number,'0')=ltrim(substr(new.origin,6),'0') for update;
 new.origin:='Mesa '||t.number;
 new.sub_comanda_code:='#'||t.number||'-'||new.id;
 update public.tables set status='occupied',
 client_name=case when t.status='free' or t.client_name='' then new.client_name else t.client_name end,
 opened_at=case when t.status='free' then to_char(now() at time zone 'America/Belem','HH24:MI') else t.opened_at end,
 updated_at=now() where id=t.id;
 return new;
end $$;
revoke all on function megusta_private.table_arrival() from public;
create trigger table_arrival before insert or update of status on public.orders
 for each row execute function megusta_private.table_arrival();

create function public.request_table_bill(p_number text,p_token text) returns boolean
language plpgsql security definer set search_path='' as $$
declare t public.tables%rowtype;
begin
 if p_token is null or p_token !~ '^[a-f0-9-]{36}$' then return false; end if;
 select * into t from public.tables where number=p_number and status='occupied' for update;
 if not found or not exists(select 1 from public.orders where origin='Mesa '||t.number
   and client_device_token=p_token and status not in ('Finalizado','Cancelado','Arquivado'))
 then return false; end if;
 update public.tables set bill_requested=true, bill_requested_at=to_char(now() at time zone 'America/Belem','HH24:MI'),
 updated_at=now() where id=t.id and not bill_requested;
 return true;
end $$;
revoke all on function public.request_table_bill(text,text) from public;
grant execute on function public.request_table_bill(text,text) to anon,authenticated;

create function public.settle_table(p_id int,p_ids bigint[],p_total numeric,p_method text,p_received numeric,p_cancel text default null)
returns boolean language plpgsql security invoker set search_path='' as $$
declare t public.tables%rowtype; ids bigint[]; due numeric; pending boolean;
begin
 if (auth.jwt()->'app_metadata'->>'megusta_role') is distinct from 'master'
 and megusta_private.staff_role() is distinct from 'balcao' then raise exception 'Acesso negado'; end if;
 select * into strict t from public.tables where id=p_id and status='occupied' for update;
 select coalesce(array_agg(id order by id),'{}'),coalesce(sum(total),0),bool_or(status='Novo' or paid)
 into ids,due,pending from (
  select id,total,status,paid from public.orders where origin='Mesa '||t.number
  and status not in ('Finalizado','Cancelado','Arquivado') order by id for update
 ) active;
 if ids is distinct from p_ids or due is distinct from p_total then raise exception 'Consumo alterado'; end if;
 if p_cancel is not null then
   if trim(p_cancel)='' or exists(select 1 from public.orders where id=any(ids) and paid)
   then raise exception 'Cancelamento inválido'; end if;
   update public.orders set status='Cancelado',obs=concat_ws(' | ',obs,'Cancelado: '||p_cancel),updated_at=now() where id=any(ids);
 else
   if due<=0 or pending or coalesce(p_method,'') not in ('PIX','Cartão de Crédito','Cartão de Débito','Dinheiro')
   or p_received is null or p_received<due or p_received>99999999.99 or p_received<>round(p_received,2)
   or (p_method<>'Dinheiro' and p_received<>due) then raise exception 'Confira os pedidos e o pagamento'; end if;
   -- Allocate change once, so receipts sum to the actual tender.
   update public.orders set status='Finalizado',paid=true,payment_method=p_method,
    amount_received=total+case when id=ids[1] then p_received-due else 0 end,
    change_given=case when id=ids[1] then p_received-due else 0 end,updated_at=now()
   where id=any(ids);
 end if;
 update public.tables set status='free',client_name='',items='[]',sub_comandas='[]',opened_at=null,
 bill_requested=false,bill_requested_at=null,updated_at=now() where id=t.id;
 return true;
end $$;
revoke all on function public.settle_table(int,bigint[],numeric,text,numeric,text) from public,anon;
grant execute on function public.settle_table(int,bigint[],numeric,text,numeric,text) to authenticated;
