-- Only the device that placed the order can read its token, from acceptance through delivery.
create or replace function public.customer_orders(ids bigint[], device text) returns setof jsonb
language sql stable security definer set search_path='' as $$
 select (to_jsonb(o)-array['client_device_token','operator','entregador_id','delivery_token',
                           'receipt_claimed_at','request_id','request_owner'])
   || case when o.origin='Delivery' and o.status in ('Em Preparação','Pronto','Saiu para Entrega') then jsonb_build_object('delivery_token',o.delivery_token)
           else '{}'::jsonb end
 from public.orders o where o.id=any(ids[1:30]) and length(device)=36 and o.client_device_token=device
 order by o.id desc
$$;

-- Delivery workers can only close their own current dispatch, never replay a full row.
create or replace function public.confirm_delivery(p_id bigint,p_token text,p_time text) returns text
language plpgsql security definer set search_path='' as $$
declare courier text:=auth.uid()::text; ticket public.orders%rowtype;
 staff boolean:=coalesce(auth.jwt()->'app_metadata'->>'megusta_role'='master' or megusta_private.staff_role()='balcao',false);
begin
 if courier is null or (not staff and megusta_private.staff_role() is distinct from 'entregador')
 then raise exception 'Acesso negado' using errcode='42501'; end if;
 if coalesce(p_token,'') !~ '^[0-9]{4}$' or coalesce(p_time,'') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
 then return 'conflict'; end if;
 select * into ticket from public.orders where id=p_id and (staff or entregador_id=courier)
   and origin='Delivery' and delivery_token=p_token for update;
 if not found or ticket.is_refunded then return 'conflict'; end if;
 if ticket.status='Finalizado' then return 'confirmed'; end if;
 if ticket.status<>'Saiu para Entrega' then return 'conflict'; end if;
 update public.orders set status='Finalizado',delivered_at=p_time,updated_at=now() where id=p_id;
 return 'confirmed';
end $$;
revoke all on function public.confirm_delivery(bigint,text,text) from public,anon;
grant execute on function public.confirm_delivery(bigint,text,text) to authenticated;
drop policy if exists update_assigned on public.orders;

-- Set the code once at acceptance, including orders entered directly at the counter.
create function megusta_private.delivery_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' and old.origin='Delivery' and new.origin<>old.origin then
   raise exception 'Origem de entrega protegida';
 end if;
 if new.origin<>'Delivery' then return new; end if;
 if tg_op='UPDATE' and old.status in ('Cancelado','Arquivado') and new.status='Finalizado' then raise exception 'Entrega encerrada'; end if;
 if tg_op='UPDATE' and old.status in ('Finalizado','Arquivado','Cancelado') then
   if new.status not in ('Finalizado','Arquivado','Cancelado') then raise exception 'Entrega encerrada'; end if;
   return new;
 end if;
 if new.status in ('Finalizado','Arquivado') and current_user in ('authenticated','anon') then
   raise exception 'Confirme o token de entrega' using errcode='42501';
 end if;
 if tg_op='UPDATE' and old.delivery_token ~ '^[0-9]{4}$' then
   new.delivery_token:=old.delivery_token;
 elsif new.status in ('Em Preparação','Pronto','Saiu para Entrega') then
   new.delivery_token:=(1000+(('x'||substr(gen_random_uuid()::text,1,7))::bit(28)::int % 9000))::text;
 else
   new.delivery_token:=null;
 end if;
 return new;
end $$;
revoke all on function megusta_private.delivery_guard() from public;
create trigger delivery_guard before insert or update on public.orders
for each row execute function megusta_private.delivery_guard();
update public.orders set delivery_token=null where origin='Delivery'
 and status in ('Em Preparação','Pronto','Saiu para Entrega') and coalesce(delivery_token,'') !~ '^[0-9]{4}$';
