-- Only the device that placed the order can read its token, and only in transit.
create or replace function public.customer_orders(ids bigint[], device text) returns setof jsonb
language sql stable security definer set search_path='' as $$
 select (to_jsonb(o)-array['client_device_token','operator','entregador_id','delivery_token',
                           'receipt_claimed_at','request_id','request_owner'])
   || case when o.status='Saiu para Entrega' then jsonb_build_object('delivery_token',o.delivery_token)
           else '{}'::jsonb end
 from public.orders o where o.id=any(ids[1:30]) and length(device)=36 and o.client_device_token=device
 order by o.id desc
$$;

-- Delivery workers can only close their own current dispatch, never replay a full row.
create function public.confirm_delivery(p_id bigint,p_token text,p_time text) returns text
language plpgsql security definer set search_path='' as $$
declare courier text:=auth.uid()::text; ticket public.orders%rowtype;
begin
 if courier is null or megusta_private.staff_role() is distinct from 'entregador'
 then raise exception 'Acesso negado' using errcode='42501'; end if;
 if coalesce(p_token,'') !~ '^[0-9]{4}$' or coalesce(p_time,'') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
 then return 'conflict'; end if;
 select * into ticket from public.orders where id=p_id and entregador_id=courier
   and origin='Delivery' and delivery_token=p_token for update;
 if not found or ticket.is_refunded then return 'conflict'; end if;
 if ticket.status='Finalizado' and ticket.paid then return 'confirmed'; end if;
 if ticket.status<>'Saiu para Entrega' then return 'conflict'; end if;
 update public.orders set status='Finalizado',paid=true,delivered_at=p_time,updated_at=now() where id=p_id;
 return 'confirmed';
end $$;
revoke all on function public.confirm_delivery(bigint,text,text) from public,anon;
grant execute on function public.confirm_delivery(bigint,text,text) to authenticated;
drop policy update_assigned on public.orders;
