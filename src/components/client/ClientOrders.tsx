import {customerNote} from '../../lib/itemNotes'
import {supabase} from '../../lib/supabase';
import React, { useEffect, useState } from 'react';
import { Order } from '../../types';
import {
  subscribeMyOrders,
  saveOrderToDb,
  findClientOrderByPhoneOrCode,
} from '../../lib/dbServices';
import { getOrCreateClientDeviceToken, saveMyOrderId } from '../../lib/storage';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  RefreshCw,
  MessageSquare,
  Trash2,
  XCircle,
  ShieldCheck,
  Search,
  Bike,
  ChefHat,
  ShoppingBag,
  KeyRound,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import { formatCurrency, padOrderId } from '../../lib/printer';

interface ClientOrdersProps {
  myOrderIds: number[];
  onOpenOrders: (ids:number[])=>void;
  onGoToMenu?: () => void;
  onAddTrackedOrderId?: (orderId: number) => void;
  onRemoveTrackedOrderId?: (orderId: number) => void;
}

export const ClientOrders: React.FC<ClientOrdersProps> = ({
  myOrderIds,
  onOpenOrders,
  onGoToMenu,
  onAddTrackedOrderId,
  onRemoveTrackedOrderId,
}) => {
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelingOrder, setCancelingOrder] = useState<Order | null>(null);
  const [cancelLoading, setCancelLoading] = useState(false);

  // Manual lookup state for retrieving user's own order
  const [searchCode, setSearchCode] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');

  const deviceToken = getOrCreateClientDeviceToken();

  // Filter out any legacy sample IDs (1, 2, 3) to strictly enforce privacy
  const safeOrderIds = myOrderIds.filter((id) => typeof id === 'number' && id > 3);

  useEffect(() => {
    if (safeOrderIds.length === 0) {
      onOpenOrders([])
      setMyOrders([]);
      setLoading(false);
      return;
    }

    const unsubscribe = subscribeMyOrders(safeOrderIds, deviceToken, (fetchedOrders) => {
      // Exclusivity filter: Strictly verify the orders belong exclusively to this customer
      const exclusivelyMyOrders = fetchedOrders.filter((o) => {
        // Never allow demo orders
        if (o.id <= 3) return false;
        // Verify ownership by device token or verified ID list
        return safeOrderIds.includes(o.id) || o.clientDeviceToken === deviceToken;
      });

      const open = exclusivelyMyOrders.filter(o=>!['Finalizado','Cancelado','Arquivado'].includes(o.status))
      for (const order of exclusivelyMyOrders) {
        if (open.includes(order)) continue
        onRemoveTrackedOrderId?.(order.id)
        setCancelingOrder(prev=>prev?.id===order.id ? null : prev)
      }
      if(exclusivelyMyOrders.length) setSearchError('')
      onOpenOrders(open.map(o=>o.id))
      setMyOrders(open)
      if (!open.length && exclusivelyMyOrders.length) onGoToMenu?.()
      setLoading(false);
    });

    return () => unsubscribe();
  }, [JSON.stringify(safeOrderIds), deviceToken]);

  const handleCancelOrder = async () => {
    if (!cancelingOrder) return;
    setCancelLoading(true);
    try {
      const {data,error}=await supabase!.rpc('cancel_pending',{order_number:cancelingOrder.id,device:deviceToken});
      if(error || !data) throw Error();
      onRemoveTrackedOrderId?.(cancelingOrder.id)
      setMyOrders(prev=>prev.filter(o=>o.id!==cancelingOrder.id))
      if(myOrders.length===1) onGoToMenu?.()
      setCancelingOrder(null);
    } catch {
      alert('Erro ao cancelar pedido. Tente novamente ou contate o suporte no WhatsApp.');
    } finally {
      setCancelLoading(false);
    }
  };

  const handleSearchMyOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchCode.trim()) return;

    setSearchLoading(true);
    setSearchError('');

    try {
      const foundOrder = await findClientOrderByPhoneOrCode(searchCode.trim(), deviceToken);
      if (foundOrder && foundOrder.id > 3 && !['Finalizado','Cancelado','Arquivado'].includes(foundOrder.status)) {
        saveMyOrderId(foundOrder.id);
        if (onAddTrackedOrderId) {
          onAddTrackedOrderId(foundOrder.id);
        }
        setSearchCode('');
        setSearchError('');
      } else {
        setSearchError('Nenhum pedido seu foi encontrado com este código ou telefone. Verifique os dados digitados.');
      }
    } catch {
      setSearchError('Erro ao buscar pedido. Verifique sua conexão e tente novamente.');
    } finally {
      setSearchLoading(false);
    }
  };

  const getStepStatus = (order: Order) => {
    const isCancelled = order.status === 'Cancelado';
    if (isCancelled) return { step: -1, label: 'Pedido Cancelado' };

    switch (order.status) {
      case 'Novo':
        return { step: 1, label: 'Pedido Recebido' };
      case 'Aceito':
      case 'Em Preparação':
        return { step: 2, label: 'Em Preparação' };
      case 'Pronto':
        return { step: 3, label: 'Pronto para Saída' };
      case 'Saiu para Entrega':
        return { step: 4, label: 'A Caminho' };
      case 'Finalizado':
        return { step: 5, label: 'Entregue / Concluído' };
      default:
        return { step: 1, label: order.status };
    }
  };

  const getStatusMessage = (order: Order) => {
    switch (order.status) {
      case 'Novo':
        return 'Recebemos seu pedido! Aguardando confirmação do balcão.';
      case 'Aceito':
      case 'Em Preparação':
        return 'Seu hambúrguer artesanal já está na chapa sendo preparado com muito capricho!';
      case 'Pronto':
        return order.origin.includes('Delivery')
          ? 'Pedido embalado e pronto! Aguardando o entregador coletar para entrega.'
          : 'Seu pedido está pronto no balcão! Você já pode retirar.';
      case 'Saiu para Entrega':
        return '🛵 O entregador acabou de sair e está a caminho do seu endereço!';
      case 'Finalizado':
        return '✅ Pedido concluído e entregue com sucesso. Bom apetite!';
      case 'Cancelado':
        return '❌ Este pedido foi cancelado.';
      default:
        return 'Acompanhando o status do seu pedido em tempo real.';
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto pb-24">
      {/* Privacy Guarantee Header */}
      <div className="bg-gradient-to-r from-red-950/60 via-neutral-900 to-amber-950/40 border border-red-900/40 p-4 sm:p-5 rounded-3xl shadow-xl space-y-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-black text-white uppercase italic tracking-tight flex items-center gap-2">
              Área Exclusiva de Acompanhamento do Cliente
            </h2>
            <p className="text-[11px] text-neutral-300">
              Monitoramento privado em tempo real. Somente você pode visualizar e acompanhar os seus pedidos.
            </p>
          </div>
        </div>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-16 text-neutral-400 space-y-4 bg-neutral-900/60 rounded-3xl border border-neutral-800">
          <RefreshCw className="w-8 h-8 animate-spin text-amber-400" />
          <p className="text-xs font-bold uppercase tracking-wider text-neutral-300">
            Buscando o status exclusivo do seu pedido...
          </p>
        </div>
      )}

      {/* When user has no tracked orders yet */}
      <button type="button" onClick={onGoToMenu} className="w-full rounded-xl bg-amber-400 text-black py-3 font-bold">Fazer outro pedido</button>
      {!loading && myOrders.length === 0 && (
        <div className="bg-[#141414] border border-neutral-800 rounded-3xl p-8 text-center space-y-5 shadow-2xl">
          <div className="w-16 h-16 bg-neutral-900 rounded-2xl flex items-center justify-center mx-auto text-amber-400 border border-neutral-800">
            <Package className="w-8 h-8 opacity-60" />
          </div>

          <div className="space-y-1.5 max-w-md mx-auto">
            <h3 className="text-base font-black text-white uppercase">
              Nenhum pedido em andamento neste navegador
            </h3>
            <p className="text-xs text-neutral-400 leading-relaxed">
              {safeOrderIds.length?'Abra o link mais recente recebido pelo WhatsApp ou volte ao navegador da compra.':'Quando fizer um pedido, acompanhe o andamento aqui.'}
            </p>
          </div>

          {/* Manual lookup input */}
          <form onSubmit={handleSearchMyOrder} className="max-w-md mx-auto pt-2 space-y-2">
            <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block text-left">
              Buscar meu pedido por Telefone ou Código:
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-3" />
                <input
                  type="text"
                  value={searchCode}
                  onChange={(e) => setSearchCode(e.target.value)}
                  placeholder="Ex: 91988887777 ou MGH-ABCDEF"
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-9 pr-3 py-2.5 text-xs text-white placeholder-neutral-600 focus:outline-none focus:border-amber-500"
                />
              </div>
              <button
                type="submit"
                disabled={searchLoading || !searchCode.trim()}
                className="bg-amber-500 hover:bg-amber-400 text-black px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
              >
                {searchLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Localizar'}
              </button>
            </div>
            {searchError && (
              <p className="text-[11px] text-red-400 font-medium text-left flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {searchError}
              </p>
            )}
          </form>

          {onGoToMenu && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onGoToMenu}
                className="inline-flex items-center gap-2 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-black px-6 py-3 rounded-2xl text-xs uppercase tracking-wider shadow-lg shadow-red-950/40 transition active:scale-95 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" /> Ir para o Cardápio e Fazer Pedido
              </button>
            </div>
          )}
        </div>
      )}

      {/* Orders List (Exclusively the customer's orders) */}
      {!loading && myOrders.length > 0 && (
        <div className="space-y-6">
          {myOrders.map((order) => {
            const { step } = getStepStatus(order);
            if(order.statusOnly) return <article key={order.id} className="bg-neutral-900 rounded-2xl p-5 border border-amber-400/40">
              <h3 className="font-bold">Pedido #{padOrderId(order.id)} · {order.origin}</h3>
              <p role="status" className="text-2xl font-black text-amber-400 my-3">{order.status==='Novo'?'Pedido recebido':order.status}</p>
              <p className="text-sm text-neutral-300">Atualização automática. Para ver dados pessoais ou cancelar, abra o pedido no navegador usado na compra.</p>
            </article>
            const isCancelled = order.status === 'Cancelado';

            return (
              <div
                key={order.id}
                className="bg-[#141414] border border-neutral-800 rounded-3xl overflow-hidden shadow-2xl transition hover:border-neutral-700"
              >
                {/* Header */}
                <div className="p-4 sm:p-5 border-b border-neutral-800/80 bg-neutral-900/60 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-black uppercase tracking-wider bg-neutral-800 text-neutral-300 border border-neutral-700">
                        {order.origin}
                      </span>
                      <h3 className="text-base sm:text-lg font-black text-white italic tracking-tight">
                        Seu Pedido • {order.clientName}
                      </h3>
                      {order.protocol && (
                        <span className="text-[10px] font-mono text-amber-400 bg-amber-950/40 px-2 py-0.5 rounded border border-amber-800/40">
                          Cód: {order.protocol}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-400 mt-1 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-neutral-500" />
                      {order.dateTime}
                      <span className="text-neutral-600">•</span>
                      <span>Cliente: <strong className="text-neutral-200">{order.clientName}</strong></span>
                    </p>
                  </div>

                  <div className="text-left sm:text-right w-full sm:w-auto flex sm:flex-col justify-between items-center sm:items-end border-t sm:border-t-0 pt-2 sm:pt-0 border-neutral-800">
                    <span className="text-xs text-neutral-400 sm:hidden">Valor Total:</span>
                    <span className="text-lg font-black text-amber-400 font-mono">
                      {formatCurrency(order.total)}
                    </span>
                    <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider">
                      {order.paymentMethod} {order.paid && <span className="text-emerald-400 font-black">• PAGO</span>}
                    </span>
                  </div>
                </div>

                {!isCancelled && order.status !== 'Novo' && (
                  <section className="rounded-xl bg-neutral-950 border border-neutral-800 p-4 space-y-2 text-sm">
                    <strong className="text-amber-400">Pedido confirmado · Via do cliente</strong>
                    {order.origin==='Delivery' && ['Em Preparação','Pronto','Saiu para Entrega'].includes(order.status) && order.deliveryToken && (
                      <div className="text-center rounded-xl bg-amber-300 text-black p-4">
                        <div className="flex items-center justify-center gap-2 font-black uppercase">
                          <KeyRound className="w-5 h-5"/> Token de entrega
                        </div>
                        <strong className="block font-mono tracking-widest text-4xl my-2">{order.deliveryToken}</strong>
                        <p className="font-semibold">Mostre ao entregador somente quando receber seu pedido.</p>
                      </div>
                    )}
                    {order.items.map((item,i)=><div key={i}>
                      <div className="flex justify-between gap-2">
                        <span>{item.quantity}× {item.name}</span>
                        <span>{formatCurrency(item.quantity*(Number(item.price)+(item.addons||[]).reduce((v,a)=>v+a.quantity*a.price,0)))}</span>
                      </div>
                      {item.addons?.map((a,j)=><p key={j} className="text-xs text-neutral-400">+ {a.quantity}× {a.name}</p>)}
                      {item.comboDetails?.drinkName && <p className="text-xs">Bebida: {item.comboDetails.drinkName}</p>}
                      {item.notes && <p className="text-xs">{item.notes}</p>}
                    </div>)}
                    {!!order.deliveryDetails?.deliveryFee && <p>Entrega {formatCurrency(order.deliveryDetails.deliveryFee)}</p>}
                    <p className="font-bold">Total {formatCurrency(order.total)}</p>
                    {!order.paid && order.paymentMethod==='PIX' && (order.pixPayload ?
                      <><p>Pix Copia e Cola</p><code className="block break-all text-xs">{order.pixPayload}</code>
                      <button className="rounded-xl bg-amber-400 text-black p-3 font-bold w-full" onClick={async()=>{
                        try {await navigator.clipboard.writeText(order.pixPayload!);alert('Código Pix copiado.');}
                        catch {alert('Selecione e copie o código acima.');}
                      }}>Copiar Pix · {formatCurrency(order.total)}</button></>
                      : <p>Pix ainda indisponível. Se necessário, fale com o balcão.</p>)}
                  </section>
                )}
                {/* Live Progress Stepper */}
                {!isCancelled ? (
                  <div className="p-4 sm:p-5 bg-neutral-950/80 border-b border-neutral-800/80">
                    <div className="mb-3 flex justify-between items-center">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                        Status do Pedido:
                      </span>
                      <span className={`text-[11px] font-black uppercase px-2.5 py-0.5 rounded-full border ${
                        order.status === 'Novo'
                          ? 'bg-sky-950/60 text-sky-400 border-sky-800/80'
                          : order.status === 'Em Preparação' || order.status === 'Aceito'
                          ? 'bg-amber-950/60 text-amber-400 border-amber-800/80 animate-pulse'
                          : order.status === 'Pronto'
                          ? 'bg-purple-950/60 text-purple-400 border-purple-800/80'
                          : order.status === 'Saiu para Entrega'
                          ? 'bg-indigo-950/60 text-indigo-400 border-indigo-800/80 animate-pulse'
                          : 'bg-emerald-950/60 text-emerald-400 border-emerald-800/80'
                      }`}>
                        {order.status}
                      </span>
                    </div>

                    {/* Progress Bar with 5 Steps */}
                    <div className="relative pt-2 pb-2">
                      <div className="overflow-hidden h-2 mb-4 text-xs flex rounded-full bg-neutral-800">
                        <div
                          style={{
                            width: `${
                              step === 1 ? 15 : step === 2 ? 40 : step === 3 ? 65 : step === 4 ? 85 : 100
                            }%`,
                          }}
                          className="shadow-none flex flex-col text-center whitespace-nowrap text-white justify-center bg-gradient-to-r from-amber-500 to-emerald-500 transition-all duration-500"
                        ></div>
                      </div>

                      {/* Step Icons & Labels */}
                      <div className="grid grid-cols-5 text-center gap-1">
                        <div className="space-y-1">
                          <div className={`w-7 h-7 mx-auto rounded-full flex items-center justify-center text-xs ${
                            step >= 1 ? 'bg-amber-500 text-black font-black' : 'bg-neutral-800 text-neutral-500'
                          }`}>
                            1
                          </div>
                          <span className={`text-[9px] uppercase font-bold block ${step >= 1 ? 'text-amber-400' : 'text-neutral-500'}`}>
                            Recebido
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className={`w-7 h-7 mx-auto rounded-full flex items-center justify-center text-xs ${
                            step >= 2 ? 'bg-amber-500 text-black font-black' : 'bg-neutral-800 text-neutral-500'
                          }`}>
                            <ChefHat className="w-3.5 h-3.5" />
                          </div>
                          <span className={`text-[9px] uppercase font-bold block ${step >= 2 ? 'text-amber-400' : 'text-neutral-500'}`}>
                            Na Chapa
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className={`w-7 h-7 mx-auto rounded-full flex items-center justify-center text-xs ${
                            step >= 3 ? 'bg-amber-500 text-black font-black' : 'bg-neutral-800 text-neutral-500'
                          }`}>
                            <Package className="w-3.5 h-3.5" />
                          </div>
                          <span className={`text-[9px] uppercase font-bold block ${step >= 3 ? 'text-amber-400' : 'text-neutral-500'}`}>
                            Pronto
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className={`w-7 h-7 mx-auto rounded-full flex items-center justify-center text-xs ${
                            step >= 4 ? 'bg-indigo-500 text-white font-black animate-bounce' : 'bg-neutral-800 text-neutral-500'
                          }`}>
                            <Bike className="w-3.5 h-3.5" />
                          </div>
                          <span className={`text-[9px] uppercase font-bold block ${step >= 4 ? 'text-indigo-400 font-black' : 'text-neutral-500'}`}>
                            A Caminho
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className={`w-7 h-7 mx-auto rounded-full flex items-center justify-center text-xs ${
                            step >= 5 ? 'bg-emerald-500 text-black font-black' : 'bg-neutral-800 text-neutral-500'
                          }`}>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </div>
                          <span className={`text-[9px] uppercase font-bold block ${step >= 5 ? 'text-emerald-400' : 'text-neutral-500'}`}>
                            Entregue
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 p-3 bg-neutral-900 border border-neutral-800 rounded-xl">
                      <p className="text-xs font-bold text-white flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0"></span>
                        {getStatusMessage(order)}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-red-950/30 border-b border-red-900/40 text-red-400 text-xs font-bold flex items-center gap-2">
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>Este pedido foi cancelado. Se tiver dúvidas, entre em contato com nosso atendimento.</span>
                  </div>
                )}

                {/* Order Details & Items */}
                <div className="p-4 sm:p-5 space-y-4">
                  <div>
                    <h4 className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-2">
                      Itens do Pedido:
                    </h4>
                    <div className="space-y-2 divide-y divide-neutral-800/60">
                      {order.items.map((item, idx) => (
                        <div key={idx} className="pt-2 first:pt-0 flex justify-between items-start text-xs">
                          <div>
                            <span className="font-bold text-white">
                              {item.quantity}x {item.name}
                            </span>
                            {item.comboDetails && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {item.comboDetails.fries && (
                                  <span className="inline-flex items-center gap-1 bg-amber-950/80 text-amber-300 border border-amber-800/80 text-[10px] font-bold px-2 py-0.5 rounded-md">
                                    🍟 Batata Frita Inclusa
                                  </span>
                                )}
                                {item.comboDetails.drinkName && (
                                  <span className="inline-flex items-center gap-1 bg-cyan-950/80 text-cyan-300 border border-cyan-800/80 text-[10px] font-bold px-2 py-0.5 rounded-md">
                                    {item.comboDetails.drinkType === 'suco' ? '🧃' : '🥤'} {item.comboDetails.drinkName}
                                  </span>
                                )}
                              </div>
                            )}
                            {customerNote(item) && (
                              <p className="text-[10px] text-amber-400 italic mt-0.5">
                                Obs: {item.notes}
                              </p>
                            )}
                            {item.addons && item.addons.length > 0 && (
                              <div className="text-[10px] text-neutral-400 ml-2 mt-0.5 space-y-0.5">
                                {item.addons.map((a, aIdx) => (
                                  <div key={aIdx}>+ {a.quantity}x {a.name}</div>
                                ))}
                              </div>
                            )}
                          </div>
                          <span className="font-mono text-neutral-300 font-bold shrink-0 ml-2">
                            {formatCurrency(item.price * item.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Delivery Address */}
                  {order.deliveryDetails && order.origin === 'Delivery' && (
                    <div className="p-3 bg-neutral-950 border border-neutral-800/80 rounded-2xl text-xs space-y-1">
                      <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-red-500" /> Endereço de Entrega:
                      </span>
                      <p className="text-neutral-200">
                        {order.deliveryDetails.address}, nº {order.deliveryDetails.number} — {order.deliveryDetails.neighborhood}
                      </p>
                      {order.deliveryDetails.reference && (
                        <p className="text-[11px] text-neutral-400 italic">
                          Ref: {order.deliveryDetails.reference}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Action buttons */}
                  <div className="pt-2 flex flex-wrap gap-2">
                    <a
                      href={`https://wa.me/5591985868931?text=Ol%C3%A1%20Me%20Gusta!%20Gostaria%20de%20informa%C3%A7%C3%B5es%20sobre%20o%20meu%20pedido%20(${encodeURIComponent(order.protocol || order.clientName)})`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold py-2.5 px-3 rounded-xl transition flex items-center justify-center gap-2 border border-neutral-700 cursor-pointer"
                    >
                      <MessageSquare className="w-4 h-4 text-emerald-400" /> Falar com Atendimento
                    </a>

                    {['Novo','Em Preparação','Pronto'].includes(order.status) && (
                      <button
                        type="button"
                        onClick={() => setCancelingOrder(order)}
                        className="bg-red-950/40 hover:bg-red-900/60 text-red-400 border border-red-900/60 font-bold text-xs py-2.5 px-3 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Cancelar Pedido
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Additional Order Search Box if client wants to add another past order */}
          <div className="bg-neutral-900/70 border border-neutral-800 p-4 rounded-3xl space-y-2">
            <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
              Acompanhar outro pedido anterior?
            </span>
            <form onSubmit={handleSearchMyOrder} className="flex gap-2">
              <input
                type="text"
                value={searchCode}
                onChange={(e) => setSearchCode(e.target.value)}
                placeholder="Telefone ou código do pedido..."
                className="flex-1 bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white placeholder-neutral-600 focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                disabled={searchLoading || !searchCode.trim()}
                className="bg-neutral-800 hover:bg-neutral-700 text-amber-400 border border-neutral-700 px-4 py-2 rounded-xl text-xs font-bold uppercase transition disabled:opacity-40 cursor-pointer"
              >
                {searchLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'Adicionar'}
              </button>
            </form>
            {searchError && (
              <p className="text-[11px] text-red-400 font-medium">{searchError}</p>
            )}
          </div>
        </div>
      )}

      {/* Cancel Order Confirmation Modal */}
      {cancelingOrder && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-[#121212] border border-red-900/50 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden p-6 text-center space-y-4">
            <div className="w-16 h-16 bg-red-950/60 border border-red-800/80 rounded-full flex items-center justify-center mx-auto text-red-500">
              <Trash2 className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-black text-white uppercase italic tracking-tight">
              Cancelar Pedido #{padOrderId(cancelingOrder.id)}?
            </h3>
            <p className="text-xs text-neutral-400 leading-relaxed">
              Cancelar este pedido agora? Se já pagou, combine o estorno com o balcão. Esta ação notificará o balcão da hamburgueria imediatamente.
            </p>
            <div className="flex gap-3 pt-3">
              <button
                type="button"
                onClick={() => setCancelingOrder(null)}
                disabled={cancelLoading}
                className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white font-bold py-3 rounded-xl uppercase text-xs transition cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleCancelOrder}
                disabled={cancelLoading}
                className="flex-1 bg-red-600 hover:bg-red-500 text-white font-black py-3 rounded-xl uppercase text-xs shadow-lg shadow-red-950/40 transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {cancelLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Sim, Cancelar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
