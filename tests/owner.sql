begin;
do $$
declare j jsonb:='{"phone":"91900000000","action":"join","consent":true}'; r jsonb;
begin
perform set_config('request.jwt.claims','{}',true);
begin perform public.owner_points(j);raise exception 'fail';exception when others then if sqlerrm<>'Somente administrador' then raise; end if;end;
perform set_config('request.jwt.claims',jsonb_build_object('sub',gen_random_uuid(),'app_metadata',jsonb_build_object('megusta_role','master'))::text,true);
r:=public.owner_points(j);assert (r->>'balance')::int=0;
begin perform public.owner_points(j||jsonb_build_object('action','redeem','id',gen_random_uuid(),'points',1));raise exception 'fail';exception when others then if sqlerrm<>'Saldo insuficiente' then raise;end if;end;
end $$;
rollback;
