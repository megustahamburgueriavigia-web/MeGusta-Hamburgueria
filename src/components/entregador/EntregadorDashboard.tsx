import {customerNote} from '../../lib/itemNotes'
import {useDeliveryQueue} from '../../lib/useDeliveryQueue'
import React, { useState, useEffect, useMemo } from 'react';
import { WifiOff } from 'lucide-react';
import {QRCodeSVG} from 'qrcode.react'
import {orderPix} from '../../lib/orderPix'
import { Order, User, PixConfig } from '../../types';
import {
  MapPin,
  Phone,
  CheckCircle2,
  ShieldAlert,
  Navigation,
  Banknote,
  CreditCard,
  QrCode,
  MessageSquare,
  Search,
  CheckCheck,
  Bike,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { formatCurrency, padOrderId } from '../../lib/printer';

interface EntregadorDashboardProps {
  user: User;
  orders: Order[];
  pixConfig?: PixConfig|null;

}

export const EntregadorDashboard: React.FC<EntregadorDashboardProps> = ({
  user,
  orders,
  pixConfig,

}) => {
  function renderPayment(order:Order) {
    if (order.paid) return <strong className="block text-emerald-300">Pago · Não cobrar novamente</strong>
    if (order.paymentMethod!=='PIX') return null
    const code=orderPix(order,pixConfig)
    return <div className="mt-3 flex flex-col items-center gap-2 text-center text-sm">
      <strong>Cobrar {formatCurrency(order.total)} via Pix</strong>
      {code ? <QRCodeSVG value={code} size={208} marginSize={4} level="M" title="Pix do pedido" className="max-w-full h-auto"/> :
        <p>QR Code indisponível. Consulte o balcão antes de cobrar.</p>}
      <span>Confirme o crédito com o balcão antes de inserir o token.</span>
    </div>
  }
  const queue=useDeliveryQueue(user.id)
  const [activeTab, setActiveTab] = useState<'pendentes' | 'concluidas'>('pendentes');
  const [searchCompleted, setSearchCompleted] = useState('');

  const [tokenInputModal, setTokenInputModal] = useState<{
    isOpen: boolean;
    order: Order | null;
    input: string;
    error: string;
  }>({ isOpen: false, order: null, input: '', error: '' });

  const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);
  const [expandedCompletedId, setExpandedCompletedId] = useState<number | null>(null);

  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const toggleExpand = (orderId: number) => {
    setExpandedOrderId(prev => prev === orderId ? null : orderId);
  };

  const toggleCompletedExpand = (orderId: number) => {
    setExpandedCompletedId(prev => prev === orderId ? null : orderId);
  };

  // Pedidos atribuídos ao entregador (em trânsito)
  const assignedOrders = useMemo(() => {
    return orders.filter(
      (o) =>
        (o.entregadorId === user.id || o.entregadorId === user.username) &&
        o.status === 'Saiu para Entrega' && !queue.entries.some(e=>e.id===o.id && e.token===o.deliveryToken && !e.conflict)
    );
  }, [orders, user, queue.entries]);

  // Pedidos já concluídos pelo entregador
  const completedOrders = useMemo(() => {
    return orders
      .filter(
        (o) =>
          (o.entregadorId === user.id || o.entregadorId === user.username) &&
          o.status === 'Finalizado'
      )
      .sort((a, b) => b.id - a.id);
  }, [orders, user]);

  // Filtro de busca nas entregas concluídas
  const filteredCompletedOrders = useMemo(() => {
    if (!searchCompleted.trim()) return completedOrders;
    const term = searchCompleted.toLowerCase().trim();
    return completedOrders.filter((o) => {
      const matchName = o.clientName.toLowerCase().includes(term);
      const matchProtocol = o.protocol?.toLowerCase().includes(term);
      const matchId = padOrderId(o.id).includes(term);
      const matchAddress = o.deliveryDetails?.address?.toLowerCase().includes(term);
      const matchNeighborhood = o.deliveryDetails?.neighborhood?.toLowerCase().includes(term);
      const matchPhone = o.deliveryDetails?.phone?.replace(/\D/g, '').includes(term);
      return matchName || matchProtocol || matchId || matchAddress || matchNeighborhood || matchPhone;
    });
  }, [completedOrders, searchCompleted]);

  const totalCompletedMoney = useMemo(() => {
    return completedOrders.reduce((sum, o) => sum + o.total, 0);
  }, [completedOrders]);

  const handleOpenTokenModal = (order: Order) => {
    setTokenInputModal({ isOpen: true, order, input: '', error: '' });
  };

  const handleDeliveryCode = (input: string) => {
    const { order } = tokenInputModal;
    setTokenInputModal(prev=>({...prev,input,error:''}));
    if (input.length !== 4) return;
    if (!order) return;

    if (input.trim() !== order.deliveryToken) {
      setTokenInputModal((prev) => ({ ...prev, error: 'Código de segurança inválido. Verifique com o cliente.' }));
      return;
    }

    const latest=assignedOrders.find(o=>o.id===order.id)
    if(!latest || !queue.enqueue(latest,input.trim())){
      setTokenInputModal(prev=>({...prev,error:'Baixa não salva. Confira a atribuição e o armazenamento do aparelho.'}))
      return
    }
    setTokenInputModal({ isOpen: false, order: null, input: '', error: '' });
  };

  const handleContactCustomer = (phone: string, orderId: number, clientName?: string, isDivergence: boolean = false) => {
    const rawPhone = phone.replace(/\D/g, '');
    if (!rawPhone) return;

    let msg = `Olá, ${clientName || 'cliente'}! 👋 Sou o entregador da Hamburgueria MeGusta sobre o pedido #${padOrderId(orderId)}.`;
    if (isDivergence) {
      msg = `Olá, ${clientName || 'cliente'}! 👋 Sou o entregador da Hamburgueria MeGusta. Gostaria de falar com você sobre a entrega do pedido #${padOrderId(orderId)} para esclarecer uma dúvida/divergência.`;
    }

    const url = `https://wa.me/55${rawPhone}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  const handleOpenMaps = (order: Order) => {
    if (!order.deliveryDetails) return;
    const { address, number, neighborhood } = order.deliveryDetails;
    const fullAddress = `${address}, ${number} - ${neighborhood}, Vigia - PA`;
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`;
    window.open(url, '_blank');
  };

  const getPaymentHighlight = (method: string) => {
    switch (method) {
      case 'PIX':
        return { bg: 'bg-teal-900/40 border-teal-800/50 text-teal-400', icon: <QrCode className="w-4 h-4" /> };
      case 'Cartão de Crédito':
      case 'Cartão de Débito':
        return { bg: 'bg-blue-900/40 border-blue-800/50 text-blue-400', icon: <CreditCard className="w-4 h-4" /> };
      case 'Dinheiro':
        return { bg: 'bg-emerald-900/40 border-emerald-800/50 text-emerald-400', icon: <Banknote className="w-4 h-4" /> };
      default:
        return { bg: 'bg-neutral-800 border-neutral-700 text-neutral-300', icon: <Banknote className="w-4 h-4" /> };
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-24">
      {!isOnline && (
        <div className="bg-red-900/80 border border-red-500/50 p-4 rounded-2xl flex items-center gap-3 text-red-100 mb-4 shadow-[0_0_15px_rgba(239,68,68,0.2)]">
          <WifiOff className="w-6 h-6 animate-pulse" />
          <div>
            <h3 className="font-black uppercase text-sm">Modo Offline Ativo</h3>
            <p className="text-xs opacity-90">
              Use o token do cliente nos pedidos já recebidos. As baixas ficam neste aparelho até a conexão voltar. Mantenha o aplicativo aberto ou retorne com a mesma conta.
            </p>
          </div>
        </div>
      )}

      <div role="status" className="space-y-2 text-sm">
        {queue.notice && <p>{queue.notice}</p>}
        {queue.entries.map(item=><div key={item.id+':'+item.token} className="rounded-xl bg-amber-950 p-3 text-amber-100">
          <strong>Entrega #{item.id} · {item.time}</strong>
          {item.conflict ? <>
            <p>Baixa recusada. Confira cancelamento, troca de entregador ou código com o balcão.</p>
            <button className="underline" onClick={()=>queue.acknowledge(item)}>Dispensar aviso</button>
          </> : <p>Baixa salva no aparelho · Aguardando sincronização</p>}
        </div>)}
        {isOnline && queue.entries.some(e=>!e.conflict) &&
          <button className="underline" onClick={queue.retry}>Sincronizar agora</button>}
      </div>
      {/* Header */}
      <div className="bg-[#121212] border border-[#222] p-5 sm:p-6 rounded-3xl shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white italic flex items-center gap-2">
            🛵 Área do Entregador
          </h2>
          <p className="text-xs text-neutral-400 mt-1">
            Olá, <strong className="text-white">{user.name}</strong>! Acompanhe suas rotas e entregas realizadas.
          </p>
        </div>

        <div className="flex items-center gap-3 self-end sm:self-auto">
          <div className="bg-neutral-900 border border-neutral-800 px-3.5 py-2 rounded-2xl text-center">
            <span className="text-[9px] font-bold text-neutral-500 uppercase block">Pendentes</span>
            <span className="text-xl font-black text-amber-400">{assignedOrders.length}</span>
          </div>
          <div className="bg-neutral-900 border border-neutral-800 px-3.5 py-2 rounded-2xl text-center">
            <span className="text-[9px] font-bold text-neutral-500 uppercase block">Concluídas</span>
            <span className="text-xl font-black text-emerald-400">{completedOrders.length}</span>
          </div>
        </div>
      </div>

      {/* Navegação de Abas: Pendentes vs Ver Minhas Entregas */}
      <div className="flex gap-2 p-1.5 bg-[#121212] border border-neutral-800 rounded-2xl shadow-md">
        <button
          type="button"
          onClick={() => setActiveTab('pendentes')}
          className={`flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider transition flex items-center justify-center gap-2 cursor-pointer ${
            activeTab === 'pendentes'
              ? 'bg-[#dc2626] text-white shadow-lg shadow-red-900/30'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
          }`}
        >
          <Bike className="w-4 h-4" />
          <span>Entregas Pendentes</span>
          {assignedOrders.length > 0 && (
            <span className="bg-amber-400 text-black text-[10px] font-black px-2 py-0.5 rounded-full">
              {assignedOrders.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('concluidas')}
          className={`flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider transition flex items-center justify-center gap-2 cursor-pointer ${
            activeTab === 'concluidas'
              ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/30'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
          }`}
        >
          <CheckCheck className="w-4 h-4" />
          <span>Ver Minhas Entregas</span>
          {completedOrders.length > 0 && (
            <span className="bg-emerald-400 text-black text-[10px] font-black px-2 py-0.5 rounded-full">
              {completedOrders.length}
            </span>
          )}
        </button>
      </div>

      {/* ABA 1: ENTREGAS PENDENTES */}
      {activeTab === 'pendentes' && (
        <div className="space-y-4">
          {assignedOrders.length === 0 ? (
            <div className="bg-neutral-900 border border-neutral-800 p-12 rounded-3xl text-center space-y-3">
              <div className="text-4xl">😴</div>
              <p className="text-neutral-400 font-bold">Nenhuma entrega pendente no momento.</p>
              <p className="text-xs text-neutral-500">
                Aguarde o balcão despachar novos pedidos para você ou confira as entregas já concluídas na aba ao lado.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {assignedOrders.map((order) => (
                <div
                  key={order.id}
                  className="bg-neutral-900 border border-neutral-800 rounded-2xl shadow-lg flex flex-col overflow-hidden transition-all duration-300"
                >
                  {/* Header - Always Visible */}
                  <div
                    className="p-4 flex items-center justify-between cursor-pointer hover:bg-neutral-800/50 transition-colors"
                    onClick={() => toggleExpand(order.id)}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="bg-amber-900 text-amber-400 px-2 py-1 rounded text-[10px] font-black uppercase shrink-0">
                        #{padOrderId(order.id)}
                        {order.protocol && (
                          <span className="bg-neutral-800 text-neutral-400 px-1.5 py-0.5 rounded text-[10px] font-mono leading-none tracking-tight ml-2">
                            {order.protocol}
                          </span>
                        )}
                      </span>
                      <h3 className="text-base font-bold text-white truncate">{order.clientName}</h3>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-black text-emerald-400">{formatCurrency(order.total)}</span>
                      <div
                        className={`transform transition-transform duration-300 ${
                          expandedOrderId === order.id ? 'rotate-180' : ''
                        }`}
                      >
                        <svg
                          width="20"
                          height="20"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="text-neutral-500"
                        >
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Content */}
                  {expandedOrderId === order.id && (
                    <div className="p-4 border-t border-neutral-800/50 bg-neutral-900/50 flex flex-col gap-4">
                      <div className="space-y-3">
                        {/* Endereço e Navegação */}
                        <button
                          type="button"
                          onClick={() => handleOpenMaps(order)}
                          className="w-full text-left flex gap-3 text-sm text-neutral-300 bg-neutral-950/50 hover:bg-neutral-800 p-3 rounded-xl border border-neutral-800/50 transition group"
                        >
                          <Navigation className="w-4 h-4 text-blue-400 shrink-0 mt-0.5 group-hover:scale-110 transition-transform" />
                          <div className="min-w-0">
                            <p className="font-medium text-white">
                              {order.deliveryDetails?.address}, nº {order.deliveryDetails?.number}
                            </p>
                            <p className="text-neutral-400 text-xs">
                              Bairro: {order.deliveryDetails?.neighborhood || 'Sol Nascente'}
                            </p>
                            {order.deliveryDetails?.reference && (
                              <p className="text-neutral-400 text-xs">Ref: {order.deliveryDetails.reference}</p>
                            )}
                            <p className="text-blue-400 text-[10px] font-bold uppercase tracking-wider mt-1.5 flex items-center gap-1">
                              Abrir no Google Maps ↗
                            </p>
                          </div>
                        </button>

                        {/* Itens do Pedido */}
                        <div className="bg-neutral-950/50 p-3 rounded-xl border border-neutral-800/50 space-y-2">
                          <div className="text-xs font-bold text-neutral-400 uppercase tracking-wider mb-2">
                            Itens do Pedido
                          </div>
                          {order.items.map((item, idx) => (
                            <div
                              key={idx}
                              className="flex flex-col border-b border-neutral-800/50 pb-2 last:border-0 last:pb-0"
                            >
                              <div className="flex justify-between items-start text-sm">
                                <span className="text-neutral-200">
                                  <strong className="text-white">{item.quantity}x</strong> {item.name}
                                </span>
                                <span className="text-neutral-400 font-mono text-xs">
                                  {formatCurrency(item.price * item.quantity)}
                                </span>
                              </div>
                              {item.comboDetails && (
                                <div className="ml-4 mt-1 flex flex-wrap gap-1">
                                  {item.comboDetails.fries && (
                                    <span className="bg-amber-950/80 text-amber-300 border border-amber-800/80 px-2 py-0.5 rounded text-[10px] font-bold">
                                      🍟 Batata Frita Inclusa
                                    </span>
                                  )}
                                  {item.comboDetails.drinkName && (
                                    <span className="bg-cyan-950/80 text-cyan-300 border border-cyan-800/80 px-2 py-0.5 rounded text-[10px] font-bold">
                                      {item.comboDetails.drinkType === 'suco' ? '🧃' : '🥤'} {item.comboDetails.drinkName}
                                    </span>
                                  )}
                                </div>
                              )}
                              {item.addons && item.addons.length > 0 && (
                                <div className="ml-4 mt-1 space-y-0.5">
                                  {item.addons.map((a, aidx) => (
                                    <div key={aidx} className="flex justify-between items-center text-xs text-neutral-500">
                                      <span>+ {a.quantity}x {a.name}</span>
                                      <span className="font-mono">{formatCurrency(a.price * a.quantity)}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                              {customerNote(item) && (
                                <div className="ml-4 mt-1 text-xs text-amber-500/80 italic">
                                  Obs: {item.notes}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>

                        {/* Pagamento */}
                        <div className={`p-3 rounded-xl border ${getPaymentHighlight(order.paymentMethod).bg}`}>
                          <div className="flex justify-between items-center">
                            <span className="font-bold text-xs uppercase flex items-center gap-1.5">
                              {getPaymentHighlight(order.paymentMethod).icon} Pagamento
                            </span>
                            <span className="font-black text-sm">{order.paymentMethod}</span>
                          </div>
                          {!order.paid && order.paymentMethod.startsWith('Cartão') &&
                            <strong className="block mt-2 text-sm">LEVAR A MAQUININHA</strong>}
                          {renderPayment(order)}
                          {order.paymentMethod === 'Dinheiro' && order.changeGiven && order.changeGiven > 0 ? (
                            <div className="mt-2 pt-2 border-t border-current/20 flex justify-between items-center">
                              <span className="font-bold text-xs uppercase">
                                Levar Troco (Para {formatCurrency(order.amountReceived || 0)})
                              </span>
                              <span className="font-black text-sm">{formatCurrency(order.changeGiven)}</span>
                            </div>
                          ) : null}
                        </div>
                      </div>

                      {/* Ações */}
                      <div className="flex gap-2 mt-2">
                        {order.deliveryDetails?.phone && (
                          <button
                            type="button"
                            onClick={() =>
                              handleContactCustomer(
                                order.deliveryDetails!.phone,
                                order.id,
                                order.clientName
                              )
                            }
                            className="flex-1 bg-green-900/40 hover:bg-green-800/60 border border-green-800/50 text-green-400 py-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <MessageSquare className="w-4 h-4" /> WhatsApp
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenTokenModal(order)}
                          className="flex-[2] bg-purple-600 hover:bg-purple-500 text-white py-3 rounded-xl text-xs font-black uppercase transition shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-95"
                        >
                          <CheckCircle2 className="w-4 h-4" /> Finalizar Entrega (Token)
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA 2: VER MINHAS ENTREGAS (HISTÓRICO E CONTATO EM CASO DE DIVERGÊNCIA) */}
      {activeTab === 'concluidas' && (
        <div className="space-y-4">
          {/* Card de Métricas das Concluídas */}
          <div className="bg-[#121212] border border-neutral-800 p-5 rounded-2xl grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-emerald-950/80 border border-emerald-800/80 rounded-2xl text-emerald-400">
                <CheckCheck className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-neutral-400">Entregas Concluídas</span>
                <p className="text-2xl font-black text-white">{completedOrders.length} pedidos</p>
              </div>
            </div>

            <div className="flex items-center gap-3 sm:border-l sm:border-neutral-800 sm:pl-4">
              <div className="p-3 bg-teal-950/80 border border-teal-800/80 rounded-2xl text-teal-400">
                <Banknote className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-neutral-400">Total Arrecadado / Entregue</span>
                <p className="text-2xl font-black text-emerald-400">{formatCurrency(totalCompletedMoney)}</p>
              </div>
            </div>
          </div>

          {/* Barra de Busca de Clientes / Pedidos Concluídos */}
          <div className="relative">
            <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por nome do cliente, telefone, endereço ou código do pedido..."
              value={searchCompleted}
              onChange={(e) => setSearchCompleted(e.target.value)}
              className="w-full bg-[#121212] border border-neutral-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-purple-500 transition"
            />
          </div>

          {filteredCompletedOrders.length === 0 ? (
            <div className="bg-neutral-900 border border-neutral-800 p-12 rounded-3xl text-center space-y-3">
              <div className="text-4xl">📦</div>
              <p className="text-neutral-400 font-bold">
                {searchCompleted
                  ? 'Nenhuma entrega encontrada para esta busca.'
                  : 'Você ainda não concluiu nenhuma entrega nesta sessão.'}
              </p>
              <p className="text-xs text-neutral-500">
                Assim que você inserir o token de segurança de um pedido, ele aparecerá aqui com todos os dados do cliente para consulta e contato.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCompletedOrders.map((order) => {
                const isExpanded = expandedCompletedId === order.id;
                const clientPhone = order.deliveryDetails?.phone || order.clientPhone || '';
                const rawPhone = clientPhone.replace(/\D/g, '');

                return (
                  <div
                    key={order.id}
                    className="bg-[#121212] border border-neutral-800 hover:border-neutral-700 rounded-2xl shadow-lg transition-all overflow-hidden"
                  >
                    {/* Header do Pedido Concluído */}
                    <div
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-neutral-800/40 transition"
                      onClick={() => toggleCompletedExpand(order.id)}
                    >
                      <div className="flex items-center gap-3">
                        <span className="bg-emerald-950 border border-emerald-800 text-emerald-400 px-2 py-1 rounded text-[10px] font-black uppercase shrink-0">
                          #{padOrderId(order.id)}
                        </span>
                        {order.protocol && (
                          <span className="bg-neutral-900 text-neutral-400 px-2 py-0.5 rounded text-[10px] font-mono border border-neutral-800">
                            {order.protocol}
                          </span>
                        )}
                        <div>
                          <h4 className="text-base font-black text-white">{order.clientName}</h4>
                          <p className="text-[11px] text-neutral-400 flex items-center gap-1.5 mt-0.5">
                            <Clock className="w-3 h-3 text-neutral-500" />
                            <span>
                              {order.deliveredAt ? `Entregue às ${order.deliveredAt}` : order.dateTime}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 self-stretch sm:self-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-neutral-850">
                        <div className="text-left sm:text-right">
                          <span className="text-sm font-black text-emerald-400 font-mono block">
                            {formatCurrency(order.total)}
                          </span>
                          <span className="text-[10px] font-bold text-neutral-400 uppercase">
                            {order.paymentMethod}
                          </span>
                        </div>
                        <span className="text-xs text-neutral-500 bg-neutral-900 border border-neutral-800 px-2.5 py-1 rounded-lg font-bold">
                          {isExpanded ? 'Recolher ▲' : 'Ver Detalhes ▼'}
                        </span>
                      </div>
                    </div>

                    {/* Detalhes Expandidos da Entrega Concluída */}
                    {isExpanded && (
                      <div className="p-4 border-t border-neutral-800/80 bg-neutral-950/60 space-y-4">
                        {/* BOX DE CONTATO DIRETO COM O CLIENTE EM CASO DE DIVERGÊNCIA */}
                        <div className="bg-amber-950/30 border border-amber-500/40 p-3.5 rounded-2xl space-y-2.5">
                          <div className="flex items-start gap-2.5">
                            <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                            <div>
                              <h5 className="text-xs font-black uppercase text-amber-300 tracking-wide">
                                Contatar Cliente • Dúvida ou Divergência na Entrega
                              </h5>
                              <p className="text-[11px] text-neutral-300 mt-0.5 leading-relaxed">
                                Caso haja divergência no valor, troco, cobrança de taxa ou itens entregues, você pode entrar em contato diretamente com o cliente:
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {rawPhone ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleContactCustomer(rawPhone, order.id, order.clientName, true)}
                                  className="bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center gap-2 shadow-md cursor-pointer"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" /> WhatsApp ({clientPhone})
                                </button>
                                <a
                                  href={`tel:${rawPhone}`}
                                  className="bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 px-3.5 py-2 rounded-xl text-xs font-bold uppercase transition flex items-center gap-2 cursor-pointer"
                                >
                                  <Phone className="w-3.5 h-3.5 text-blue-400" /> Ligar para o Cliente
                                </a>
                              </>
                            ) : (
                              <span className="text-xs text-neutral-500 italic">
                                Telefone do cliente não registrado neste pedido.
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Endereço de Entrega */}
                        <div className="bg-neutral-900/90 p-3 rounded-xl border border-neutral-800 space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-red-500" /> Endereço Entregue
                          </span>
                          <p className="text-sm font-bold text-white">
                            {order.deliveryDetails?.address || 'Endereço'}, nº {order.deliveryDetails?.number || 'S/N'}
                          </p>
                          <p className="text-xs text-neutral-400">
                            Bairro: <strong className="text-neutral-300">{order.deliveryDetails?.neighborhood || 'Sol Nascente'}</strong>
                            {order.deliveryDetails?.reference && ` • Ref: ${order.deliveryDetails.reference}`}
                          </p>
                          <button
                            type="button"
                            onClick={() => handleOpenMaps(order)}
                            className="text-xs text-blue-400 hover:text-blue-300 font-bold uppercase tracking-wider flex items-center gap-1 pt-1 cursor-pointer"
                          >
                            <Navigation className="w-3 h-3" /> Ver Localização no Google Maps
                          </button>
                        </div>

                        {/* Itens que foram entregues */}
                        <div className="bg-neutral-900/90 p-3 rounded-xl border border-neutral-800 space-y-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
                            Itens Entregues ({order.items.reduce((acc, i) => acc + i.quantity, 0)} itens):
                          </span>
                          <div className="space-y-1.5 divide-y divide-neutral-800">
                            {order.items.map((it, idx) => (
                              <div key={idx} className="pt-1.5 first:pt-0">
                                <div className="flex justify-between items-center text-xs">
                                  <span className="font-bold text-white">
                                    {it.quantity}x {it.name}
                                  </span>
                                  <span className="font-mono text-neutral-400 font-bold">
                                    {formatCurrency(it.price * it.quantity)}
                                  </span>
                                </div>
                                {it.comboDetails && (
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {it.comboDetails.fries && (
                                      <span className="bg-amber-950/80 text-amber-300 border border-amber-800/80 px-2 py-0.5 rounded text-[10px] font-bold">
                                        🍟 Batata Frita Inclusa
                                      </span>
                                    )}
                                    {it.comboDetails.drinkName && (
                                      <span className="bg-cyan-950/80 text-cyan-300 border border-cyan-800/80 px-2 py-0.5 rounded text-[10px] font-bold">
                                        {it.comboDetails.drinkType === 'suco' ? '🧃' : '🥤'} {it.comboDetails.drinkName}
                                      </span>
                                    )}
                                  </div>
                                )}
                                {it.addons && it.addons.length > 0 && (
                                  <div className="text-[10px] text-neutral-400 pl-2 mt-0.5 space-y-0.5">
                                    {it.addons.map((a, aidx) => (
                                      <div key={aidx} className="flex justify-between">
                                        <span>+ {a.quantity}x {a.name}</span>
                                        <span>{formatCurrency(a.price * a.quantity)}</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {customerNote(it) && (
                                  <p className="text-[10px] text-amber-400 italic pl-2 mt-0.5">
                                    Obs: {it.notes}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Pagamento e Troco */}
                        <div className="bg-neutral-900/90 p-3 rounded-xl border border-neutral-800 flex flex-wrap justify-between items-center text-xs gap-2">
                          <div>
                            <span className="text-neutral-400">Forma de Pagamento: </span>
                            <strong className="text-white">{order.paymentMethod}</strong>
                          </div>
                          {order.amountReceived ? (
                            <div className="text-amber-400">
                              Recebido: {formatCurrency(order.amountReceived)} (Troco: {formatCurrency(order.changeGiven || 0)})
                            </div>
                          ) : null}
                          <div>
                            <span className="text-neutral-400">Total: </span>
                            <strong className="text-emerald-400 text-sm font-mono">{formatCurrency(order.total)}</strong>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Token Verification Modal */}
      {tokenInputModal.isOpen && tokenInputModal.order && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-neutral-900 border border-purple-900/30 w-full max-w-sm rounded-2xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-black text-white uppercase tracking-tight text-center">
              Confirmar Entrega
            </h3>
            <p className="text-xs text-neutral-300 text-center">
              Solicite o <strong className="text-amber-400">código de 4 dígitos</strong> ao cliente{' '}
              <strong className="text-white">{tokenInputModal.order.clientName}</strong>. Confira o recebimento antes de digitar. O código correto registra a entrega e marca o pedido como pago.
            </p>

            <div className="space-y-4 pt-2">
              <div>
                <input
                  type="text"
                  inputMode="numeric" maxLength={4}
                  value={tokenInputModal.input}
                  autoComplete="off"
                  onChange={e=>handleDeliveryCode(e.target.value.replace(/\D/g,''))}
                  className="w-full bg-neutral-950 border-2 border-neutral-800 rounded-xl px-4 py-4 text-center text-3xl font-mono text-white tracking-[0.5em] focus:outline-none focus:border-purple-500 transition-colors"
                  placeholder="0000"
                  autoFocus
                />
                {tokenInputModal.error && (
                  <p className="text-red-400 text-xs text-center mt-2 font-bold flex items-center justify-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5" /> {tokenInputModal.error}
                  </p>
                )}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTokenInputModal({ isOpen: false, order: null, input: '', error: '' })}
                  className="w-full bg-neutral-800 text-neutral-300 py-3 rounded-xl text-xs font-bold hover:bg-neutral-700 transition cursor-pointer"
                >
                  Cancelar
                </button>

              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
