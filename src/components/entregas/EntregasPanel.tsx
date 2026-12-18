import React, { useState, useMemo } from 'react';
import { Order, Entregador, OrderStatus } from '../../types';
import {
  Search,
  User,
  CheckCircle2,
  Clock,
  Bike,
  Phone,
  MessageSquare,
  AlertTriangle,
  Printer,
  Share2,
  Eye,
  Check,
  RefreshCw,
  MapPin,
  DollarSign,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  X,
  ExternalLink,
} from 'lucide-react';
import { formatCurrency, padOrderId, generateOrderReceiptHtml } from '../../lib/printer';
import { ViewOrderModal } from '../admin/ViewOrderModal';
import { PrintReceiptModal } from '../PrintReceiptModal';

interface EntregasPanelProps {
  orders: Order[];
  entregadores: Entregador[];
  onUpdateOrders?: (orders: Order | Order[]) => void;
  onUpdateOrderStatus?: (orderId: number, nextStatus: OrderStatus) => void;
  onNavigateToBalcao?: () => void;
}

// Verifica se o pedido pertence ao turno diário que inicia às 06:00
export function isOrderInCurrentShift(dateTimeStr?: string): boolean {
  if (!dateTimeStr) return true;
  const match = dateTimeStr.match(/(\d{1,2})\/(\d{1,2})\/(\d{4}).*?(\d{1,2}):(\d{2})/);
  if (!match) return true;
  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const year = parseInt(match[3], 10);
  const hour = parseInt(match[4], 10);
  const minute = parseInt(match[5], 10);
  const orderTime = new Date(year, month, day, hour, minute).getTime();

  const now = new Date();
  const shiftStart = new Date(now);
  if (now.getHours() < 6) {
    // Madrugada antes das 06:00: o turno iniciou ontem às 06:00
    shiftStart.setDate(shiftStart.getDate() - 1);
  }
  shiftStart.setHours(6, 0, 0, 0);

  return orderTime >= shiftStart.getTime();
}

// Calcula tempo decorrido em rota (em minutos)
function getMinutesInRoute(order: Order): number {
  if (order.status !== 'Saiu para Entrega') return 0;
  if (order.outForDeliveryAt) {
    const parts = order.outForDeliveryAt.split(':');
    if (parts.length === 2) {
      const h = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      const now = new Date();
      const outDate = new Date();
      outDate.setHours(h, m, 0, 0);
      if (outDate.getTime() > now.getTime()) {
        outDate.setDate(outDate.getDate() - 1);
      }
      const diff = Math.floor((now.getTime() - outDate.getTime()) / (1000 * 60));
      return diff >= 0 ? diff : 0;
    }
  }
  // Fallback baseado em dateTime
  if (order.dateTime) {
    const match = order.dateTime.match(/(\d{1,2})\/(\d{1,2})\/(\d{4}).*?(\d{1,2}):(\d{2})/);
    if (match) {
      const orderDate = new Date(
        parseInt(match[3], 10),
        parseInt(match[2], 10) - 1,
        parseInt(match[1], 10),
        parseInt(match[4], 10),
        parseInt(match[5], 10)
      );
      const diff = Math.floor((Date.now() - orderDate.getTime()) / (1000 * 60));
      return diff >= 0 ? diff : 0;
    }
  }
  return 0;
}

