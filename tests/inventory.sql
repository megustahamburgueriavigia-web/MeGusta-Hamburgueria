begin;
create temporary table sample_order(id bigint,items jsonb,status text,is_refunded boolean);
create trigger consume_stock after insert or update on sample_order for each row execute function megusta_private.consume_stock();
do $$
declare i uuid:=gen_random_uuid(); p int:=(select min(id) from public.products); m jsonb;
begin
 perform set_config('request.jwt.claims','{}',true);
 begin
 perform public.inventory();
 raise exception 'Unexpected access';
 exception when others then if sqlerrm <> 'Somente administrador' then raise; end if; end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',gen_random_uuid(),'app_metadata',jsonb_build_object('megusta_role','master'))::text,true);
 perform public.inventory(jsonb_build_object('id',i,'kind','ingredient','name',i,'unit','g','pack',1000,'price',40,'minimum',100));
 m:=jsonb_build_object('kind','move','ingredient',i,'id',gen_random_uuid(),'delta',500,'reason','Teste');
 perform public.inventory(m); perform public.inventory(m);
 perform public.inventory(jsonb_build_object('kind','recipe','product',p,'lines',jsonb_build_array(jsonb_build_object('ingredient',i,'qty',150))));
 insert into sample_order values(-100,jsonb_build_array(jsonb_build_object('id',p,'quantity',2)),'Novo',false);
 update sample_order set status='Finalizado';
 update sample_order set status='Finalizado';
 assert (select sum(delta) from megusta_private.movements where ingredient=i)=200;
 delete from megusta_private.recipes where ingredient=i;
 update sample_order set is_refunded=true;
 update sample_order set status='Cancelado';
 assert (select sum(delta) from megusta_private.movements where ingredient=i)=500;
end $$;
rollback;
