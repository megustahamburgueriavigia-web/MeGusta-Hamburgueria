import {customerNote} from '../../lib/itemNotes'
import React, { useState, useMemo } from 'react';
import { Order, PaymentMethod, PixConfig } from '../../types';
import {
  formatCurrency,
  padOrderId,
  generateOrderReceiptHtml,
} from '../../lib/printer';
import {
  ShoppingBag,
  DollarSign,
  Calendar,
  Search,
  Filter,
  Printer,
  Eye,
  MessageSquare,
  CheckCircle2,
  Clock,
  Bike,
  Store,
  Armchair,
  CheckCheck,
  AlertTriangle,
  Receipt,
  FileSpreadsheet,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface PedidosRecebidosPanelProps {
  onOpenTable: (number:string)=>void;
  orders: Order[];
  pixConfig?: PixConfig | null;
  onUpdateOrders?: (orders: Order | Order[]) => void;
  onPrintOrder?: (order: Order) => void;
  onSelectOrderDetails?: (order: Order) => void;
}

export const PedidosRecebidosPanel: React.FC<PedidosRecebidosPanelProps> = ({
  orders,
  onOpenTable,
  pixConfig,
  onUpdateOrders,
  onPrintOrder,
  onSelectOrderDetails,
}) => {
  const getTodayDateStr = () => {
    return new Date().toLocaleDateString('pt-BR');
  };

  const [dateFilter, setDateFilter] = useState<string>(getTodayDateStr());
  const [filterAllDates, setFilterAllDates] = useState<boolean>(false);
  const [originFilter, setOriginFilter] = useState<'todos' | 'delivery' | 'balcao' | 'mesas'>('todos');
  const [paymentFilter, setPaymentFilter] = useState<'todos' | 'PIX' | 'Dinheiro' | 'Cartão'>('todos');
  const [paidStatusFilter, setPaidStatusFilter] = useState<'todos' | 'pagos' | 'pendentes'>('todos');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Control expanded/minimized state of order cards (minimized by default for clean view)
  const [expandedOrderIds, setExpandedOrderIds] = useState<Set<number>>(new Set());

  const toggleExpandOrder = (orderId: number) => {
    setExpandedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
      }
      return next;
    });
  };

  const handleExpandAll = () => {
    setExpandedOrderIds(new Set(filteredOrders.map((o) => o.id)));
  };

  const handleCollapseAll = () => {
    setExpandedOrderIds(new Set());
  };

  // Normalize order date
  const getOrderDateOnly = (order: Order): string => {
    if (!order.dateTime) return '';
    if (order.dateTime.includes(' — ')) {
      return order.dateTime.split(' — ')[0].trim();
    }
    if (order.dateTime.includes(' ')) {
      return order.dateTime.split(' ')[0].trim();
    }
    return order.dateTime;
  };

  // Preserve completed sales when a paid ticket is later archived.
  function included(o: Order) {
    return !o.isRefunded && o.status !== 'Cancelado' &&
      (o.status !== 'Arquivado' || (!!o.finalizedAt && !!o.paid));
  }

  // Filter orders based on selected criteria
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (!included(order)) return false;

      // Date filter
      if (!filterAllDates && dateFilter) {
        const orderDate = getOrderDateOnly(order);
        if (orderDate && orderDate !== dateFilter) {
          return false;
        }
      }

      // Origin filter
      if (originFilter === 'delivery' && order.origin !== 'Delivery') return false;
      if (originFilter === 'balcao' && (order.origin === 'Delivery' || order.origin.toLowerCase().includes('mesa'))) return false;
      if (originFilter === 'mesas' && !order.origin.toLowerCase().includes('mesa')) return false;

      // Payment Method filter
      if (paymentFilter !== 'todos') {
        if (paymentFilter === 'Cartão') {
          if (!order.paymentMethod?.toLowerCase().includes('cart')) return false;
        } else if (order.paymentMethod !== paymentFilter) {
          return false;
        }
      }

      // Paid status filter
      if (paidStatusFilter === 'pagos' && !order.paid) return false;
      if (paidStatusFilter === 'pendentes' && order.paid) return false;

      // Search term
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchesClient = order.clientName?.toLowerCase().includes(term);
        const matchesId = order.id.toString().includes(term);
        const matchesProtocol = order.protocol?.toLowerCase().includes(term);
        const matchesPhone = order.deliveryDetails?.phone?.includes(term);
        const matchesOrigin = order.origin?.toLowerCase().includes(term);
        const matchesItem = order.items?.some((i) => i.name.toLowerCase().includes(term));
        if (!matchesClient && !matchesId && !matchesProtocol && !matchesPhone && !matchesOrigin && !matchesItem) {
          return false;
        }
      }

      return true;
    });
  }, [orders, dateFilter, filterAllDates, originFilter, paymentFilter, paidStatusFilter, searchTerm]);

  // Calculations for Caixa Reconciliation (Conferência de Caixa)
  const stats = useMemo(() => {
    // Only compute stats on current filtered date orders (or all if selected)
    const baseList = orders.filter((o) => {
      if (!included(o)) return false;
      if (!filterAllDates && dateFilter) {
        return getOrderDateOnly(o) === dateFilter;
      }
      return true;
    });

    let totalAmount = 0;
    let totalCount = baseList.length;

    let deliveryCount = 0;
    let deliveryTotal = 0;

    let balcaoCount = 0;
    let balcaoTotal = 0;

    let mesasCount = 0;
    let mesasTotal = 0;

    let pixTotal = 0;
    let pixCount = 0;

    let dinheiroTotal = 0;
    let dinheiroCount = 0;

    let cartaoTotal = 0;
    let cartaoCount = 0;

    let paidTotal = 0;
    let pendingTotal = 0;

    baseList.forEach((order) => {
      const val = order.total || 0;
      totalAmount += val;

      if (order.paid) {
        paidTotal += val;
      } else {
        pendingTotal += val;
      }

      // Origin
      if (order.origin === 'Delivery') {
        deliveryCount++;
        deliveryTotal += val;
      } else if (order.origin.toLowerCase().includes('mesa')) {
        mesasCount++;
        mesasTotal += val;
      } else {
        balcaoCount++;
        balcaoTotal += val;
      }

      if (!order.paid) return;
      const method = (order.paymentMethod || '').toLowerCase();
      if (method === 'pix') {
        pixCount++;
        pixTotal += val;
      } else if (method === 'dinheiro') {
        dinheiroCount++;
        dinheiroTotal += val;
      } else if (method.includes('cart')) {
        cartaoCount++;
        cartaoTotal += val;
      }
    });

    return {
      totalAmount,
      totalCount,
      deliveryCount,
      deliveryTotal,
      balcaoCount,
      balcaoTotal,
      mesasCount,
      mesasTotal,
      pixTotal,
      pixCount,
      dinheiroTotal,
      dinheiroCount,
      cartaoTotal,
      cartaoCount,
      paidTotal,
      pendingTotal,
    };
  }, [orders, dateFilter, filterAllDates]);

  // Toggle paid status
  const handleTogglePaid = (order: Order) => {
    if(order.origin.startsWith('Mesa ')) return onOpenTable(order.origin.slice(5));
    if (!onUpdateOrders) return;
    onUpdateOrders({
      ...order,
      paid: !order.paid,
    });
  };

  // Print Daily Cash Closing Summary
  const handlePrintDailyClosingReport = () => {
    const reportHtml = `
      <div style="font-family: monospace; font-size: 12px; max-width: 300px; margin: 0 auto; color: #000; line-height: 1.4;">
        <div style="text-align: center; border-bottom: 2px dashed #000; padding-bottom: 8px; margin-bottom: 8px;">
          <h2 style="margin: 0; font-size: 16px; font-weight: 900; text-transform: uppercase;">ME GUSTA HAMBURGUERIA</h2>
          <p style="margin: 2px 0 0; font-size: 11px;">CONFERÊNCIA DE PEDIDOS & CAIXA</p>
          <p style="margin: 2px 0 0; font-size: 10px;">Data: ${filterAllDates ? 'Todas as Datas' : dateFilter} | Emissão: ${new Date().toLocaleTimeString('pt-BR')}</p>
        </div>

        <div style="margin-bottom: 8px; padding-bottom: 6px; border-bottom: 1px dashed #000;">
          <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 13px;">
            <span>TOTAL GERAL:</span>
            <span>${formatCurrency(stats.totalAmount)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 11px; margin-top: 2px;">
            <span>TOTAL DE PEDIDOS:</span>
            <span>${stats.totalCount} pedido(s)</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 11px;">
            <span>TOTAL CONFIRMADO PAGO:</span>
            <span>${formatCurrency(stats.paidTotal)}</span>
          </div>
          ${stats.pendingTotal > 0 ? `
          <div style="display: flex; justify-content: space-between; font-size: 11px; color: #c00;">
            <span>TOTAL A RECEBER:</span>
            <span>${formatCurrency(stats.pendingTotal)}</span>
          </div>` : ''}
        </div>

        <div style="margin-bottom: 8px; padding-bottom: 6px; border-bottom: 1px dashed #000;">
          <div style="font-weight: bold; margin-bottom: 4px; font-size: 11px;">RESUMO POR ORIGEM:</div>
          <div style="display: flex; justify-content: space-between;">
            <span>🛵 DELIVERY (${stats.deliveryCount}):</span>
            <span>${formatCurrency(stats.deliveryTotal)}</span>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span>🏪 BALCÃO (${stats.balcaoCount}):</span>
            <span>${formatCurrency(stats.balcaoTotal)}</span>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span>🍽️ MESAS (${stats.mesasCount}):</span>
            <span>${formatCurrency(stats.mesasTotal)}</span>
          </div>
        </div>

        <div style="margin-bottom: 8px; padding-bottom: 6px; border-bottom: 1px dashed #000;">
          <div style="font-weight: bold; margin-bottom: 4px; font-size: 11px;">POR FORMA DE PAGAMENTO:</div>
          <div style="display: flex; justify-content: space-between;">
            <span>⚡ PIX (${stats.pixCount}):</span>
            <span>${formatCurrency(stats.pixTotal)}</span>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span>💵 DINHEIRO (${stats.dinheiroCount}):</span>
            <span>${formatCurrency(stats.dinheiroTotal)}</span>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span>💳 CARTÃO (${stats.cartaoCount}):</span>
            <span>${formatCurrency(stats.cartaoTotal)}</span>
          </div>
        </div>

        <div style="text-align: center; margin-top: 12px; font-size: 10px;">
          --- Fim da Conferência ---
        </div>
      </div>
    `;

    const printWin = window.open('', '', 'width=400,height=600');
    if (printWin) {
      printWin.document.write(`
        <html>
          <head>
            <title>Conferência de Caixa - ${dateFilter}</title>
            <style>
              body { margin: 0; padding: 10px; font-family: monospace; }
              @media print { body { padding: 0; } }
            </style>
          </head>
          <body>
            ${reportHtml}
            <script>
              window.onload = function() {
                window.print();
                setTimeout(function() { window.close(); }, 500);
              };
            </script>
          </body>
        </html>
      `);
      printWin.document.close();
    }
  };

  const handleWhatsAppContact = (order: Order) => {
    const rawPhone = order.deliveryDetails?.phone || order.clientPhone;
    if (!rawPhone) return;
    const cleanPhone = rawPhone.replace(/\D/g, '');
    const phoneWithDDI = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;
    const text = encodeURIComponent(
      `Olá, ${order.clientName}! 👋 Aqui é do Me Gusta Hamburgueria sobre o seu pedido #${padOrderId(order.id)}.`
    );
    window.open(`https://wa.me/${phoneWithDDI}?text=${text}`, '_blank');
  };

  return (
    <div className="space-y-6">
      {/* 1. Header & Quick Controls */}
      <div className="bg-[#121212] border border-[#222] p-5 sm:p-6 rounded-3xl shadow-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-red-600/20 border border-red-500/30 flex items-center justify-center text-red-500 shadow-inner">
              <Receipt className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white italic">
                Pedidos Recebidos
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Controle integral de todos os pedidos recebidos (Delivery, Balcão e Mesas) para conferência e fechamento de caixa.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full md:w-auto">
          {/* Seletor de Data */}
          <div className="flex items-center bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 text-xs">
            <Calendar className="w-3.5 h-3.5 text-amber-400 mr-2 shrink-0" />
            <input
              type="text"
              value={filterAllDates ? 'Todas as Datas' : dateFilter}
              onChange={(e) => {
                setFilterAllDates(false);
                setDateFilter(e.target.value);
              }}
              placeholder="DD/MM/AAAA"
              className="bg-transparent text-white font-mono font-bold text-xs focus:outline-none w-24"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setFilterAllDates(false);
              setDateFilter(getTodayDateStr());
            }}
            className={`px-3 py-2 rounded-xl text-xs font-black uppercase transition cursor-pointer border ${
              !filterAllDates && dateFilter === getTodayDateStr()
                ? 'bg-amber-500 text-black border-amber-400 shadow-md'
                : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border-neutral-800'
            }`}
          >
            Hoje
          </button>

          <button
            type="button"
            onClick={() => setFilterAllDates(!filterAllDates)}
            className={`px-3 py-2 rounded-xl text-xs font-black uppercase transition cursor-pointer border ${
              filterAllDates
                ? 'bg-amber-500 text-black border-amber-400 shadow-md'
                : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border-neutral-800'
            }`}
          >
            Todas
          </button>

          <button
            type="button"
            onClick={handlePrintDailyClosingReport}
            className="bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center gap-1.5 shadow-lg shadow-red-950/40 cursor-pointer border border-red-500/50"
            title="Imprimir Relatório de Fechamento do Caixa do Dia"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir Caixa</span>
          </button>
        </div>
      </div>

      {/* 2. Resumo de Caixa & Faturamento do Dia (Conferência de Caixa) */}
      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Total Geral */}
        <div className="bg-gradient-to-br from-neutral-900 via-neutral-900 to-neutral-950 border border-neutral-800 p-4 rounded-2xl shadow-xl space-y-1">
          <div className="flex justify-between items-center text-neutral-400 text-[10px] font-black uppercase tracking-wider">
            <span>Total Recebido</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-xl sm:text-2xl font-black text-emerald-400 font-mono tracking-tight">
            {formatCurrency(stats.totalAmount)}
          </p>
          <p className="text-[10px] text-neutral-500 font-bold">
            {stats.totalCount} pedido(s) registrado(s)
          </p>
        </div>

        {/* Card 2: Delivery */}
        <div className="bg-neutral-900/90 border border-neutral-800 p-4 rounded-2xl shadow-xl space-y-1">
          <div className="flex justify-between items-center text-neutral-400 text-[10px] font-black uppercase tracking-wider">
            <span>🛵 Delivery</span>
            <span className="bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded text-[9px] font-black">
              {stats.deliveryCount} un
            </span>
          </div>
          <p className="text-lg sm:text-xl font-black text-white font-mono">
            {formatCurrency(stats.deliveryTotal)}
          </p>
          <p className="text-[10px] text-neutral-500 font-bold">
            Entregas a domicílio
          </p>
        </div>

        {/* Card 3: Balcão */}
        <div className="bg-neutral-900/90 border border-neutral-800 p-4 rounded-2xl shadow-xl space-y-1">
          <div className="flex justify-between items-center text-neutral-400 text-[10px] font-black uppercase tracking-wider">
            <span>🏪 Balcão</span>
            <span className="bg-sky-500/20 text-sky-400 px-1.5 py-0.5 rounded text-[9px] font-black">
              {stats.balcaoCount} un
            </span>
          </div>
          <p className="text-lg sm:text-xl font-black text-white font-mono">
            {formatCurrency(stats.balcaoTotal)}
          </p>
          <p className="text-[10px] text-neutral-500 font-bold">
            Retiradas presenciais
          </p>
        </div>

        {/* Card 4: Mesas */}
        <div className="bg-neutral-900/90 border border-neutral-800 p-4 rounded-2xl shadow-xl space-y-1">
          <div className="flex justify-between items-center text-neutral-400 text-[10px] font-black uppercase tracking-wider">
            <span>🍽️ Mesas</span>
            <span className="bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded text-[9px] font-black">
              {stats.mesasCount} un
            </span>
          </div>
          <p className="text-lg sm:text-xl font-black text-amber-400 font-mono">
            {formatCurrency(stats.mesasTotal)}
          </p>
          <p className="text-[10px] text-neutral-500 font-bold">
            Consumo no salão
          </p>
        </div>
      </div>

      {/* 3. Breakdown por Meios de Pagamento (Conferência Rápida) */}
      <div className="bg-[#141414] border border-[#262626] p-4 rounded-2xl shadow-lg">
        <div className="flex items-center justify-between mb-3 border-b border-neutral-800 pb-2">
          <span className="text-xs font-black uppercase tracking-wider text-neutral-300 flex items-center gap-1.5">
            <Receipt className="w-3.5 h-3.5 text-amber-400" />
            Fechamento por Meio de Pagamento ({filterAllDates ? 'Geral' : dateFilter}):
          </span>
          <span className="text-[10px] text-neutral-500">
            Conferência de gaveta e extratos
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          {/* PIX */}
          <div className="bg-neutral-900/80 border border-neutral-800/80 p-3 rounded-xl flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
                ⚡ PIX ({stats.pixCount})
              </span>
              <strong className="text-sm font-black text-cyan-400 font-mono">
                {formatCurrency(stats.pixTotal)}
              </strong>
            </div>
            <span className="text-[10px] bg-cyan-950/60 text-cyan-300 border border-cyan-800/40 px-2 py-0.5 rounded-lg font-bold">
              Conta
            </span>
          </div>

          {/* Dinheiro */}
          <div className="bg-neutral-900/80 border border-neutral-800/80 p-3 rounded-xl flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
                💵 Dinheiro Espécie ({stats.dinheiroCount})
              </span>
              <strong className="text-sm font-black text-emerald-400 font-mono">
                {formatCurrency(stats.dinheiroTotal)}
              </strong>
            </div>
            <span className="text-[10px] bg-emerald-950/60 text-emerald-300 border border-emerald-800/40 px-2 py-0.5 rounded-lg font-bold">
              Gaveta
            </span>
          </div>

          {/* Cartão */}
          <div className="bg-neutral-900/80 border border-neutral-800/80 p-3 rounded-xl flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
                💳 Cartão Crédito/Débito ({stats.cartaoCount})
              </span>
              <strong className="text-sm font-black text-amber-400 font-mono">
                {formatCurrency(stats.cartaoTotal)}
              </strong>
            </div>
            <span className="text-[10px] bg-amber-950/60 text-amber-300 border border-amber-800/40 px-2 py-0.5 rounded-lg font-bold">
              Maquininha
            </span>
          </div>
        </div>
      </div>

      {/* 4. Barra de Filtros e Busca */}
      <div className="bg-[#121212] border border-[#222] p-4 rounded-2xl shadow-xl space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Campo de Busca */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por cliente, nº do pedido, telefone ou produto..."
              className="w-full bg-neutral-900 border border-neutral-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-red-500 transition"
            />
          </div>

          {/* Filtro de Origem */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
            <button
              type="button"
              onClick={() => setOriginFilter('todos')}
              className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer border ${
                originFilter === 'todos'
                  ? 'bg-red-600 text-white border-red-500 shadow'
                  : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
              }`}
            >
              Todas Origens
            </button>
            <button
              type="button"
              onClick={() => setOriginFilter('delivery')}
              className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer border ${
                originFilter === 'delivery'
                  ? 'bg-red-600 text-white border-red-500 shadow'
                  : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
              }`}
            >
              🛵 Delivery
            </button>
            <button
              type="button"
              onClick={() => setOriginFilter('balcao')}
              className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer border ${
                originFilter === 'balcao'
                  ? 'bg-red-600 text-white border-red-500 shadow'
                  : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
              }`}
            >
              🏪 Balcão
            </button>
            <button
              type="button"
              onClick={() => setOriginFilter('mesas')}
              className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer border ${
                originFilter === 'mesas'
                  ? 'bg-red-600 text-white border-red-500 shadow'
                  : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
              }`}
            >
              🍽️ Mesas
            </button>
          </div>
        </div>

        {/* Linha secundária de filtros */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-neutral-800/80">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-bold uppercase text-neutral-500">Pagamento:</span>
            {(['todos', 'PIX', 'Dinheiro', 'Cartão'] as const).map((method) => (
              <button
                key={method}
                type="button"
                onClick={() => setPaymentFilter(method)}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition cursor-pointer border ${
                  paymentFilter === method
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                    : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                }`}
              >
                {method === 'todos' ? 'Todos Meios' : method}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-bold uppercase text-neutral-500">Status Pgto:</span>
            {(['todos', 'pagos', 'pendentes'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setPaidStatusFilter(st)}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition cursor-pointer border ${
                  paidStatusFilter === st
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                    : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                }`}
              >
                {st === 'todos' ? 'Todos' : st === 'pagos' ? '✓ Pagos' : '⏳ Pendentes'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 5. Tabela / Lista Detalhada de Pedidos Recebidos */}
      <div className="bg-[#121212] border border-[#222] rounded-3xl p-4 sm:p-6 shadow-2xl space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-neutral-800 pb-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-xs font-black uppercase tracking-wider text-neutral-300 flex items-center gap-2">
              <span>📋</span>
              <span>Lista de Pedidos ({filteredOrders.length})</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCollapseAll}
                className="text-[10px] uppercase font-bold text-neutral-400 hover:text-white px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-800 hover:border-neutral-700 transition cursor-pointer"
                title="Recolher todas as comandas"
              >
                ▴ Recolher Todas
              </button>
              <button
                type="button"
                onClick={handleExpandAll}
                className="text-[10px] uppercase font-bold text-amber-400 hover:text-amber-300 px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-800 hover:border-amber-500/40 transition cursor-pointer"
                title="Expandir todas as comandas"
              >
                ▾ Expandir Todas
              </button>
            </div>
          </div>
          <span className="text-xs font-mono font-bold text-amber-400">
            Subtotal Listado: {formatCurrency(filteredOrders.reduce((sum, o) => sum + (o.total || 0), 0))}
          </span>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="py-16 text-center text-neutral-500 space-y-2">
            <Clock className="w-8 h-8 mx-auto opacity-40 text-neutral-600" />
            <p className="text-sm font-bold text-neutral-400">
              Nenhum pedido encontrado para os filtros selecionados.
            </p>
            <p className="text-xs text-neutral-600">
              Verifique a data selecionada ou limpe os filtros de busca.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredOrders.map((order) => {
              const isDelivery = order.origin === 'Delivery';
              const isMesa = order.origin.toLowerCase().includes('mesa');
              const itemCount = order.items?.reduce((acc, i) => acc + i.quantity, 0) || 0;
              const isExpanded = expandedOrderIds.has(order.id);

              return (
                <div
                  key={order.id}
                  className={`bg-[#171717] hover:bg-[#1b1b1b] border rounded-2xl transition duration-150 shadow-md ${
                    isExpanded ? 'border-amber-500/30 p-4 space-y-3' : 'border-neutral-800 hover:border-neutral-700 p-3'
                  }`}
                >
                  {/* Minimized or Expanded Card Header */}
                  <div
                    onClick={() => toggleExpandOrder(order.id)}
                    className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 cursor-pointer select-none"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xl bg-neutral-900 border border-neutral-700 text-white font-black text-xs font-mono shadow-sm">
                        #{padOrderId(order.id)}
                      </span>

                      {/* Origem Badge */}
                      <span
                        className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-xl border flex items-center gap-1 ${
                          isDelivery
                            ? 'bg-red-500/20 text-red-400 border-red-500/40'
                            : isMesa
                            ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                            : 'bg-sky-500/20 text-sky-400 border-sky-500/40'
                        }`}
                      >
                        {isDelivery ? '🛵 Delivery' : isMesa ? `🍽️ ${order.origin}` : '🏪 Balcão'}
                      </span>

                      {/* Status do Pedido na Esteira */}
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg bg-neutral-900 text-neutral-300 border border-neutral-800">
                        {order.status}
                      </span>

                      {/* Status de Pagamento (Clicável para alternar no caixa) */}
                      <button
                        disabled={order.origin.startsWith('Mesa ') && ['Finalizado','Cancelado','Arquivado'].includes(order.status)}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTogglePaid(order);
                        }}
                        className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-lg border transition cursor-pointer ${
                          order.paid
                            ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/30'
                            : 'bg-red-500/20 text-red-400 border-red-500/40 hover:bg-red-500/30'
                        }`}
                        title={order.origin.startsWith('Mesa ') ? 'Ver conta da mesa' : 'Clique para alternar status de pagamento'}
                      >
                        {order.paid ? '✓ Pago' : '⏳ Pendente'}
                      </button>

                      {/* Nome do Cliente */}
                      <span className="text-xs font-bold text-white uppercase truncate max-w-[150px] sm:max-w-[200px]">
                        👤 {order.clientName || 'Cliente sem nome'}
                      </span>

                      {/* Resumo rápido se minimizado */}
                      {!isExpanded && (
                        <span className="text-[11px] text-neutral-400 font-medium">
                          • {itemCount} {itemCount === 1 ? 'item' : 'itens'}
                        </span>
                      )}

                      {isExpanded && (
                        <span className="text-[11px] text-neutral-500 font-mono">
                          {order.dateTime}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto">
                      <div className="text-left sm:text-right">
                        <span className="text-sm sm:text-base font-black text-emerald-400 font-mono">
                          {formatCurrency(order.total)}
                        </span>
                        <span className="text-[10px] text-neutral-400 block">
                          {order.paymentMethod}
                          {isExpanded && order.amountReceived ? ` (Troco p/ ${formatCurrency(order.amountReceived)})` : ''}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPrintOrder && onPrintOrder(order);
                          }}
                          className="bg-neutral-800 hover:bg-neutral-700 text-amber-400 hover:text-amber-300 p-1.5 rounded-xl text-xs cursor-pointer border border-neutral-700"
                          title="Imprimir Comanda"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-neutral-400 hover:text-white px-2 py-1 rounded-lg bg-neutral-900 border border-neutral-800">
                          <span>{isExpanded ? 'Recolher' : 'Expandir'}</span>
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5 text-amber-400" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Content: Details, Items, Actions */}
                  {isExpanded && (
                    <>
                      {/* Middle Row: Cliente, Telefone, Endereço */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs pt-2 border-t border-neutral-800/60">
                        <div>
                          <div className="flex items-center gap-2">
                            <strong className="text-white font-bold uppercase">
                              👤 {order.clientName || 'Cliente sem nome'}
                            </strong>
                            {order.deliveryDetails?.phone && (
                              <span className="text-[11px] text-neutral-400 font-mono">
                                📞 {order.deliveryDetails.phone}
                              </span>
                            )}
                          </div>

                          {isDelivery && order.deliveryDetails?.address && (
                            <p className="text-[11px] text-neutral-400 mt-1">
                              📍 {order.deliveryDetails.address}, nº {order.deliveryDetails.number || 'S/N'} • {order.deliveryDetails.neighborhood}
                              {order.deliveryDetails.reference && ` (Ref: ${order.deliveryDetails.reference})`}
                            </p>
                          )}

                          {isMesa && order.subComandaCode && (
                            <p className="text-[11px] text-amber-300 mt-0.5">
                              Comanda vinculada: <strong>{order.subComandaCode}</strong>
                            </p>
                          )}
                        </div>

                        {/* Resumo dos Itens */}
                        <div className="bg-neutral-900/80 p-2.5 rounded-xl border border-neutral-800 text-[11px] space-y-1">
                          <div className="flex justify-between items-center text-neutral-400 font-bold uppercase text-[10px]">
                            <span>Itens do Pedido ({itemCount}):</span>
                            <span className="text-neutral-500">Qtde</span>
                          </div>
                          <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                            {order.items?.map((it, idx) => (
                              <div key={idx} className="flex justify-between text-neutral-300">
                                <span className="min-w-0 break-words pr-2">
                                  {it.quantity}x {it.name}
                                  {customerNote(it) && <small className="block text-amber-300">Obs: {it.notes}</small>}
                                  {it.comboDetails && (
                                    <span className="text-[9px] text-amber-300 block pl-3">
                                      🍟 Batata • {it.comboDetails.drinkName}
                                    </span>
                                  )}
                                  {it.addons && it.addons.length > 0 && (
                                    <span className="text-[9px] text-neutral-400 block pl-3">
                                      + {it.addons.map((a) => `${a.quantity}x ${a.name}`).join(', ')}
                                    </span>
                                  )}
                                </span>
                                <span className="text-neutral-400 font-mono shrink-0">
                                  {formatCurrency(it.price * it.quantity)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Bottom Row: Ações Rápidas */}
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-800/60">
                        <div className="flex items-center gap-2">
                          {order.deliveryDetails?.phone && (
                            <button
                              type="button"
                              onClick={() => handleWhatsAppContact(order)}
                              className="bg-emerald-600/90 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-xl text-xs font-black uppercase transition flex items-center gap-1.5 cursor-pointer shadow-md shadow-emerald-950/40"
                              title="Falar com o cliente no WhatsApp"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onPrintOrder && onPrintOrder(order)}
                            className="bg-neutral-800 hover:bg-neutral-700 text-amber-400 hover:text-amber-300 px-3 py-1.5 rounded-xl text-xs font-black uppercase transition flex items-center gap-1.5 cursor-pointer border border-neutral-700"
                            title="Reimprimir Comanda"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Imprimir Comanda</span>
                          </button>
                        </div>

                        {onSelectOrderDetails && (
                          <button
                            type="button"
                            onClick={() => onSelectOrderDetails(order)}
                            className="text-neutral-400 hover:text-white text-xs font-bold uppercase transition flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Ver Detalhes</span>
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