export const EntregasPanel: React.FC<EntregasPanelProps> = ({
  orders,
  entregadores = [],
  onUpdateOrders,
  onUpdateOrderStatus,
  onNavigateToBalcao,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterEntregador, setFilterEntregador] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'todos' | 'pendentes' | 'entregues' | 'aguardando'>('todos');
  const [onlyCurrentShift, setOnlyCurrentShift] = useState(true);

  // Modais
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printHtml, setPrintHtml] = useState('');
  const [printTitle, setPrintTitle] = useState('');
  const [printOrderObj, setPrintOrderObj] = useState<Order | undefined>(undefined);

  // Modal de baixa manual pelo balcão
  const [baixaModal, setBaixaModal] = useState<{
    isOpen: boolean;
    order: Order | null;
    inputToken: string;
    error: string;
  }>({ isOpen: false, order: null, inputToken: '', error: '' });

  // Pedidos de Delivery
  const deliveryOrders = useMemo(() => {
    return orders
      .filter((o) => o.origin === 'Delivery' && o.status !== 'Arquivado')
      .sort((a, b) => b.id - a.id);
  }, [orders]);

  // Aplicação do filtro de turno das 06:00
  const shiftOrders = useMemo(() => {
    if (!onlyCurrentShift) return deliveryOrders;
    return deliveryOrders.filter((o) => isOrderInCurrentShift(o.dateTime));
  }, [deliveryOrders, onlyCurrentShift]);

  // Contadores para métricas
  const metrics = useMemo(() => {
    const total = shiftOrders.length;
    const pendentes = shiftOrders.filter((o) => o.status === 'Saiu para Entrega').length;
    const entregues = shiftOrders.filter((o) => o.status === 'Finalizado').length;
    const aguardando = shiftOrders.filter(
      (o) => o.status === 'Novo' || o.status === 'Aceito' || o.status === 'Em Preparação' || o.status === 'Pronto'
    ).length;
    const comDemora = shiftOrders.filter((o) => o.status === 'Saiu para Entrega' && getMinutesInRoute(o) >= 30).length;
    return { total, pendentes, entregues, aguardando, comDemora };
  }, [shiftOrders]);

  // Filtros aplicados na lista
  const filteredOrders = useMemo(() => {
    return shiftOrders.filter((o) => {
      // Filtro por aba de status
      if (statusFilter === 'pendentes' && o.status !== 'Saiu para Entrega') return false;
      if (statusFilter === 'entregues' && o.status !== 'Finalizado') return false;
      if (
        statusFilter === 'aguardando' &&
        o.status !== 'Novo' &&
        o.status !== 'Aceito' &&
        o.status !== 'Em Preparação' &&
        o.status !== 'Pronto'
      ) {
        return false;
      }

      // Filtro por entregador
      if (filterEntregador !== 'all') {
        if (filterEntregador === 'unassigned' && o.entregadorId) return false;
        if (filterEntregador !== 'unassigned' && o.entregadorId !== filterEntregador) return false;
      }

      // Filtro por busca
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchesClient = o.clientName.toLowerCase().includes(term);
        const matchesOrder = padOrderId(o.id).includes(term);
        const matchesAddress = o.deliveryDetails?.address.toLowerCase().includes(term);
        const matchesNeighborhood = o.deliveryDetails?.neighborhood.toLowerCase().includes(term);
        const matchesPhone = o.deliveryDetails?.phone && o.deliveryDetails.phone.includes(term);
        if (!matchesClient && !matchesOrder && !matchesAddress && !matchesNeighborhood && !matchesPhone) {
          return false;
        }
      }

      return true;
    });
  }, [shiftOrders, statusFilter, filterEntregador, searchTerm]);

  // Contatar entregador sobre a demora no WhatsApp
  const handleContactEntregadorDemora = (order: Order, entregador: Entregador) => {
    const cleanPhone = entregador.phone.replace(/\D/g, '');
    if (!cleanPhone) {
      alert(`O entregador ${entregador.name} não possui número de telefone cadastrado.`);
      return;
    }
    const minutes = getMinutesInRoute(order);
    const timeInfo = minutes > 0 ? `está em rota há cerca de ${minutes} minutos` : 'já saiu para entrega';

    const msg =
      `*ACOMPANHAMENTO DE ENTREGA — ME GUSTA HAMBÚRGUERIA*\n\n` +
      `Olá, *${entregador.name}*! Aqui é do Balcão.\n\n` +
      `Estamos acompanhando o *Pedido #${padOrderId(order.id)}* do cliente *${order.clientName}*.\n` +
      `📍 *Endereço:* ${order.deliveryDetails?.address || '---'}, nº ${order.deliveryDetails?.number || 'S/N'} (${order.deliveryDetails?.neighborhood || '---'})\n` +
      (order.deliveryDetails?.reference ? `📌 *Referência:* ${order.deliveryDetails.reference}\n` : '') +
      `⏱️ *Status:* O pedido ${timeInfo}.\n\n` +
      `O cliente entrou em contato solicitando informações sobre a entrega. Por favor, nos informe qual a sua localização atual e a previsão de chegada! 🙏`;

    window.open(`https://wa.me/55${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  // Contatar cliente no WhatsApp
  const handleContactCliente = (order: Order) => {
    const rawPhone = order.deliveryDetails?.phone?.replace(/\D/g, '') || '';
    if (!rawPhone) {
      alert('Telefone do cliente não informado.');
      return;
    }
    const entregador = entregadores.find((e) => e.id === order.entregadorId);
    let msg = `Olá, *${order.clientName}*! Tudo bem? Aqui é do Balcão da Me Gusta Hambúrgueria.\n\n`;
    msg += `Estamos acompanhando a sua entrega do *Pedido #${padOrderId(order.id)}*.\n`;
    if (order.status === 'Saiu para Entrega') {
      msg += `🛵 Seu pedido está em rota com o entregador *${entregador ? entregador.name : 'da nossa equipe'}*.\n`;
      if (order.deliveryToken) {
        msg += `🔑 Seu código de segurança para confirmar ao receber é: *${order.deliveryToken}*\n`;
      }
    } else if (order.status === 'Finalizado') {
      msg += `✅ Consta em nosso sistema que seu pedido já foi ENTREGUE. Esperamos que tenha uma excelente experiência! 🍔🍟\n`;
    } else {
      msg += `Seu pedido está sendo preparado com todo carinho e logo sairá para entrega!\n`;
    }
    window.open(`https://wa.me/55${rawPhone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  // Compartilhar resumo do pedido
  const handleShareOrder = async (order: Order) => {
    const entregador = entregadores.find((e) => e.id === order.entregadorId);
    let msg = `*COMANDADA DE ENTREGA #${padOrderId(order.id)} — ME GUSTA HAMBÚRGUERIA*\n\n`;
    msg += `👤 *Cliente:* ${order.clientName}\n`;
    msg += `📞 *Telefone:* ${order.deliveryDetails?.phone || 'Não informado'}\n`;
    msg += `📍 *Endereço:* ${order.deliveryDetails?.address}, nº ${order.deliveryDetails?.number} - ${order.deliveryDetails?.neighborhood}\n`;
    if (order.deliveryDetails?.reference) msg += `📌 *Ref:* ${order.deliveryDetails.reference}\n`;
    msg += `🛵 *Entregador:* ${entregador ? entregador.name : 'A definir'}\n`;
    msg += `🔑 *Token:* ${order.deliveryToken || '---'}\n`;
    msg += `\n*ITENS DO PEDIDO:*\n`;
    order.items.forEach((item) => {
      msg += `• ${item.quantity}x ${item.name} (${formatCurrency(item.price * item.quantity)})\n`;
      if (item.addons && item.addons.length > 0) {
        item.addons.forEach((add) => {
          msg += `   + ${add.quantity}x ${add.name}\n`;
        });
      }
      if (item.notes) msg += `   Obs: ${item.notes}\n`;
    });
    msg += `\n💳 *Pagamento:* ${order.paymentMethod} (${order.paid ? 'PAGO' : 'PENDENTE'})\n`;
    msg += `💰 *TOTAL:* ${formatCurrency(order.total)}\n`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: `Pedido #${padOrderId(order.id)} - ${order.clientName}`,
          text: msg,
        });
        return;
      } catch (e) {
        // Fallback
      }
    }
    // Fallback: copiar texto para área de transferência
    try {
      await navigator.clipboard.writeText(msg);
      alert('Comanda copiada para a área de transferência com sucesso!');
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
    }
  };

  // Imprimir comanda de entrega
  const handlePrint = (order: Order) => {
    const html = generateOrderReceiptHtml(order);
    setPrintHtml(html);
    setPrintTitle(`Comanda #${padOrderId(order.id)} - ${order.clientName}`);
    setPrintOrderObj(order);
    setPrintModalOpen(true);
  };

  // Baixa manual no balcão
  const handleConfirmBaixa = (e: React.FormEvent) => {
    e.preventDefault();
    const { order, inputToken } = baixaModal;
    if (!order || !onUpdateOrders) return;

    if (order.deliveryToken && inputToken.trim() && inputToken.trim() !== order.deliveryToken) {
      setBaixaModal((prev) => ({ ...prev, error: 'Código de segurança incorreto.' }));
      return;
    }

    const nowTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const updated = {
      ...order,
      status: 'Finalizado' as const,
      paid: true,
      deliveredAt: nowTime,
    };

    onUpdateOrders(updated);
    setBaixaModal({ isOpen: false, order: null, inputToken: '', error: '' });
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-24">
      {/* Top Header Card */}
      <div className="bg-[#121212] border border-[#222] p-5 sm:p-7 rounded-3xl shadow-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2.5 bg-purple-950/60 border border-purple-800/80 rounded-2xl text-purple-400">
              <Bike className="w-6 h-6" />
            </span>
            <div>
              <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white italic">
                Monitor de Entregas do Balcão
              </h1>
              <p className="text-xs text-neutral-400 mt-0.5">
                Controle em tempo real: pedidos com entregadores, baixa automática via token e contato de urgência.
              </p>
            </div>
          </div>
        </div>

        {/* Turno Toggle & Quick Actions */}
        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          <button
            type="button"
            onClick={() => setOnlyCurrentShift((prev) => !prev)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-2 cursor-pointer ${
              onlyCurrentShift
                ? 'bg-purple-950/70 border-purple-800/80 text-purple-300 shadow-sm'
                : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
            }`}
            title="O turno diário reinicia às 06:00 horas da manhã"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{onlyCurrentShift ? 'Turno de Hoje (Desde 06:00)' : 'Todas as Entregas'}</span>
          </button>

          {onNavigateToBalcao && (
            <button
              onClick={onNavigateToBalcao}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-neutral-900 hover:bg-neutral-800 text-white border border-neutral-800 transition flex items-center gap-2 cursor-pointer"
            >
              Voltar à Esteira
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards / Metricas Rápidas */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div
          onClick={() => setStatusFilter('todos')}
          className={`p-4 rounded-2xl border transition cursor-pointer ${
            statusFilter === 'todos'
              ? 'bg-neutral-800 border-neutral-600 shadow-md'
              : 'bg-neutral-900/90 border-neutral-800 hover:border-neutral-700'
          }`}
        >
          <div className="flex items-center justify-between text-neutral-400 text-xs font-bold uppercase mb-1">
            <span>Total Delivery</span>
            <Bike className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-black text-white font-mono">{metrics.total}</div>
          <span className="text-[10px] text-neutral-500">Pedidos no turno</span>
        </div>

        <div
          onClick={() => setStatusFilter('pendentes')}
          className={`p-4 rounded-2xl border transition cursor-pointer ${
            statusFilter === 'pendentes'
              ? 'bg-purple-950/60 border-purple-600 shadow-md shadow-purple-950/40'
              : 'bg-neutral-900/90 border-neutral-800 hover:border-purple-900/50'
          }`}
        >
          <div className="flex items-center justify-between text-purple-400 text-xs font-bold uppercase mb-1">
            <span>Com Entregador</span>
            <span className="w-2.5 h-2.5 bg-purple-400 rounded-full animate-ping"></span>
          </div>
          <div className="text-2xl font-black text-purple-300 font-mono">{metrics.pendentes}</div>
          <span className="text-[10px] text-purple-400/80">Em rota na rua (pendentes)</span>
        </div>

        <div
          onClick={() => setStatusFilter('entregues')}
          className={`p-4 rounded-2xl border transition cursor-pointer ${
            statusFilter === 'entregues'
              ? 'bg-emerald-950/60 border-emerald-600 shadow-md shadow-emerald-950/40'
              : 'bg-neutral-900/90 border-neutral-800 hover:border-emerald-900/50'
          }`}
        >
          <div className="flex items-center justify-between text-emerald-400 text-xs font-bold uppercase mb-1">
            <span>Já Entregues</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-300 font-mono">{metrics.entregues}</div>
          <span className="text-[10px] text-emerald-400/80">Baixa confirmada via token</span>
        </div>

        <div
          onClick={() => setStatusFilter('aguardando')}
          className={`p-4 rounded-2xl border transition cursor-pointer ${
            statusFilter === 'aguardando'
              ? 'bg-amber-950/60 border-amber-600 shadow-md shadow-amber-950/40'
              : 'bg-neutral-900/90 border-neutral-800 hover:border-amber-900/50'
          }`}
        >
          <div className="flex items-center justify-between text-amber-400 text-xs font-bold uppercase mb-1">
            <span>Aguardando Saída</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black text-amber-300 font-mono">{metrics.aguardando}</div>
          <span className="text-[10px] text-amber-400/80">Na loja / Em preparo</span>
        </div>
      </div>

      {/* Alerta de Demora Geral */}
      {metrics.comDemora > 0 && (
        <div className="bg-red-950/40 border border-red-800/80 p-4 rounded-2xl flex items-center gap-3 text-red-200 shadow-lg animate-pulse">
          <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0" />
          <div className="text-xs">
            <strong className="font-black uppercase block text-red-400">
              Atenção: {metrics.comDemora} {metrics.comDemora === 1 ? 'pedido' : 'pedidos'} com mais de 30 minutos em rota!
            </strong>
            Você pode clicar no botão <strong>"Cobrar Entregador"</strong> diretamente no card do pedido abaixo para cobrar agilidade no WhatsApp.
          </div>
        </div>
      )}

      {/* Barra de Filtros e Busca */}
      <div className="bg-neutral-900/90 border border-neutral-800 p-4 rounded-2xl space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              placeholder="Buscar por cliente, endereço, bairro, telefone ou #pedido..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-purple-500 transition-colors"
            />
          </div>

          <select
            value={filterEntregador}
            onChange={(e) => setFilterEntregador(e.target.value)}
            className="bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-neutral-300 focus:outline-none focus:border-purple-500 transition-colors"
          >
            <option value="all">🛵 Todos os Entregadores</option>
            <option value="unassigned">⚠️ Sem Entregador Atribuído</option>
            {entregadores.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </div>

        {/* Status Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
          <button
            onClick={() => setStatusFilter('todos')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              statusFilter === 'todos'
                ? 'bg-neutral-700 text-white'
                : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
            }`}
          >
            Todas ({metrics.total})
          </button>
          <button
            onClick={() => setStatusFilter('pendentes')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              statusFilter === 'pendentes'
                ? 'bg-purple-600 text-white'
                : 'bg-neutral-950 text-purple-400 hover:text-white border border-neutral-800'
            }`}
          >
            <Bike className="w-3.5 h-3.5" /> Com Entregador ({metrics.pendentes})
          </button>
          <button
            onClick={() => setStatusFilter('entregues')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              statusFilter === 'entregues'
                ? 'bg-emerald-600 text-white'
                : 'bg-neutral-950 text-emerald-400 hover:text-white border border-neutral-800'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" /> Já Entregues ({metrics.entregues})
          </button>
          <button
            onClick={() => setStatusFilter('aguardando')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              statusFilter === 'aguardando'
                ? 'bg-amber-600 text-white'
                : 'bg-neutral-950 text-amber-400 hover:text-white border border-neutral-800'
            }`}
          >
            <Clock className="w-3.5 h-3.5" /> Na Hamburgueria ({metrics.aguardando})
          </button>
        </div>
      </div>

      {/* Lista de Pedidos de Entrega */}
      <div className="space-y-4">
        {filteredOrders.length === 0 ? (
          <div className="text-center py-14 bg-neutral-900/40 rounded-3xl border border-neutral-800/60 p-6 space-y-3">
            <Bike className="w-12 h-12 text-neutral-600 mx-auto opacity-40" />
            <h3 className="text-base font-bold text-neutral-300">Nenhuma entrega encontrada</h3>
            <p className="text-xs text-neutral-500 max-w-sm mx-auto">
              Não há pedidos de delivery correspondentes aos filtros selecionados para este turno.
            </p>
          </div>
        ) : (
          filteredOrders.map((order) => {
            const entregador = entregadores.find((e) => e.id === order.entregadorId);
            const isDelivered = order.status === 'Finalizado';
            const isOutForDelivery = order.status === 'Saiu para Entrega';
            const minutesInRoute = getMinutesInRoute(order);
            const isDelayed = isOutForDelivery && minutesInRoute >= 30;

            return (
              <div
                key={order.id}
                className={`rounded-2xl border transition shadow-lg overflow-hidden ${
                  isDelayed
                    ? 'bg-neutral-900 border-red-600/80 shadow-red-950/30'
                    : isOutForDelivery
                    ? 'bg-neutral-900 border-purple-800/80 shadow-purple-950/20'
                    : isDelivered
                    ? 'bg-neutral-900/90 border-emerald-900/60'
                    : 'bg-neutral-900/70 border-neutral-800'
                }`}
              >
                {/* Header do Card */}
                <div className="p-4 sm:p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border-b border-neutral-800/80 bg-neutral-950/40">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-black text-amber-400 bg-amber-950/50 border border-amber-900/60 px-2.5 py-1 rounded-xl">
                      #{padOrderId(order.id)}
                    </span>

                    {/* Status Badge */}
                    {isDelivered && (
                      <span className="bg-emerald-950/70 text-emerald-400 border border-emerald-800/70 text-xs font-black px-3 py-1 rounded-xl flex items-center gap-1.5 uppercase">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Entregue com Sucesso
                      </span>
                    )}

                    {isOutForDelivery && (
                      <span
                        className={`text-xs font-black px-3 py-1 rounded-xl flex items-center gap-1.5 uppercase border ${
                          isDelayed
                            ? 'bg-red-950/80 text-red-300 border-red-700 animate-pulse'
                            : 'bg-purple-950/70 text-purple-300 border-purple-800/70'
                        }`}
                      >
                        <Bike className="w-3.5 h-3.5" />
                        {isDelayed
                          ? `⚠️ DEMORA: ${minutesInRoute} min em rota`
                          : `Em Rota (${minutesInRoute > 0 ? `${minutesInRoute} min` : 'Recente'})`}
                      </span>
                    )}

                    {!isDelivered && !isOutForDelivery && (
                      <span className="bg-amber-950/50 text-amber-400 border border-amber-900/60 text-xs font-bold px-3 py-1 rounded-xl flex items-center gap-1.5 uppercase">
                        <Clock className="w-3.5 h-3.5" /> {order.status}
                      </span>
                    )}

                    {order.paid ? (
                      <span className="bg-emerald-950/40 text-emerald-400 text-[10px] font-bold px-2 py-0.5 rounded-lg border border-emerald-800/40 uppercase">
                        Pago
                      </span>
                    ) : (
                      <span className="bg-amber-950/40 text-amber-400 text-[10px] font-bold px-2 py-0.5 rounded-lg border border-amber-800/40 uppercase">
                        Pendente
                      </span>
                    )}
                  </div>

                  {/* Token & Horário */}
                  <div className="flex items-center gap-2 self-end md:self-auto">
                    {order.deliveryToken && (
                      <div className="bg-neutral-950 border border-purple-900/60 px-2.5 py-1 rounded-xl flex items-center gap-1.5 text-xs">
                        <ShieldCheck className="w-3.5 h-3.5 text-purple-400" />
                        <span className="text-[10px] uppercase font-bold text-neutral-400">Token:</span>
                        <span className="font-mono font-black text-purple-300 tracking-wider">
                          {order.deliveryToken}
                        </span>
                      </div>
                    )}
                    <span className="text-xs text-neutral-400 font-mono">{order.dateTime}</span>
                  </div>
                </div>

                {/* Conteúdo Central */}
                <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Dados do Cliente e Endereço */}
                  <div className="lg:col-span-5 space-y-2.5 border-b lg:border-b-0 lg:border-r border-neutral-800/80 pb-4 lg:pb-0 lg:pr-5">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-neutral-500 tracking-wider block">
                        Cliente / Destinatário
                      </span>
                      <h4 className="text-base sm:text-lg font-black text-white">{order.clientName}</h4>
                    </div>

                    <div className="flex items-start gap-2 text-xs text-neutral-300">
                      <MapPin className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-white">
                          {order.deliveryDetails?.address}, nº {order.deliveryDetails?.number}
                        </strong>
                        <div className="text-neutral-400 text-[11px]">
                          {order.deliveryDetails?.neighborhood}
                          {order.deliveryDetails?.reference && ` • Ref: ${order.deliveryDetails.reference}`}
                        </div>
                      </div>
                    </div>

                    {order.deliveryDetails?.phone && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleContactCliente(order)}
                          className="bg-emerald-950/70 hover:bg-emerald-900 text-emerald-300 border border-emerald-800/60 px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                          title="Enviar mensagem para o cliente no WhatsApp"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>WhatsApp Cliente ({order.deliveryDetails.phone})</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Dados do Entregador e Ação de Cobrança */}
                  <div className="lg:col-span-4 space-y-2.5 border-b lg:border-b-0 lg:border-r border-neutral-800/80 pb-4 lg:pb-0 lg:pr-5">
                    <span className="text-[10px] font-bold uppercase text-neutral-500 tracking-wider block">
                      Entregador Responsável
                    </span>

                    {entregador ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-purple-950 border border-purple-800/60 flex items-center justify-center text-sm">
                            🛵
                          </div>
                          <div>
                            <div className="text-sm font-black text-white">{entregador.name}</div>
                            <div className="text-xs text-neutral-400 font-mono">{entregador.phone || 'Sem telefone'}</div>
                          </div>
                        </div>

                        {/* Botão de Cobrança de Demora para Entregador */}
                        {isOutForDelivery && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => handleContactEntregadorDemora(order, entregador)}
                              className={`w-full py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-2 cursor-pointer shadow-md ${
                                isDelayed
                                  ? 'bg-red-600 hover:bg-red-500 text-white shadow-red-950/50 animate-pulse'
                                  : 'bg-purple-600 hover:bg-purple-500 text-white shadow-purple-950/40'
                              }`}
                              title="Cobrar entrega e solicitar posição do entregador no WhatsApp"
                            >
                              <MessageSquare className="w-4 h-4" />
                              <span>Cobrar Entregador no WhatsApp</span>
                            </button>
                          </div>
                        )}

                        {isDelivered && (
                          <div className="bg-emerald-950/40 border border-emerald-900/60 p-2 rounded-xl text-[11px] text-emerald-300 flex items-center gap-1.5">
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Entrega finalizada com baixa de token.</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-xl space-y-1.5">
                        <div className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4" /> Sem entregador atribuído
                        </div>
                        <div className="text-[11px] text-neutral-400">
                          Atribua um entregador na Esteira do Balcão para despachar o pedido.
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Resumo Financeiro & Ações de Comanda */}
                  <div className="lg:col-span-3 flex flex-col justify-between space-y-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-neutral-500 tracking-wider block">
                        Valor & Pagamento
                      </span>
                      <div className="text-lg font-black text-white font-mono">{formatCurrency(order.total)}</div>
                      <div className="text-xs text-neutral-400 font-medium">
                        {order.paymentMethod}
                        {order.deliveryDetails?.deliveryFee
                          ? ` (Taxa: ${formatCurrency(order.deliveryDetails.deliveryFee)})`
                          : ''}
                      </div>
                      <div className="text-[11px] text-neutral-500 mt-1">
                        {order.items.length} {order.items.length === 1 ? 'item' : 'itens'}:{' '}
                        {order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                      </div>
                    </div>

                    {/* Botões de Ação */}
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-neutral-800">
                      <button
                        type="button"
                        onClick={() => setViewingOrder(order)}
                        className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold py-2 px-2.5 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                        title="Ver comanda completa"
                      >
                        <Eye className="w-3.5 h-3.5 text-neutral-400" />
                        <span>Ver Comanda</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleShareOrder(order)}
                        className="bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white p-2 rounded-xl transition cursor-pointer"
                        title="Compartilhar comanda"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePrint(order)}
                        className="bg-neutral-800 hover:bg-neutral-700 text-amber-400 p-2 rounded-xl transition cursor-pointer"
                        title="Imprimir comanda"
                      >
                        <Printer className="w-4 h-4" />
                      </button>

                      {/* Dar Baixa Manual se estiver em rota */}
                      {isOutForDelivery && onUpdateOrders && (
                        <button
                          type="button"
                          onClick={() =>
                            setBaixaModal({
                              isOpen: true,
                              order,
                              inputToken: '',
                              error: '',
                            })
                          }
                          className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs py-2 px-3 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-emerald-950/40"
                          title="Dar baixa manual pelo balcão"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Dar Baixa no Balcão</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal de Baixa Manual no Balcão */}
      {baixaModal.isOpen && baixaModal.order && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#121212] border border-neutral-800 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="bg-emerald-950/40 p-5 border-b border-emerald-900/40 flex justify-between items-center">
              <div>
                <h3 className="text-base font-black text-white uppercase italic flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" /> Dar Baixa na Entrega
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Pedido #{padOrderId(baixaModal.order.id)} • {baixaModal.order.clientName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBaixaModal({ isOpen: false, order: null, inputToken: '', error: '' })}
                className="text-neutral-500 hover:text-white p-1 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmBaixa} className="p-5 space-y-4">
              <div className="bg-neutral-900/90 border border-neutral-800 p-3.5 rounded-xl text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-neutral-400">Total a Pagar:</span>
                  <strong className="text-white font-mono">{formatCurrency(baixaModal.order.total)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-400">Forma de Pagamento:</span>
                  <strong className="text-white">{baixaModal.order.paymentMethod}</strong>
                </div>
                {baixaModal.order.deliveryToken && (
                  <div className="flex justify-between pt-1 border-t border-neutral-800 text-purple-300 font-bold">
                    <span>Token do Pedido:</span>
                    <span className="font-mono">{baixaModal.order.deliveryToken}</span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-300 uppercase mb-1">
                  Confirmação do Token de Segurança (Opcional):
                </label>
                <input
                  type="text"
                  placeholder={baixaModal.order.deliveryToken || 'Ex: 1234'}
                  value={baixaModal.inputToken}
                  onChange={(e) =>
                    setBaixaModal((prev) => ({ ...prev, inputToken: e.target.value, error: '' }))
                  }
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2.5 text-white font-mono text-center tracking-widest text-lg focus:border-emerald-500 focus:outline-none"
                />
                {baixaModal.error && (
                  <p className="text-xs text-red-400 font-bold mt-1.5">{baixaModal.error}</p>
                )}
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setBaixaModal({ isOpen: false, order: null, inputToken: '', error: '' })}
                  className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white font-bold py-3 rounded-xl uppercase text-xs transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-black py-3 rounded-xl uppercase text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-950/40"
                >
                  <Check className="w-4 h-4" /> Confirmar Entrega
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Visualização da Comanda */}
      {viewingOrder && (
        <ViewOrderModal order={viewingOrder} onClose={() => setViewingOrder(null)} />
      )}

      {/* Modal de Impressão */}
      <PrintReceiptModal
        isOpen={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        title={printTitle}
        htmlContent={printHtml}
        order={printOrderObj}
      />
    </div>
  );
};
