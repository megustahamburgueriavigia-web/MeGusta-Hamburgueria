import {acceptOrder} from '../../lib/orderAcceptance';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Category, Order, OrderStatus, Product, PixConfig, Entregador, Table, PaymentMethod } from '../../types';
import {
  LayoutDashboard,
  Plus,
  Armchair,
  Printer,
  CheckCircle2,
  Clock,
  CheckCheck,
  Send,
  Eye,
  X,
  Volume2,
  Trash2,
  AlertCircle,
  MessageSquare,
  Bike,
  Users,
  DollarSign,
  ChevronDown,
  ChevronUp,
  MapPin,
  Phone,
  Receipt,
  Bell,
} from 'lucide-react';

import { formatCurrency, generateOrderReceiptHtml, padOrderId, generateTableBillHtml } from '../../lib/printer';
import { playNewOrderChime } from '../../lib/audioAlert';
import { ManualOrderModal } from './ManualOrderModal';
import { PrintReceiptModal } from '../PrintReceiptModal';
import { EntregadoresPanel } from './EntregadoresPanel';
import { CaixaBalcaoPanel } from './CaixaBalcaoPanel';
import { EntregasPanel } from '../entregas/EntregasPanel';
import { PedidosRecebidosPanel } from './PedidosRecebidosPanel';

interface BalcaoDashboardProps {
  storeOpen: boolean;
  storeReady: boolean;
  storeBusy: boolean;
  ordersLive: boolean;
  onToggleStoreOpen?: () => void;
  orders: Order[];
  products: Product[];
  categories?: Category[];
  pixConfig: PixConfig | null;
  tables?: Table[];
  onUpdateTables?: (tables: Table[]) => void;
  onUpdateOrderStatus: (orderId: number, nextStatus: OrderStatus) => void;
  onAddManualOrder: (newOrder: Order) => Promise<Order | void>;
  onNavigateToTables: () => void;
  onDeleteOrder?: (orderId: number, reason?: string) => void;
  onUpdateOrders?: (orders: Order | Order[]) => void;
  entregadores: Entregador[];
  caixa?: import('../../types').CaixaRecord | null;
  currentUser?: import('../../types').User | null;
  onUpdateCaixa?: (caixa: import('../../types').CaixaRecord) => void;
}

export const BalcaoDashboard: React.FC<BalcaoDashboardProps> = ({
  storeOpen, storeReady, storeBusy, ordersLive, onToggleStoreOpen,
  orders,
  products,
  categories = [],
  pixConfig,
  tables = [],
  onUpdateTables,
  onUpdateOrderStatus,
  onAddManualOrder,
  onNavigateToTables,
  onDeleteOrder,
  onUpdateOrders,
  entregadores = [],
  caixa,
  currentUser,
  onUpdateCaixa,
}) => {
  const [activeTab, setActiveTab] = useState<'esteira' | 'entregas' | 'pedidos-recebidos' | 'caixa'>(() => {
    const saved = localStorage.getItem('balcaoActiveTab');
    if (saved === 'entregadores') return 'pedidos-recebidos';
    return (saved as any) || 'esteira';
  });

  const pendingDeliveriesCount = useMemo(() => {
    return orders.filter((o) => o.origin === 'Delivery' && o.status === 'Saiu para Entrega').length;
  }, [orders]);

  useEffect(() => {
    localStorage.setItem('balcaoActiveTab', activeTab);
  }, [activeTab]);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [selectedOrderDetails, setSelectedOrderDetails] = useState<Order | null>(null);

  // Print modal state
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printHtml, setPrintHtml] = useState('');
  const [printOrderObj, setPrintOrderObj] = useState<Order | undefined>(undefined);
  const [printTitle, setPrintTitle] = useState('');
  const [acceptModalOpen, setAcceptModalOpen] = useState<{ isOpen: boolean; order: Order | null }>({ isOpen: false, order: null });

  const [assignModal, setAssignModal] = useState<{ isOpen: boolean; order: Order | null; selectedEntregadorId: string }>({
    isOpen: false,
    order: null,
    selectedEntregadorId: '',
  });

  // Table payment / checkout modal state for receiving payment and giving baixa
  const [tablePaymentModal, setTablePaymentModal] = useState<{
    isOpen: boolean;
    order: Order | null;
    table: Table | null;
    paymentMethod: PaymentMethod;
    amountReceived: string;
  }>({
    isOpen: false,
    order: null,
    table: null,
    paymentMethod: 'PIX',
    amountReceived: '',
  });

  const handleConfirmTablePayment = () => {
    const { order, table, paymentMethod, amountReceived } = tablePaymentModal;
    if (!order) return;

    const total = order.total;
    const numReceived = parseFloat(amountReceived.replace(',', '.')) || total;
    const changeGiven = paymentMethod === 'Dinheiro' && numReceived > total ? numReceived - total : 0;

    const updatedOrder: Order = {
      ...order,
      status: 'Finalizado' as OrderStatus,
      paid: true,
      paymentMethod,
      amountReceived: paymentMethod === 'Dinheiro' ? numReceived : total,
      changeGiven,
    };

    onUpdateOrderStatus(order.id, 'Finalizado');
    if (onUpdateOrders) {
      onUpdateOrders(updatedOrder);
    }

    // Print final bill
    const tableForBill = table || {
      id: order.id,
      number: order.origin.replace(/\D/g, '') || '01',
      status: 'free' as const,
      clientName: order.clientName,
      items: order.items,
      subComandas: [],
    };
    const billHtml = generateTableBillHtml(tableForBill as Table, paymentMethod, numReceived, changeGiven);
    setPrintHtml(billHtml);
    setPrintOrderObj(undefined);
    setPrintTitle(`Conta Final - ${order.origin}`);
    setPrintModalOpen(true);

    // Free table in tables state & Firestore if tables & onUpdateTables provided
    if (table && tables && onUpdateTables) {
      const updatedTables = tables.map((t) => {
        if (t.id === table.id || t.number === table.number) {
          return {
            ...t,
            status: 'free' as const,
            clientName: '',
            items: [],
            subComandas: [],
            billRequested: false,
            billRequestedAt: undefined,
          };
        }
        return t;
      });
      onUpdateTables(updatedTables);
    }

    setTablePaymentModal({ isOpen: false, order: null, table: null, paymentMethod: 'PIX', amountReceived: '' });
  };

  const handleMarkDeliveredToTable = (order: Order) => {
    const updated = {
      ...order,
      obs: order.obs ? `${order.obs} | [Servido na Mesa]` : '[Servido na Mesa]',
    };
    if (onUpdateOrders) onUpdateOrders(updated);
  };

  // Control expanded/minimized state of order cards in esteira (minimized by default)
  const [expandedOrderIds, setExpandedOrderIds] = useState<Set<number>>(new Set());

  // Control expanded/minimized state of Kanban columns ("telas")
  // As telas começam minimizadas se estiverem vazias e vão expandindo conforme chegam pedidos
  const [collapsedColumns, setCollapsedColumns] = useState<Record<string, boolean>>(() => {
    return {
      novo: orders.filter((o) => o.status === 'Novo').length === 0,
      preparacao: orders.filter((o) => o.status === 'Em Preparação').length === 0,
      pronto: orders.filter((o) => o.status === 'Pronto').length === 0,
      concluido: orders.filter((o) => o.status === 'Saiu para Entrega' || o.status === 'Finalizado').length === 0,
    };
  });

  const toggleColumn = (colKey: string) => {
    setCollapsedColumns((prev) => ({
      ...prev,
      [colKey]: !prev[colKey],
    }));
  };

  // Rastrear pedidos para expandir automaticamente quando chegam ou quando são encaminhados de esteira
  const prevOrdersStatusMapRef = useRef<Map<number, OrderStatus>>(new Map());
  const initializedOrders = useRef(false);

  useEffect(() => {
    if (!initializedOrders.current) {
      initializedOrders.current = true;
      prevOrdersStatusMapRef.current = new Map(orders.map(o => [o.id, o.status]));
      return;
    }

    const newlyExpanded = new Set<number>();

    orders.forEach((order) => {
      const prevStatus = prevOrdersStatusMapRef.current.get(order.id);
      if (prevStatus === undefined) {
        // Pedido novo chegando! Expande automaticamente para o operador ver
        newlyExpanded.add(order.id);
      } else if (prevStatus !== order.status) {
        // Pedido encaminhado para outra esteira ou atualizado! Expande automaticamente na nova coluna
        newlyExpanded.add(order.id);
      }
    });

    if (newlyExpanded.size > 0) {
      setExpandedOrderIds((prev) => {
        const next = new Set(prev);
        newlyExpanded.forEach((id) => next.add(id));
        return next;
      });
    }

    // Auto-expande as telas correspondentes quando pedidos chegam ou avançam
    const novosCount = orders.filter((o) => o.status === 'Novo').length;
    const prepCount = orders.filter((o) => o.status === 'Em Preparação').length;
    const prontoCount = orders.filter((o) => o.status === 'Pronto').length;
    const conclCount = orders.filter((o) => o.status === 'Saiu para Entrega' || o.status === 'Finalizado').length;

    setCollapsedColumns((prev) => {
      let changed = false;
      const next = { ...prev };
      if (novosCount > 0 && prev.novo) {
        next.novo = false;
        changed = true;
      }
      if (prepCount > 0 && prev.preparacao) {
        next.preparacao = false;
        changed = true;
      }
      if (prontoCount > 0 && prev.pronto) {
        next.pronto = false;
        changed = true;
      }
      if (conclCount > 0 && prev.concluido) {
        next.concluido = false;
        changed = true;
      }
      return changed ? next : prev;
    });

    const nextMap = new Map<number, OrderStatus>();
    orders.forEach((o) => nextMap.set(o.id, o.status));
    prevOrdersStatusMapRef.current = nextMap;
  }, [orders]);

  const isOrderExpanded = (orderId: number) => expandedOrderIds.has(orderId);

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

  const [searchTerm, setSearchTerm] = useState('');

  const filteredOrders = useMemo(() => {
    if (!searchTerm.trim()) return orders;
    const term = searchTerm.toLowerCase();
    return orders.filter(o => 
      o.id.toString().includes(term) ||
      o.clientName.toLowerCase().includes(term) ||
      o.origin.toLowerCase().includes(term) ||
      (o.deliveryDetails?.phone && o.deliveryDetails.phone.includes(term))
    );
  }, [orders, searchTerm]);

  // Consolidar comandas ativas de mesma mesa em um único card com valor total somado
  const consolidatedOrders = useMemo(() => {
    const list: Order[] = [];
    const tableOrdersMap = new Map<number, Order>();

    for (const order of filteredOrders) {
      const isTable = order.origin.startsWith('Mesa');
      const tableMatch = isTable ? order.origin.match(/\d+/) : null;
      const tableNum = tableMatch ? parseInt(tableMatch[0], 10) : null;
      const isActive =
        order.status !== 'Finalizado' &&
        order.status !== 'Cancelado' &&
        order.status !== 'Arquivado';

      if (tableNum && isActive && order.status !== 'Novo' && !order.clientDeviceToken) {
        if (!tableOrdersMap.has(tableNum)) {
          const cloned: Order = { ...order, items: [...order.items] };
          tableOrdersMap.set(tableNum, cloned);
          list.push(cloned);
        } else {
          const existing = tableOrdersMap.get(tableNum)!;
          existing.total += order.total;
          existing.items.push(...order.items);
          if (order.subComandaCode) existing.subComandaCode = order.subComandaCode;
        }
      } else {
        list.push(order);
      }
    }
    return list;
  }, [filteredOrders]);

  const queues = useMemo(() => {
    const groups = new Map<string,Order[]>();
    for (const order of consolidatedOrders) {
      const key = order.status==='Saiu para Entrega' || (order.status==='Finalizado' && !order.paid)
        ? 'saida' : order.status;
      if (!['Novo','Em Preparação','Pronto','saida'].includes(key)) continue;
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key)!.push(order);
    }
    groups.forEach(list=>list.sort((a,b)=>a.id-b.id));
    return groups;
  }, [consolidatedOrders]);
  const [limits,setLimits] = useState<Record<string,number>>({});
  const getOrdersByStatus = (status:string) => queues.get(status) || [];
  const countByStatus = (status:string) => getOrdersByStatus(status).length;
  const getFinishedOrDeliveringOrders = () => getOrdersByStatus('saida');
  const visibleOrders = (status:string) => getOrdersByStatus(status).slice(0,limits[status] ?? 25);
  const moreButton = (status:string) => {
    const limit=limits[status] ?? 25;
    const remaining=countByStatus(status)-limit;
    return remaining > 0 && <button type="button" className="w-full rounded-xl bg-neutral-800 p-3 font-bold text-sm"
      onClick={()=>setLimits(prev=>({...prev,[status]:limit+25}))}>
      Mostrar mais {Math.min(25,remaining)} de {remaining} pedidos
    </button>;
  };

  const handlePrintOrder = (order: Order) => {
    const html = generateOrderReceiptHtml(order);
    setPrintHtml(html);
    setPrintOrderObj(order);
    setPrintTitle(`Comanda Pedido #${padOrderId(order.id)}`);
    setPrintModalOpen(true);
  };

  const sendWhatsAppNotification = (order: Order, customMessage?: string, forceStatus?: OrderStatus) => {
    const rawPhone = order.deliveryDetails?.phone?.replace(/\D/g, '') || '';
    if (!rawPhone) {
      // alert('Este pedido não possui número de WhatsApp cadastrado.');
      return;
    }

    const fullPhone = rawPhone.startsWith('55') ? rawPhone : `55${rawPhone}`;
    let message = customMessage || '';
    
    const targetStatus = forceStatus || order.status;

    if (!message) {
      if (targetStatus === 'Saiu para Entrega' || (targetStatus === 'Pronto' && order.origin.includes('Delivery'))) {
        message = `Olá, ${order.clientName}! 👋 Seu pedido #${padOrderId(order.id)} na Me Gusta Hamburgueria SAIU PARA ENTREGA! 🛵💨 Em breve chegará ao seu endereço.`;
      } else if (targetStatus === 'Pronto' || order.origin.includes('Balcão')) {
        message = `Olá, ${order.clientName}! 👋 Seu pedido #${padOrderId(order.id)} já está PRONTO e te esperando! 🍔🎉 Pode vir retirar aqui no balcão da Me Gusta Hamburgueria.\n\n`;
        message += `*Total a pagar:* ${formatCurrency(order.total)}\n`;
        message += `*Forma de Pagamento:* ${order.paymentMethod}\n`;
        if (order.paymentMethod === 'Dinheiro') {
           if (order.changeGiven !== undefined) {
             message += `\n💵 Prepare o valor em dinheiro.\n*Troco para:* ${order.amountReceived ? formatCurrency(order.amountReceived) : ''} (Seu troco será de: *${formatCurrency(order.changeGiven)}*).\n`;
           } else if (order.amountReceived) {
             message += `\n💵 Valor Recebido: ${formatCurrency(order.amountReceived)}\n`;
           } else {
             message += `\n💵 Sem troco informado.\n`;
           }
         } else if (!order.paid && order.pixPayload) {
           message += '\nPix Copia e Cola\n'+order.pixPayload;
        }
      } else {
        message = `Olá, ${order.clientName}! 👋 Atualização do seu pedido #${padOrderId(order.id)} na Me Gusta Hamburgueria. O status atual é: ${targetStatus}.`;
      }
    }
    
    const trackUrl = `${window.location.origin}/cardapio/?track=${order.id}`;
    if (!message.includes('Acompanhe seu pedido')) {
      message += `\n\n📍 *Acompanhe seu pedido em tempo real:* \n${trackUrl}`;
    }

    const url = `https://wa.me/${fullPhone}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  };

  const handleAdvanceStatus = (order: Order) => {
    let nextStatus: OrderStatus = order.status;
    if (order.status === 'Novo') {
      setAcceptModalOpen({ isOpen: true, order });
      return;
    } else if (order.status === 'Em Preparação') {
      nextStatus = 'Pronto';
    } else if (order.status === 'Pronto') {
      if (order.origin === 'Delivery') {
        if (entregadores.length > 0) {
          setAssignModal({ isOpen: true, order, selectedEntregadorId: entregadores[0].id });
          return; // Don't advance yet
        } else {
          // fallback if no entregadores exist
          nextStatus = 'Saiu para Entrega';
          
          // Generate token even without entregador
          const token = Math.floor(1000 + Math.random() * 9000).toString();
          const nowTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
          const updatedOrder = {
            ...order,
            status: 'Saiu para Entrega' as OrderStatus,
            deliveryToken: token,
            outForDeliveryAt: nowTime,
          };
          onUpdateOrders(updatedOrder);
          
          if (order.deliveryDetails?.phone) {
             let msg = `Olá, ${order.clientName}! 👋 Seu pedido #${padOrderId(order.id)} SAIU PARA ENTREGA! 🛵💨\n\n`;
             msg += `*Total a pagar:* ${formatCurrency(order.total)}\n`;
             msg += `*Forma de Pagamento:* ${order.paymentMethod}\n`;
             
             if (order.paymentMethod === 'Dinheiro') {
               if (order.changeGiven !== undefined) {
                 msg += `*Troco para:* ${order.amountReceived ? formatCurrency(order.amountReceived) : ''} (Troco: ${formatCurrency(order.changeGiven)})\n`;
               } else if (order.amountReceived) {
                 msg += `*Valor Recebido:* ${formatCurrency(order.amountReceived)}\n`;
               } else {
                 msg += `*Sem troco informado.\n`;
               }
             }
             
             msg += `\n⚠️ O entregador solicitará um CÓDIGO DE SEGURANÇA para finalizar a entrega.\n\n`;
             msg += `SEU CÓDIGO É: 🔴 *${token}* 🔴\n\n`;
             msg += `Informe este código apenas quando receber o seu pedido em mãos!`;

             sendWhatsAppNotification(updatedOrder, msg, 'Saiu para Entrega');
          }
          return;
        }
      } else {
        if (order.origin.toLowerCase().includes('mesa')) {
          const tableNum = order.origin.replace(/\D/g, '');
          const matchedTable = tables.find(t => t.number.replace(/\D/g, '') === tableNum || t.number === tableNum || t.name === order.origin);
          setTablePaymentModal({
            isOpen: true,
            order,
            table: matchedTable || null,
            paymentMethod: 'PIX',
            amountReceived: '',
          });
          return;
        }
        nextStatus = 'Finalizado';
      }
    } else if (order.status === 'Saiu para Entrega') {
      nextStatus = 'Finalizado';
    }

    onUpdateOrderStatus(order.id, nextStatus);

    // Auto-notify the customer for "Saiu para Entrega" and "Pronto" (Pickup)
    if (nextStatus === 'Saiu para Entrega' || (nextStatus === 'Pronto' && !order.origin.includes('Delivery'))) {
      if (order.deliveryDetails?.phone) {
         sendWhatsAppNotification(order, undefined, nextStatus);
      }
    }
  };

  const handleConfirmAssign = () => {
    const { order, selectedEntregadorId } = assignModal;
    if (!order || !selectedEntregadorId || !onUpdateOrders) return;

    const token = Math.floor(1000 + Math.random() * 9000).toString();
    const nowTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const updatedOrder = {
      ...order,
      status: 'Saiu para Entrega' as OrderStatus,
      entregadorId: selectedEntregadorId,
      deliveryToken: token,
      outForDeliveryAt: nowTime,
    };

    onUpdateOrders(updatedOrder);
    setAssignModal({ isOpen: false, order: null, selectedEntregadorId: '' });

    if (order.deliveryDetails?.phone) {
       let msg = `Olá, ${order.clientName}! 👋 Seu pedido SAIU PARA ENTREGA! 🛵💨\n\n`;
       if (order.protocol) {
         msg += `*Código do Pedido:* ${order.protocol}\n`;
       }
       msg += `*Total a pagar:* ${formatCurrency(order.total)}\n`;
       msg += `*Forma de Pagamento:* ${order.paymentMethod}\n`;
       
       if (order.paymentMethod === 'Dinheiro') {
         if (order.changeGiven !== undefined) {
           msg += `*Troco para:* ${order.amountReceived ? formatCurrency(order.amountReceived) : ''} (Seu troco será de: *${formatCurrency(order.changeGiven)}*)\n`;
         } else if (order.amountReceived) {
           msg += `*Valor Recebido:* ${formatCurrency(order.amountReceived)}\n`;
         } else {
           msg += `*Sem troco informado.\n`;
         }
       } else if (!order.paid && order.pixPayload) {
         msg += '\nPix Copia e Cola\n'+order.pixPayload;
       }
       
       msg += `\n⚠️ O entregador solicitará um CÓDIGO DE SEGURANÇA para finalizar a entrega.\n\n`;
       msg += `SEU CÓDIGO É: 🔴 *${token}* 🔴\n\n`;
       msg += `Informe este código apenas quando receber o seu pedido em mãos!`;

       sendWhatsAppNotification(updatedOrder, msg, 'Saiu para Entrega');
    }
  };

  const [cancelOrderModal, setCancelOrderModal] = useState<{
    isOpen: boolean;
    order: Order | null;
    reason: string;
  }>({ isOpen: false, order: null, reason: '' });

  const handleDeleteOrderClick = (order: Order) => {
    setCancelOrderModal({
      isOpen: true,
      order,
      reason: '',
    });
  };

  const handleMarkAsPaid = (order: Order) => {
    if (onUpdateOrders) {
      onUpdateOrders({ ...order, paid: true });
    }
  };

  const confirmAcceptOrder = (order: Order, isPaid: boolean) => {
    setAcceptModalOpen({isOpen:false,order:null});
    void acceptOrder(order,isPaid);
  };

  const handleQuickAcceptAndPrint = (order: Order) => {
    // Aceita imediatamente e dispara a impressão automática da comanda
    confirmAcceptOrder(order, order.paid || false);
  };
  return (
    <div className="space-y-6">
      <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
        <div aria-live="polite">
          <h2 className="font-black text-white">{!storeReady ? 'Consultando cardápio…' : storeOpen ? 'Recebendo pedidos online' : 'Pedidos online desligados'}</h2>
          <p className={ordersLive ? 'text-sm text-emerald-400' : 'text-sm text-amber-400'}>
            {ordersLive ? 'Pedidos em tempo real' : 'Reconectando aos pedidos…'}
          </p>
          <p className="text-xs text-neutral-300">Desligar mantém os pedidos já recebidos e o atendimento no balcão.</p>
        </div>
        <button type="button" disabled={!onToggleStoreOpen} onClick={onToggleStoreOpen}
          className={`w-full sm:w-auto rounded-xl px-5 py-3 font-bold disabled:opacity-50 ${storeOpen ? 'bg-red-700 text-white' : 'bg-emerald-400 text-black'}`}>
          {storeBusy ? 'Salvando…' : !storeReady ? 'Aguarde…' : storeOpen ? 'Desligar pedidos' : 'Ligar pedidos'}
        </button>
      </section>
      {/* Top Controls Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-[#121212] border border-[#222] p-6 rounded-3xl shadow-2xl">
        <div>
          <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white italic flex items-center gap-3">
            <LayoutDashboard className="w-7 h-7 text-[#dc2626]" /> Esteira de Operação do Balcão
          </h2>
          <p className="text-xs text-neutral-400 mt-1">
            Acompanhe a esteira de pedidos em tempo real, gerencie entregas e imprima as comandas.
          </p>
        </div>

        <div className="flex gap-2 flex-wrap w-full sm:w-auto">
          <div className="relative flex-grow sm:flex-grow-0">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-neutral-400">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
            </span>
            <input
              type="text"
              placeholder="Buscar (nome, número, tel)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full sm:w-60 bg-neutral-900 border border-neutral-800 rounded-xl pl-10 pr-4 py-3 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-purple-500 transition-colors"
            />
          </div>
          <button
            onClick={() => playNewOrderChime()}
            className="flex-1 sm:flex-initial bg-[#1a1a1a] hover:bg-neutral-800 text-[#fbbf24] px-4 py-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 border border-[#333] active:scale-95 shadow"
            title="Clique para testar o som de chamada e ativar o áudio no navegador"
          >
            <Volume2 className="w-4 h-4 text-[#fbbf24]" /> Alerta
          </button>

          <button
            onClick={() => setIsManualModalOpen(true)}
            className="flex-1 sm:flex-initial bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white px-5 sm:px-6 py-3 rounded-2xl font-black text-xs sm:text-sm uppercase tracking-wider shadow-xl shadow-red-950/50 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer border border-red-500/50 ring-2 ring-red-500/30"
            title="Abrir Cardápio e Criar Pedido Manual"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>+ Pedido Manual (Cardápio)</span>
          </button>

          <button
            onClick={onNavigateToTables}
            className="flex-1 sm:flex-initial bg-[#1a1a1a] hover:bg-neutral-800 text-white px-4 py-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 border border-[#333]">
            <Armchair className="w-4 h-4 text-[#fbbf24]" /> Mesas
          </button>
        </div>
      </div>

      {/* Sub-Tabs Navigation do Balcão */}
      <div className="flex gap-2 p-1.5 bg-[#121212] border border-[#222] rounded-2xl overflow-x-auto shadow-md">
        <button
          type="button"
          onClick={() => setActiveTab('esteira')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider transition whitespace-nowrap cursor-pointer ${
            activeTab === 'esteira'
              ? 'bg-[#dc2626] text-white shadow-lg shadow-red-900/30'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          <span>Esteira de Pedidos</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('entregas')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider transition whitespace-nowrap cursor-pointer ${
            activeTab === 'entregas'
              ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/30'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
          }`}
        >
          <Bike className="w-4 h-4" />
          <span>Monitor de Entregas</span>
          {pendingDeliveriesCount > 0 && (
            <span className="bg-amber-400 text-black text-[10px] font-black px-2 py-0.5 rounded-full">
              {pendingDeliveriesCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pedidos-recebidos')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider transition whitespace-nowrap cursor-pointer ${
            activeTab === 'pedidos-recebidos'
              ? 'bg-[#dc2626] text-white shadow-lg shadow-red-900/30'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>Pedidos Recebidos</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('caixa')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider transition whitespace-nowrap cursor-pointer ${
            activeTab === 'caixa'
              ? 'bg-[#dc2626] text-white shadow-lg shadow-red-900/30'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
          }`}
        >
          <DollarSign className="w-4 h-4" />
          <span>Caixa</span>
        </button>
      </div>

      {/* Kanban Board Columns */}
      {activeTab === 'esteira' && (
        <div className="space-y-3">
          {/* Quick toggle bar for esteira cards & screens */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 px-1 text-xs">
            <span className="text-neutral-400 font-bold uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <span>⚡</span> Telas e pedidos minimizados • Toque em qualquer tela ou pedido para expandir
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setCollapsedColumns({
                  novo: countByStatus('Novo') === 0,
                  preparacao: countByStatus('Em Preparação') === 0,
                  pronto: countByStatus('Pronto') === 0,
                  concluido: getFinishedOrDeliveringOrders().length === 0,
                })}
                className="text-[10px] uppercase font-bold text-neutral-400 hover:text-white bg-neutral-900 border border-neutral-800 px-2.5 py-1 rounded-lg transition cursor-pointer"
                title="Minimizar apenas as telas vazias sem pedidos"
              >
                Minimizar Vazias
              </button>
              <button
                type="button"
                onClick={() => setCollapsedColumns({ novo: false, preparacao: false, pronto: false, concluido: false })}
                className="text-[10px] uppercase font-bold text-sky-400 hover:text-sky-300 bg-sky-950/40 border border-sky-800/40 px-2.5 py-1 rounded-lg transition cursor-pointer"
              >
                Expandir Telas
              </button>
              <button
                type="button"
                onClick={() => setExpandedOrderIds(new Set())}
                className="text-[10px] uppercase font-bold text-neutral-400 hover:text-white bg-neutral-900 border border-neutral-800 px-2.5 py-1 rounded-lg transition cursor-pointer"
              >
                Recolher Pedidos
              </button>
              <button
                type="button"
                onClick={() => setExpandedOrderIds(new Set(filteredOrders.map(o => o.id)))}
                className="text-[10px] uppercase font-bold text-amber-400 hover:text-amber-300 bg-amber-950/40 border border-amber-800/40 px-2.5 py-1 rounded-lg transition cursor-pointer"
              >
                Expandir Pedidos
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
            {/* Column 1: NOVOS PEDIDOS */}
            {collapsedColumns.novo ? (
              <div
                onClick={() => toggleColumn('novo')}
                className="bg-neutral-900/90 hover:bg-neutral-850 border border-neutral-800 hover:border-amber-400/50 rounded-2xl p-4 shadow-md cursor-pointer transition flex items-center justify-between group"
              >
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 bg-amber-400 rounded-full animate-ping"></span>
                  <h3 className="text-xs font-black uppercase text-amber-400">
                    Novos Pedidos
                  </h3>
                  <span className="bg-amber-400/10 text-amber-400 px-2 py-0.5 rounded-full text-[10px] font-black border border-amber-400/20">
                    {countByStatus('Novo')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-neutral-500 group-hover:text-amber-400 text-[10px] font-bold uppercase">
                  <span>Toque p/ expandir</span>
                  <ChevronDown className="w-4 h-4" />
                </div>
              </div>
            ) : (
              <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 flex flex-col min-h-[160px] max-h-[720px] shadow-lg">
                <div
                  onClick={() => toggleColumn('novo')}
                  className="flex justify-between items-center mb-3 pb-2 border-b border-neutral-800 cursor-pointer select-none group"
                  title="Clique para recolher esta tela"
                >
                  <h3 className="text-xs font-black uppercase text-amber-400 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 bg-amber-400 rounded-full animate-ping"></span>
                    Novos Pedidos
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="bg-amber-400/10 text-amber-400 px-2 py-0.5 rounded-full text-[10px] font-black border border-amber-400/20">
                      {countByStatus('Novo')}
                    </span>
                    <button
                      type="button"
                      className="text-neutral-500 group-hover:text-white p-0.5 rounded hover:bg-neutral-800 transition"
                      title="Minimizar tela"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex-grow overflow-y-auto space-y-3 pr-1">
                {visibleOrders('Novo').map((order) => {
                  const expanded = isOrderExpanded(order.id);
                  return (
                    <div
                      key={order.id}
                      onClick={() => toggleExpandOrder(order.id)}
                      className="bg-[#151515] border-2 border-amber-400/90 hover:border-amber-300 p-3.5 sm:p-4 rounded-2xl space-y-3 transition-all duration-200 shadow-xl shadow-amber-950/40 ring-1 ring-amber-400/30 cursor-pointer relative group"
                    >
                      {/* 1. NÚMERO DE ORDEM (ORDEM DE CHEGADA) & TOTAL */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-neutral-950 font-black text-xs sm:text-sm tracking-wider shadow">
                            <span>📋</span>
                            <span>ORDEM #{padOrderId(order.id)}</span>
                          </span>
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-lg bg-neutral-900 border border-neutral-700 text-neutral-300">
                            {order.origin}
                          </span>
                          {order.paid ? (
                            <span className="text-[9px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 px-2 py-0.5 rounded-md font-bold uppercase">
                              Pago
                            </span>
                          ) : (
                            <span className="text-[9px] bg-red-500/20 text-red-400 border border-red-500/40 px-2 py-0.5 rounded-md font-bold uppercase">
                              Pendente
                            </span>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-sm font-black text-amber-400 font-mono block">
                            {formatCurrency(order.total)}
                          </span>
                          <span className="text-[9px] text-neutral-500 font-mono">
                            {order.dateTime?.split(' ')[1] || ''}
                          </span>
                        </div>
                      </div>

                      {/* 2. NOME DO CLIENTE & CONTATO RESUMIDO */}
                      <div className="flex items-center justify-between text-xs text-neutral-300 gap-2 truncate">
                        <span className="font-black text-white uppercase truncate flex items-center gap-1.5">
                          <span>👤</span>
                          <span className="truncate">{order.clientName}</span>
                        </span>
                        <span className="text-[11px] text-neutral-400 font-mono shrink-0">
                          {order.deliveryDetails?.phone ? `📞 ${order.deliveryDetails.phone}` : ''}
                        </span>
                      </div>

                      {/* 3. DETALHES COMPLETOS: CONTATO, ENDEREÇO, ITENS E OBS (EXIBIDOS AO EXPANDIR) */}
                      {expanded ? (
                        <div className="space-y-2.5 pt-2 border-t border-neutral-800 animate-in fade-in duration-200">
                          {/* Contato com WhatsApp */}
                          <div className="flex items-center justify-between text-xs bg-neutral-900/90 px-3 py-2 rounded-xl border border-neutral-800">
                            <div className="flex items-center gap-2 min-w-0">
                              <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              <span className="text-neutral-200 font-bold font-mono text-xs truncate">
                                {order.deliveryDetails?.phone || '(Sem telefone)'}
                              </span>
                            </div>
                            {order.deliveryDetails?.phone && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  sendWhatsAppNotification(order);
                                }}
                                className="text-[10px] bg-emerald-600/90 hover:bg-emerald-500 text-white px-2.5 py-1 rounded-lg font-black uppercase transition flex items-center gap-1 cursor-pointer shrink-0 ml-2"
                                title="Conversar no WhatsApp"
                              >
                                <MessageSquare className="w-3 h-3" /> WhatsApp
                              </button>
                            )}
                          </div>

                          {/* Endereço de Entrega ou Local */}
                          <div className="flex items-start gap-2 text-xs text-neutral-300 bg-neutral-900/60 p-2.5 rounded-xl border border-neutral-800/80">
                            <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                            <div className="flex-1 min-w-0">
                              {order.origin === 'Delivery' ? (
                                <>
                                  <p className="font-bold text-white text-xs leading-tight">
                                    {order.deliveryDetails?.address || 'Endereço não informado'}, nº {order.deliveryDetails?.number || 'S/N'}
                                  </p>
                                  <p className="text-[11px] text-neutral-400 mt-0.5">
                                    Bairro: <strong className="text-neutral-300">{order.deliveryDetails?.neighborhood || 'Sol Nascente'}</strong>
                                    {order.deliveryDetails?.reference && ` • Ref: ${order.deliveryDetails.reference}`}
                                  </p>
                                </>
                              ) : order.origin.toLowerCase().includes('mesa') ? (
                                <p className="font-bold text-amber-300 text-xs">
                                  Consumo no Local: 🍽️ {order.origin} {order.subComandaCode ? `(${order.subComandaCode})` : ''}
                                </p>
                              ) : (
                                <p className="font-bold text-sky-300 text-xs">
                                  🏪 Retirada no Balcão
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Itens do Pedido */}
                          <div className="text-[11px] text-neutral-300 bg-neutral-900/90 p-2.5 rounded-xl border border-neutral-800 space-y-1.5">
                            <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block">
                              Itens do Pedido ({order.items.reduce((acc, i) => acc + i.quantity, 0)} itens):
                            </span>
                            {order.items.map((it, idx) => (
                              <div key={idx} className="flex flex-col border-b border-neutral-800/60 pb-1.5 last:border-b-0 last:pb-0">
                                <div className="flex justify-between font-bold text-xs">
                                  <span>
                                    {it.quantity}x {it.name}
                                  </span>
                                  <span className="text-amber-300 font-mono">
                                    {formatCurrency((it.price + (it.addons || []).reduce((a, b) => a + (b.price * b.quantity), 0)) * it.quantity)}
                                  </span>
                                </div>
                                {it.comboDetails && (
                                  <div className="pl-2 flex flex-wrap gap-1 mt-1">
                                    {it.comboDetails.fries && (
                                      <span className="bg-amber-950/70 border border-amber-800/80 text-amber-300 text-[9px] font-bold px-1.5 py-0.5 rounded">
                                        🍟 Batata Inclusa
                                      </span>
                                    )}
                                    {it.comboDetails.drinkName && (
                                      <span className="bg-cyan-950/70 border border-cyan-800/80 text-cyan-300 text-[9px] font-bold px-1.5 py-0.5 rounded">
                                        {it.comboDetails.drinkType === 'suco' ? '🧃' : '🥤'} {it.comboDetails.drinkName}
                                      </span>
                                    )}
                                  </div>
                                )}
                                {it.addons && it.addons.length > 0 && (
                                  <div className="pl-3 text-[10px] text-neutral-400 space-y-0.5 mt-0.5">
                                    {it.addons.map((a, aidx) => (
                                      <div key={aidx} className="flex justify-between">
                                        <span>+ {a.quantity}x {a.name}</span>
                                        <span>{formatCurrency(a.price * a.quantity)}</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {it.notes && !it.comboDetails && (
                                  <p className="text-[10px] text-amber-400 italic pl-2 mt-0.5">
                                    Obs: {it.notes}
                                  </p>
                                )}
                              </div>
                            ))}
                            {order.obs && (
                              <div className="pt-1 border-t border-neutral-800 text-[10px] text-neutral-300">
                                <strong className="text-amber-400">Obs Geral:</strong> {order.obs}
                              </div>
                            )}
                            <div className="pt-1 flex justify-between text-[11px] font-bold text-neutral-400 border-t border-neutral-800">
                              <span>Pagamento: {order.paymentMethod}</span>
                              {order.amountReceived ? (
                                <span>Troco p/ {formatCurrency(order.amountReceived)} (Troco: {formatCurrency(order.changeGiven || 0)})</span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between text-[10px] text-neutral-400 font-bold uppercase tracking-wider pt-0.5">
                          <span className="truncate">
                            {order.items.reduce((acc, i) => acc + i.quantity, 0)} itens • {order.origin === 'Delivery' ? (order.deliveryDetails?.neighborhood || 'Delivery') : order.origin}
                          </span>
                          <span className="text-neutral-500 group-hover:text-amber-400 text-[9px] shrink-0 ml-1">Toque p/ ver ➔</span>
                        </div>
                      )}

                      {/* 6. AÇÕES: ACEITAR E IMPRIMIR AUTOMÁTICO & IMPRIMIR COMANDA */}
                      <div
                        className="flex items-center gap-1.5 pt-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleQuickAcceptAndPrint(order)}
                          className="flex-grow bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white text-xs font-black py-2.5 px-3 rounded-xl transition flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-950/40 cursor-pointer active:scale-95"
                          title="Aceitar Pedido e Imprimir Comanda Automaticamente"
                        >
                          <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
                          <span>Aceitar e Imprimir</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handlePrintOrder(order)}
                          className="bg-neutral-800 hover:bg-neutral-700 text-amber-400 hover:text-amber-300 p-2.5 rounded-xl text-xs transition border border-neutral-700 cursor-pointer active:scale-95 shrink-0"
                          title="Imprimir Comanda do Pedido"
                        >
                          <Printer className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleExpandOrder(order.id)}
                          className="bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white px-2.5 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 border border-neutral-700 cursor-pointer shrink-0"
                          title={expanded ? 'Minimizar pedido' : 'Visualizar itens do pedido'}
                        >
                          {expanded ? <ChevronUp className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>

                        {onDeleteOrder && (
                          <button
                            type="button"
                            onClick={() => handleDeleteOrderClick(order)}
                            className="bg-neutral-800 hover:bg-red-950 text-neutral-400 hover:text-red-400 p-2.5 rounded-xl text-xs transition border border-transparent hover:border-red-900 cursor-pointer shrink-0"
                            title="Cancelar / Excluir Pedido"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {moreButton('Novo')}
                {getOrdersByStatus('Novo').length === 0 && (
                  <div className="py-10 text-center text-neutral-600 space-y-2">
                    <Clock className="w-6 h-6 mx-auto opacity-50" />
                    <p className="text-xs font-medium">Nenhum pedido novo pendente.</p>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); toggleColumn('novo'); }}
                      className="text-[10px] text-amber-400 hover:underline uppercase font-bold"
                    >
                      Minimizar tela
                    </button>
                  </div>
                )}
              </div>
            </div>
            )}

            {/* Column 2: EM PREPARAÇÃO */}
            {collapsedColumns.preparacao ? (
              <div
                onClick={() => toggleColumn('preparacao')}
                className="bg-neutral-900/90 hover:bg-neutral-850 border border-neutral-800 hover:border-sky-400/50 rounded-2xl p-4 shadow-md cursor-pointer transition flex items-center justify-between group"
              >
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 bg-sky-400 rounded-full"></span>
                  <h3 className="text-xs font-black uppercase text-sky-400">
                    Em Preparação
                  </h3>
                  <span className="bg-sky-400/10 text-sky-400 px-2 py-0.5 rounded-full text-[10px] font-black border border-sky-400/20">
                    {countByStatus('Em Preparação')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-neutral-500 group-hover:text-sky-400 text-[10px] font-bold uppercase">
                  <span>Toque p/ expandir</span>
                  <ChevronDown className="w-4 h-4" />
                </div>
              </div>
            ) : (
              <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 flex flex-col min-h-[160px] max-h-[720px] shadow-lg">
                <div
                  onClick={() => toggleColumn('preparacao')}
                  className="flex justify-between items-center mb-3 pb-2 border-b border-neutral-800 cursor-pointer select-none group"
                  title="Clique para recolher esta tela"
                >
                  <h3 className="text-xs font-black uppercase text-sky-400 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 bg-sky-400 rounded-full"></span>
                    Em Preparação
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="bg-sky-400/10 text-sky-400 px-2 py-0.5 rounded-full text-[10px] font-black border border-sky-400/20">
                      {countByStatus('Em Preparação')}
                    </span>
                    <button
                      type="button"
                      className="text-neutral-500 group-hover:text-white p-0.5 rounded hover:bg-neutral-800 transition"
                      title="Minimizar tela"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex-grow overflow-y-auto space-y-3 pr-1">
                {visibleOrders('Em Preparação').map((order) => {
                  const expanded = isOrderExpanded(order.id);
                  return (
                    <div
                      key={order.id}
                      onClick={() => toggleExpandOrder(order.id)}
                      className="bg-[#141414] border border-sky-500/50 hover:border-sky-400 p-3.5 rounded-2xl space-y-2.5 transition shadow-lg cursor-pointer relative group"
                    >
                      {/* 1. NÚMERO DE ORDEM (ORDEM DE CHEGADA) & TOTAL */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-sky-500 text-neutral-950 font-black text-xs sm:text-sm tracking-wider shadow">
                            <span>📋</span>
                            <span>ORDEM #{padOrderId(order.id)}</span>
                          </span>
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-lg bg-neutral-900 border border-neutral-700 text-neutral-300">
                            {order.origin}
                          </span>
                          {order.paid ? (
                            <span className="text-[9px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 px-2 py-0.5 rounded-md font-bold uppercase">
                              Pago
                            </span>
                          ) : (
                            <span className="text-[9px] bg-red-500/20 text-red-400 border border-red-500/40 px-2 py-0.5 rounded-md font-bold uppercase">
                              Pendente
                            </span>
                          )}
                        </div>
                        <span className="text-xs sm:text-sm font-black text-amber-400 font-mono">
                          {formatCurrency(order.total)}
                        </span>
                      </div>

                      {/* 2. NOME DO CLIENTE & CONTATO RESUMIDO */}
                      <div className="flex items-center justify-between text-xs text-neutral-300 gap-2 truncate">
                        <span className="font-black text-white uppercase truncate flex items-center gap-1.5">
                          <span>👤</span>
                          <span className="truncate">{order.clientName}</span>
                        </span>
                        <span className="text-[11px] text-neutral-400 font-mono shrink-0">
                          {order.deliveryDetails?.phone ? `📞 ${order.deliveryDetails.phone}` : ''}
                        </span>
                      </div>

                      {/* 3. DETALHES COMPLETOS AO EXPANDIR */}
                      {expanded ? (
                        <div className="space-y-2 pt-2 border-t border-neutral-800 animate-in fade-in duration-200">
                          {/* Contato com WhatsApp */}
                          <div className="flex items-center justify-between text-xs bg-neutral-900/90 px-3 py-1.5 rounded-xl border border-neutral-800">
                            <div className="flex items-center gap-2 min-w-0">
                              <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              <span className="text-neutral-200 font-bold font-mono text-xs truncate">
                                {order.deliveryDetails?.phone || '(Sem telefone)'}
                              </span>
                            </div>
                            {order.deliveryDetails?.phone && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  sendWhatsAppNotification(order);
                                }}
                                className="text-[10px] bg-emerald-600/90 hover:bg-emerald-500 text-white px-2 py-0.5 rounded-md font-bold uppercase transition flex items-center gap-1 cursor-pointer shrink-0 ml-2"
                              >
                                <MessageSquare className="w-3 h-3" /> WhatsApp
                              </button>
                            )}
                          </div>

                          {/* Endereço */}
                          <div className="flex items-start gap-2 text-xs text-neutral-300 bg-neutral-900/60 p-2 rounded-xl border border-neutral-800/80">
                            <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                            <div className="flex-1 min-w-0 text-xs">
                              {order.origin === 'Delivery' ? (
                                <span>{order.deliveryDetails?.address}, nº {order.deliveryDetails?.number} — {order.deliveryDetails?.neighborhood}</span>
                              ) : order.origin.toLowerCase().includes('mesa') ? (
                                <span className="text-amber-300 font-bold">🍽️ {order.origin}</span>
                              ) : (
                                <span className="text-sky-300 font-bold">🏪 Retirada no Balcão</span>
                              )}
                            </div>
                          </div>

                          {/* Itens */}
                          <div className="space-y-1.5 text-[11px] text-neutral-300 bg-neutral-900/90 p-2.5 rounded-xl border border-neutral-800">
                            {order.items.map((it, idx) => (
                              <div key={idx} className="flex justify-between font-bold text-xs">
                                <span>{it.quantity}x {it.name}</span>
                                <span className="text-neutral-400 font-mono">{formatCurrency(it.price * it.quantity)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between text-[10px] text-neutral-400 font-bold uppercase pt-0.5">
                          <span className="truncate">
                            {order.items.reduce((acc, i) => acc + i.quantity, 0)} itens • {order.origin}
                          </span>
                          <span className="text-neutral-500 group-hover:text-sky-400 text-[9px] shrink-0 ml-1">Toque p/ ver ➔</span>
                        </div>
                      )}

                      {/* 6. AÇÕES */}
                      <div className="flex gap-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => handleAdvanceStatus(order)}
                          className="flex-grow bg-sky-600 hover:bg-sky-500 text-white text-xs font-black py-2 px-2.5 rounded-xl transition flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                        >
                          <CheckCheck className="w-4 h-4 stroke-[2.5]" /> Marcar Pronto
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintOrder(order)}
                          className="bg-neutral-800 hover:bg-neutral-700 text-neutral-300 p-2 rounded-xl text-xs cursor-pointer"
                          title="Imprimir Comanda"
                        >
                          <Printer className="w-4 h-4 text-amber-400" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleExpandOrder(order.id)}
                          className="bg-neutral-800 hover:bg-neutral-700 text-neutral-300 px-2 py-2 rounded-xl text-xs cursor-pointer"
                        >
                          {expanded ? <ChevronUp className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  );
                })}

                {moreButton('Em Preparação')}
                {getOrdersByStatus('Em Preparação').length === 0 && (
                  <div className="py-10 text-center text-neutral-600 space-y-2">
                    <Clock className="w-6 h-6 mx-auto opacity-50" />
                    <p className="text-xs font-medium">Nenhum pedido em preparação.</p>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); toggleColumn('preparacao'); }}
                      className="text-[10px] text-sky-400 hover:underline uppercase font-bold"
                    >
                      Minimizar tela
                    </button>
                  </div>
                )}
              </div>
            </div>
            )}

            {/* Column 3: PRONTOS */}
            {collapsedColumns.pronto ? (
              <div
                onClick={() => toggleColumn('pronto')}
                className="bg-neutral-900/90 hover:bg-neutral-850 border border-neutral-800 hover:border-purple-400/50 rounded-2xl p-4 shadow-md cursor-pointer transition flex items-center justify-between group"
              >
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 bg-purple-400 rounded-full"></span>
                  <h3 className="text-xs font-black uppercase text-purple-400">
                    Prontos no Balcão
                  </h3>
                  <span className="bg-purple-400/10 text-purple-400 px-2 py-0.5 rounded-full text-[10px] font-black border border-purple-400/20">
                    {countByStatus('Pronto')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-neutral-500 group-hover:text-purple-400 text-[10px] font-bold uppercase">
                  <span>Toque p/ expandir</span>
                  <ChevronDown className="w-4 h-4" />
                </div>
              </div>
            ) : (
              <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 flex flex-col min-h-[160px] max-h-[720px] shadow-lg">
                <div
                  onClick={() => toggleColumn('pronto')}
                  className="flex justify-between items-center mb-3 pb-2 border-b border-neutral-800 cursor-pointer select-none group"
                  title="Clique para recolher esta tela"
                >
                  <h3 className="text-xs font-black uppercase text-purple-400 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 bg-purple-400 rounded-full"></span>
                    Prontos no Balcão
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="bg-purple-400/10 text-purple-400 px-2 py-0.5 rounded-full text-[10px] font-black border border-purple-400/20">
                      {countByStatus('Pronto')}
                    </span>
                    <button
                      type="button"
                      className="text-neutral-500 group-hover:text-white p-0.5 rounded hover:bg-neutral-800 transition"
                      title="Minimizar tela"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex-grow overflow-y-auto space-y-3 pr-1">
                {visibleOrders('Pronto').map((order) => {
                  const expanded = isOrderExpanded(order.id);
                  return (
                    <div
                      key={order.id}
                      onClick={() => toggleExpandOrder(order.id)}
                      className="bg-[#141414] border border-purple-500/50 hover:border-purple-400 p-3.5 rounded-2xl space-y-2.5 transition shadow-lg cursor-pointer relative group"
                    >
                      {/* 1. NÚMERO DE ORDEM (ORDEM DE CHEGADA) & TOTAL */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-purple-500 text-white font-black text-xs sm:text-sm tracking-wider shadow">
                            <span>📋</span>
                            <span>ORDEM #{padOrderId(order.id)}</span>
                          </span>
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-lg bg-neutral-900 border border-neutral-700 text-neutral-300">
                            {order.origin}
                          </span>
                          {order.paid ? (
                            <span className="text-[9px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 px-2 py-0.5 rounded-md font-bold uppercase">
                              Pago
                            </span>
                          ) : (
                            <span className="text-[9px] bg-red-500/20 text-red-400 border border-red-500/40 px-2 py-0.5 rounded-md font-bold uppercase">
                              Pendente
                            </span>
                          )}
                        </div>
                        <span className="text-xs sm:text-sm font-black text-amber-400 font-mono">
                          {formatCurrency(order.total)}
                        </span>
                      </div>

                      {/* 2. NOME DO CLIENTE & CONTATO RESUMIDO */}
                      <div className="flex items-center justify-between text-xs text-neutral-300 gap-2 truncate">
                        <span className="font-black text-white uppercase truncate flex items-center gap-1.5">
                          <span>👤</span>
                          <span className="truncate">{order.clientName}</span>
                        </span>
                        <span className="text-[11px] text-neutral-400 font-mono shrink-0">
                          {order.deliveryDetails?.phone ? `📞 ${order.deliveryDetails.phone}` : ''}
                        </span>
                      </div>

                      {/* 3. DETALHES COMPLETOS AO EXPANDIR */}
                      {expanded ? (
                        <div className="space-y-2 pt-2 border-t border-neutral-800 animate-in fade-in duration-200">
                          {/* Contato com WhatsApp */}
                          <div className="flex items-center justify-between text-xs bg-neutral-900/90 px-3 py-1.5 rounded-xl border border-neutral-800">
                            <div className="flex items-center gap-2 min-w-0">
                              <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              <span className="text-neutral-200 font-bold font-mono text-xs truncate">
                                {order.deliveryDetails?.phone || '(Sem telefone)'}
                              </span>
                            </div>
                            {order.deliveryDetails?.phone && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  sendWhatsAppNotification(order);
                                }}
                                className="text-[10px] bg-emerald-600 hover:bg-emerald-500 text-white px-2 py-0.5 rounded-md font-bold uppercase transition flex items-center gap-1 cursor-pointer shrink-0 ml-2"
                                title="Avisar que está PRONTO no WhatsApp"
                              >
                                <MessageSquare className="w-3 h-3" /> Avisar Pronto
                              </button>
                            )}
                          </div>

                          {/* Endereço */}
                          <div className="flex items-start gap-2 text-xs text-neutral-300 bg-neutral-900/60 p-2 rounded-xl border border-neutral-800/80">
                            <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                            <div className="flex-1 min-w-0 text-xs">
                              {order.origin === 'Delivery' ? (
                                <span>{order.deliveryDetails?.address}, nº {order.deliveryDetails?.number} — {order.deliveryDetails?.neighborhood}</span>
                              ) : order.origin.toLowerCase().includes('mesa') ? (
                                <span className="text-amber-300 font-bold">🍽️ {order.origin}</span>
                              ) : (
                                <span className="text-sky-300 font-bold">🏪 Retirada no Balcão</span>
                              )}
                            </div>
                          </div>

                          {/* Itens */}
                          <div className="space-y-1.5 text-[11px] text-neutral-300 bg-neutral-900/90 p-2.5 rounded-xl border border-neutral-800">
                            {order.items.map((it, idx) => (
                              <div key={idx} className="flex justify-between font-bold text-xs">
                                <span>{it.quantity}x {it.name}</span>
                                <span className="text-neutral-400 font-mono">{formatCurrency(it.price * it.quantity)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between text-[10px] text-neutral-400 font-bold uppercase pt-0.5">
                          <span className="truncate">
                            {order.items.reduce((acc, i) => acc + i.quantity, 0)} itens • {order.origin}
                          </span>
                          <span className="text-neutral-500 group-hover:text-purple-400 text-[9px] shrink-0 ml-1">Toque p/ ver ➔</span>
                        </div>
                      )}

                      {/* 4. AÇÕES */}
                      <div className="flex gap-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
                        {order.origin === 'Delivery' ? (
                          <button
                            type="button"
                            onClick={() => handleAdvanceStatus(order)}
                            className="flex-grow bg-purple-600 hover:bg-purple-500 text-white text-xs font-black py-2 px-2.5 rounded-xl transition flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                          >
                            <Send className="w-4 h-4 stroke-[2.5]" /> Saiu p/ Entrega
                          </button>
                        ) : order.origin.toLowerCase().includes('mesa') ? (
                          (() => {
                            const tableNum = order.origin.replace(/\D/g, '');
                            const matchedTable = tables.find(t => t.number.replace(/\D/g, '') === tableNum || t.number === tableNum || t.name === order.origin);
                            const isBillRequested = matchedTable?.billRequested || false;

                            if (isBillRequested) {
                              return (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTablePaymentModal({
                                      isOpen: true,
                                      order,
                                      table: matchedTable || null,
                                      paymentMethod: 'PIX',
                                      amountReceived: '',
                                    });
                                  }}
                                  className="flex-grow bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black py-2 px-2.5 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-950/60 animate-pulse border border-emerald-400"
                                >
                                  <DollarSign className="w-4 h-4 stroke-[2.5]" /> Receber Conta & Baixa
                                </button>
                              );
                            }

                            return (
                              <div className="flex items-center gap-1.5 flex-grow">
                                <button
                                  type="button"
                                  onClick={() => handleMarkDeliveredToTable(order)}
                                  className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-amber-300 text-[11px] font-bold py-2 px-2 rounded-xl transition flex items-center justify-center gap-1 cursor-pointer border border-neutral-700/70"
                                  title="Marcar prato como entregue à mesa"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" /> Servido
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTablePaymentModal({
                                      isOpen: true,
                                      order,
                                      table: matchedTable || null,
                                      paymentMethod: 'PIX',
                                      amountReceived: '',
                                    });
                                  }}
                                  className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black py-2 px-2 rounded-xl transition flex items-center justify-center gap-1 cursor-pointer shadow-md shadow-emerald-950/40"
                                  title="Receber pagamento da mesa e dar baixa"
                                >
                                  <DollarSign className="w-3.5 h-3.5" /> Receber / Pago
                                </button>
                              </div>
                            );
                          })()
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAdvanceStatus(order)}
                            className="flex-grow bg-purple-600 hover:bg-purple-500 text-white text-xs font-black py-2 px-2.5 rounded-xl transition flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                          >
                            <CheckCircle2 className="w-4 h-4 stroke-[2.5]" /> Finalizar Retirada
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handlePrintOrder(order)}
                          className="bg-neutral-800 hover:bg-neutral-700 text-neutral-300 p-2 rounded-xl text-xs cursor-pointer"
                          title="Imprimir Comanda"
                        >
                          <Printer className="w-4 h-4 text-amber-400" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleExpandOrder(order.id)}
                          className="bg-neutral-800 hover:bg-neutral-700 text-neutral-300 px-2 py-2 rounded-xl text-xs cursor-pointer"
                        >
                          {expanded ? <ChevronUp className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  );
                })}

                {moreButton('Pronto')}
                {getOrdersByStatus('Pronto').length === 0 && (
                  <div className="py-10 text-center text-neutral-600 space-y-2">
                    <Clock className="w-6 h-6 mx-auto opacity-50" />
                    <p className="text-xs font-medium">Nenhum pedido aguardando saída.</p>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); toggleColumn('pronto'); }}
                      className="text-[10px] text-purple-400 hover:underline uppercase font-bold"
                    >
                      Minimizar tela
                    </button>
                  </div>
                )}
              </div>
            </div>
            )}

            {/* Column 4: CONCLUÍDOS / EM TRÂNSITO */}
            {collapsedColumns.concluido ? (
              <div
                onClick={() => toggleColumn('concluido')}
                className="bg-neutral-900/90 hover:bg-neutral-850 border border-neutral-800 hover:border-emerald-400/50 rounded-2xl p-4 shadow-md cursor-pointer transition flex items-center justify-between group"
              >
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 bg-emerald-400 rounded-full"></span>
                  <h3 className="text-xs font-black uppercase text-emerald-400">
                    Concluídos / Em Trânsito
                  </h3>
                  <span className="bg-emerald-400/10 text-emerald-400 px-2 py-0.5 rounded-full text-[10px] font-black border border-emerald-400/20">
                    {getFinishedOrDeliveringOrders().length}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-neutral-500 group-hover:text-emerald-400 text-[10px] font-bold uppercase">
                  <span>Toque p/ expandir</span>
                  <ChevronDown className="w-4 h-4" />
                </div>
              </div>
            ) : (
              <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 flex flex-col min-h-[160px] max-h-[720px] shadow-lg">
                <div
                  onClick={() => toggleColumn('concluido')}
                  className="flex justify-between items-center mb-3 pb-2 border-b border-neutral-800 cursor-pointer select-none group"
                  title="Clique para recolher esta tela"
                >
                  <h3 className="text-xs font-black uppercase text-emerald-400 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 bg-emerald-400 rounded-full"></span>
                    Concluídos / Em Trânsito
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="bg-emerald-400/10 text-emerald-400 px-2 py-0.5 rounded-full text-[10px] font-black border border-emerald-400/20">
                      {getFinishedOrDeliveringOrders().length}
                    </span>
                    <button
                      type="button"
                      className="text-neutral-500 group-hover:text-white p-0.5 rounded hover:bg-neutral-800 transition"
                      title="Minimizar tela"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex-grow overflow-y-auto space-y-3 pr-1">
                {visibleOrders('saida').map((order) => {
                  const expanded = isOrderExpanded(order.id);
                  return (
                    <div
                      key={order.id}
                      onClick={() => toggleExpandOrder(order.id)}
                      className="bg-neutral-950 border border-neutral-800 p-3 rounded-2xl space-y-2 opacity-90 hover:opacity-100 transition shadow cursor-pointer group"
                    >
                      {/* 1. NÚMERO DE ORDEM (ORDEM DE CHEGADA) & TOTAL */}
                      <div className="flex justify-between items-start">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-neutral-800 text-neutral-200 font-bold text-xs font-mono">
                            ORDEM #{padOrderId(order.id)}
                          </span>
                          <span className="text-[10px] font-bold text-neutral-400">{order.origin}</span>
                        </div>
                        <span className="text-xs font-black text-neutral-300 font-mono">
                          {formatCurrency(order.total)}
                        </span>
                      </div>

                      {/* 2. NOME & CONTATO RESUMIDO */}
                      <div className="flex items-center justify-between text-xs text-neutral-300 gap-2 truncate">
                        <span className="font-bold text-white truncate">👤 {order.clientName}</span>
                        {order.deliveryDetails?.phone && (
                          <span className="text-[11px] text-neutral-400 font-mono shrink-0">📞 {order.deliveryDetails.phone}</span>
                        )}
                      </div>

                      {/* 3. DETALHES AO EXPANDIR */}
                      {expanded && (
                        <div className="space-y-1.5 pt-2 border-t border-neutral-800 text-xs text-neutral-300 animate-in fade-in duration-200">
                          {order.origin === 'Delivery' && order.deliveryDetails?.address && (
                            <p className="text-[11px] text-neutral-400">
                              📍 {order.deliveryDetails.address}, {order.deliveryDetails.number} — {order.deliveryDetails.neighborhood}
                            </p>
                          )}
                          <div className="space-y-1 pt-1">
                            {order.items.map((it, idx) => (
                              <div key={idx} className="flex justify-between text-[11px]">
                                <span>{it.quantity}x {it.name}</span>
                                <span className="font-mono text-neutral-400">{formatCurrency(it.price * it.quantity)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 4. STATUS DA ENTREGA & AÇÕES */}
                      <div className="flex items-center justify-between text-[11px] pt-1 gap-1" onClick={(e) => e.stopPropagation()}>
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                            order.status === 'Finalizado'
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                              : 'bg-amber-950 text-amber-400 border border-amber-800'
                          }`}
                        >
                          {order.status} {order.entregadorId && `• ${entregadores.find(e => e.id === order.entregadorId)?.name || 'Entregador'}`}
                        </span>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handlePrintOrder(order)}
                            className="bg-neutral-800 hover:bg-neutral-700 text-neutral-300 p-1.5 rounded-lg text-xs"
                            title="Reimprimir Comanda"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>

                          {order.status === 'Saiu para Entrega' && (
                            <button
                              type="button"
                              onClick={() => setAssignModal({ isOpen: true, order, selectedEntregadorId: order.entregadorId || (entregadores[0]?.id || '') })}
                              className="bg-purple-600 hover:bg-purple-500 text-white px-2 py-1 rounded-lg font-bold text-[10px]"
                              title="Alterar Entregador"
                            >
                              Entregador
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => toggleExpandOrder(order.id)}
                            className="bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white p-1.5 rounded-lg text-xs"
                            title={expanded ? 'Recolher' : 'Expandir'}
                          >
                            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {moreButton('saida')}
                {getFinishedOrDeliveringOrders().length === 0 && (
                  <div className="py-10 text-center text-neutral-600 space-y-2">
                    <Clock className="w-6 h-6 mx-auto opacity-50" />
                    <p className="text-xs font-medium">Nenhum pedido concluído hoje.</p>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); toggleColumn('concluido'); }}
                      className="text-[10px] text-emerald-400 hover:underline uppercase font-bold"
                    >
                      Minimizar tela
                    </button>
                  </div>
                )}
              </div>
            </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'entregas' && (
        <EntregasPanel
          orders={orders}
          entregadores={entregadores}
          onUpdateOrders={onUpdateOrders}
          onUpdateOrderStatus={onUpdateOrderStatus}
        />
      )}
      
      {activeTab === 'pedidos-recebidos' && (
        <PedidosRecebidosPanel
          orders={orders}
          pixConfig={pixConfig}
          onUpdateOrders={onUpdateOrders}
          onPrintOrder={handlePrintOrder}
          onSelectOrderDetails={setSelectedOrderDetails}
        />
      )}
      
      {activeTab === 'entregadores' && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
          <EntregadoresPanel orders={orders} entregadores={entregadores} onUpdateOrders={onUpdateOrders} />
        </div>
      )}

      {activeTab === 'caixa' && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
          <CaixaBalcaoPanel caixa={caixa || null} currentUser={currentUser || null} onUpdateCaixa={onUpdateCaixa} />
        </div>
      )}

      {/* Manual Order Modal */}
      <ManualOrderModal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
        products={products}
        categories={categories}
        onSubmitOrder={onAddManualOrder}
      />

      {/* Print Receipt Modal */}
      <PrintReceiptModal
        isOpen={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        title={printTitle}
        htmlContent={printHtml}
        order={printOrderObj}
      />

      {/* Order Details Modal */}
      {selectedOrderDetails && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 no-print">
          <div className="bg-neutral-900 border border-neutral-800 w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
              <h3 className="text-base font-black text-white uppercase">
                Detalhes do Pedido #{padOrderId(selectedOrderDetails.id)}
              </h3>
              <button
                onClick={() => setSelectedOrderDetails(null)}
                className="text-neutral-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-neutral-300">
              <p>
                <strong>Data/Hora:</strong> {selectedOrderDetails.dateTime}
              </p>
              <p>
                <strong>Cliente:</strong> {selectedOrderDetails.clientName}
              </p>
              <p>
                <strong>Origem:</strong> {selectedOrderDetails.origin}
              </p>
              <p>
                <strong>Pagamento:</strong> {selectedOrderDetails.paymentMethod}
              </p>
              <p>
                <strong>Status:</strong>{' '}
                <span className="font-bold text-amber-400">
                  {selectedOrderDetails.status}
                </span>
              </p>

              {selectedOrderDetails.deliveryDetails && (
                <div className="bg-neutral-950 p-3 rounded-xl border border-neutral-800 space-y-1 mt-2">
                  <p className="font-bold uppercase text-[10px] text-neutral-400">
                    Dados de Entrega:
                  </p>
                  <p>
                    Endereço: {selectedOrderDetails.deliveryDetails.address}, Nº{' '}
                    {selectedOrderDetails.deliveryDetails.number}
                  </p>
                  <p>Bairro: {selectedOrderDetails.deliveryDetails.neighborhood}</p>
                  {selectedOrderDetails.deliveryDetails.reference && (
                    <p>Ponto de Ref: {selectedOrderDetails.deliveryDetails.reference}</p>
                  )}
                  <p>WhatsApp: {selectedOrderDetails.deliveryDetails.phone}</p>
                </div>
              )}

              <div className="border-t border-neutral-800 pt-3">
                <p className="font-bold uppercase text-[10px] text-neutral-400 mb-2">
                  Itens Solicitados:
                </p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {selectedOrderDetails.items.map((it, idx) => (
                    <div
                      key={idx}
                      className="flex flex-col bg-neutral-950 p-2 rounded-lg">
                      <div className="flex justify-between">
                        <span>
                          {it.quantity}x {it.name}
                        </span>
                        <span className="font-bold text-amber-400">
                          {formatCurrency((it.price + (it.addons || []).reduce((a, b) => a + (b.price * b.quantity), 0)) * it.quantity)}
                        </span>
                      </div>
                      {it.addons && it.addons.length > 0 && (
                        <div className="pl-3 text-[10px] text-neutral-400 mt-1 space-y-0.5 border-t border-neutral-800 pt-1">
                          {it.addons.map((a, aidx) => (
                            <div key={aidx} className="flex justify-between">
                              <span>+ {a.quantity}x {a.name}</span>
                              <span>{formatCurrency(a.price * a.quantity)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-between text-sm font-black text-white border-t border-neutral-800 pt-2">
                <span>Total</span>
                <span className="text-amber-400">
                  {formatCurrency(selectedOrderDetails.total)}
                </span>
              </div>
            </div>

            {selectedOrderDetails.deliveryDetails?.phone && (
              <button
                onClick={() => sendWhatsAppNotification(selectedOrderDetails)}
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 border border-emerald-500/30">
                <MessageSquare className="w-4 h-4" /> Notificar Cliente no WhatsApp
              </button>
            )}

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => handlePrintOrder(selectedOrderDetails)}
                className="flex-grow bg-red-600 hover:bg-red-700 text-white py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2">
                <Printer className="w-4 h-4" /> Imprimir Comanda
              </button>
              {onDeleteOrder && (
                <button
                  onClick={() => {
                    handleDeleteOrderClick(selectedOrderDetails);
                    setSelectedOrderDetails(null);
                  }}
                  className="bg-red-950/60 hover:bg-red-900 text-red-400 border border-red-800/60 px-3 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5"
                  title="Excluir Pedido">
                      <Trash2 className="w-4 h-4" /> Excluir
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      
      {acceptModalOpen.isOpen && acceptModalOpen.order && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 no-print">
          <div className="bg-neutral-900 border border-neutral-800 w-full max-w-sm rounded-3xl p-6 shadow-2xl">
            <h3 className="text-white font-black text-lg mb-2 text-center uppercase">Aceitar Pedido #{padOrderId(acceptModalOpen.order.id)}</h3>
            <p className="text-neutral-400 text-xs mb-6 text-center">Confirme se o pagamento já foi efetuado antes de imprimir a comanda.</p>
            
            <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333] mb-6 space-y-2 text-xs">
              <p className="flex justify-between"><span className="text-neutral-500 font-bold">Cliente:</span> <span className="text-white font-bold">{acceptModalOpen.order.clientName}</span></p>
              <p className="flex justify-between"><span className="text-neutral-500 font-bold">Forma:</span> <span className="text-white font-bold">{acceptModalOpen.order.paymentMethod}</span></p>
              <p className="flex justify-between"><span className="text-neutral-500 font-bold">Total:</span> <span className="text-emerald-400 font-black">{formatCurrency(acceptModalOpen.order.total)}</span></p>
            </div>

            <div className="flex gap-2">
              <button 
                onClick={() => confirmAcceptOrder(acceptModalOpen.order!, false)} 
                className="flex-1 bg-amber-600/90 hover:bg-amber-500 text-white py-3 rounded-xl font-bold text-xs uppercase flex items-center justify-center gap-1.5 shadow-lg border border-amber-500/50">
                <AlertCircle className="w-4 h-4" /> Pendente
              </button>
              <button 
                onClick={() => confirmAcceptOrder(acceptModalOpen.order!, true)} 
                className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white py-3 rounded-xl font-bold text-xs uppercase flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-950/40 border border-emerald-500/30">
                <CheckCircle2 className="w-4 h-4" /> Pago
              </button>
            </div>
            
            <button 
              onClick={() => setAcceptModalOpen({ isOpen: false, order: null })} 
              className="w-full mt-4 text-neutral-500 hover:text-white text-xs font-bold uppercase py-2">
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Cancel / Delete Order Custom Modal */}
      {cancelOrderModal.isOpen && cancelOrderModal.order && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 no-print">
          <div className="bg-neutral-900 border border-neutral-800 w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <h3 className="text-sm font-black uppercase text-red-500 flex items-center gap-2">
                <Trash2 className="w-5 h-5" /> Cancelar / Excluir Pedido #{padOrderId(cancelOrderModal.order.id)}
              </h3>
              <button
                onClick={() => setCancelOrderModal({ isOpen: false, order: null, reason: '' })}
                className="text-neutral-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-neutral-950 p-3 rounded-xl border border-neutral-800/80 text-xs text-neutral-300 space-y-1">
              <p><strong className="text-white">Cliente:</strong> {cancelOrderModal.order.clientName}</p>
              <p><strong className="text-white">Origem:</strong> {cancelOrderModal.order.origin}</p>
              <p><strong className="text-white">Total:</strong> <span className="text-amber-400 font-bold">{formatCurrency(cancelOrderModal.order.total)}</span></p>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-400 uppercase mb-1">
                Motivo / Observação do Cancelamento (Salvo no Histórico):
              </label>
              <textarea
                value={cancelOrderModal.reason}
                onChange={(e) => setCancelOrderModal((prev) => ({ ...prev, reason: e.target.value }))}
                placeholder="Ex: Desistência do cliente, erro no lançamento, etc."
                rows={3}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCancelOrderModal({ isOpen: false, order: null, reason: '' })}
                className="w-1/2 bg-neutral-800 text-neutral-300 py-2.5 rounded-xl text-xs font-bold hover:bg-neutral-700 transition"
                >
                Voltar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onDeleteOrder && cancelOrderModal.order) {
                    const finalReason = cancelOrderModal.reason.trim() || 'Cancelado pelo operador';
                    onDeleteOrder(cancelOrderModal.order.id, finalReason);
                  }
                  setCancelOrderModal({ isOpen: false, order: null, reason: '' });
                  setSelectedOrderDetails(null);
                }}
                className="w-1/2 bg-red-600 hover:bg-red-700 text-white py-2.5 rounded-xl text-xs font-black uppercase transition shadow-lg shadow-red-900/30 flex items-center justify-center gap-1.5">
                <Trash2 className="w-4 h-4" /> Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign Entregador Modal */}
      {assignModal.isOpen && assignModal.order && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-neutral-900 border border-purple-900/30 w-full max-w-sm rounded-2xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-black text-purple-400 uppercase tracking-tight flex items-center gap-2">
              <Send className="w-5 h-5" /> Despachar Pedido
            </h3>
            <p className="text-xs text-neutral-300">
              Selecione o entregador responsável pelo pedido <strong className="text-white">#{padOrderId(assignModal.order.id)}</strong> de <strong className="text-white">{assignModal.order.clientName}</strong>.
            </p>

            <div>
              <label className="text-[10px] font-bold text-neutral-400 uppercase block mb-1">
                Entregador
              </label>
              <select
                value={assignModal.selectedEntregadorId}
                onChange={(e) => setAssignModal({ ...assignModal, selectedEntregadorId: e.target.value })}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500"
              >
                {entregadores.map(e => (
                  <option key={e.id} value={e.id}>{e.name}</option>
                ))}
              </select>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAssignModal({ isOpen: false, order: null, selectedEntregadorId: '' })}
                className="w-1/2 bg-neutral-800 text-neutral-300 py-2.5 rounded-xl text-xs font-bold hover:bg-neutral-700 transition"
                >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmAssign}
                className="w-1/2 bg-purple-600 hover:bg-purple-700 text-white py-2.5 rounded-xl text-xs font-black uppercase transition shadow-lg shadow-purple-900/30 flex items-center justify-center gap-1.5"
                >
                <Send className="w-4 h-4" /> Despachar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table Payment & Baixa Modal */}
      {tablePaymentModal.isOpen && tablePaymentModal.order && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-neutral-900 border border-emerald-500/30 w-full max-w-md rounded-3xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-800">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
                  <DollarSign className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-base font-black text-white uppercase tracking-tight">
                    Receber Pagamento & Baixa
                  </h3>
                  <p className="text-xs text-neutral-400">
                    {tablePaymentModal.order.origin} • Cliente: <strong className="text-neutral-200">{tablePaymentModal.order.clientName}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTablePaymentModal({ isOpen: false, order: null, table: null, paymentMethod: 'PIX', amountReceived: '' })}
                className="text-neutral-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Total Banner */}
            <div className="bg-neutral-950 p-4 rounded-2xl border border-neutral-800 flex justify-between items-center">
              <span className="text-xs font-bold uppercase text-neutral-400">Total a Receber:</span>
              <span className="text-2xl font-black text-emerald-400 font-mono">
                {formatCurrency(tablePaymentModal.order.total)}
              </span>
            </div>

            {/* Payment Method Selector */}
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-neutral-400 uppercase block">
                Forma de Pagamento
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['PIX', 'Dinheiro', 'Cartão de Débito', 'Cartão de Crédito'] as PaymentMethod[]).map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setTablePaymentModal(prev => ({ ...prev, paymentMethod: method }))}
                    className={`py-2 px-3 rounded-xl text-xs font-black uppercase transition border cursor-pointer ${
                      tablePaymentModal.paymentMethod === method
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-md shadow-emerald-950/40'
                        : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-neutral-700'
                    }`}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>

            {/* Cash details if Dinheiro */}
            {tablePaymentModal.paymentMethod === 'Dinheiro' && (
              <div className="space-y-3 bg-neutral-950/80 p-3.5 rounded-2xl border border-neutral-800">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] font-bold text-neutral-400 uppercase">
                    Valor Recebido em Dinheiro:
                  </label>
                  {(() => {
                    const total = tablePaymentModal.order.total;
                    const rec = parseFloat(tablePaymentModal.amountReceived.replace(',', '.')) || 0;
                    const troco = rec > total ? rec - total : 0;
                    return (
                      <span className="text-xs font-black text-amber-400 font-mono">
                        Troco: {formatCurrency(troco)}
                      </span>
                    );
                  })()}
                </div>

                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-neutral-400 text-xs font-bold font-mono">R$</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={tablePaymentModal.order.total.toFixed(2).replace('.', ',')}
                    value={tablePaymentModal.amountReceived}
                    onChange={(e) => setTablePaymentModal(prev => ({ ...prev, amountReceived: e.target.value }))}
                    className="w-full bg-neutral-900 border border-neutral-700 rounded-xl pl-9 pr-3 py-2 text-sm text-white font-mono font-bold focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setTablePaymentModal(prev => ({ ...prev, amountReceived: tablePaymentModal.order!.total.toFixed(2).replace('.', ',') }))}
                    className="text-[10px] font-bold bg-neutral-800 hover:bg-neutral-700 text-neutral-300 px-2 py-1 rounded-lg border border-neutral-700 cursor-pointer"
                  >
                    Valor Exato
                  </button>
                  {[50, 100, 150, 200].map(val => (
                    val >= tablePaymentModal.order!.total && (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setTablePaymentModal(prev => ({ ...prev, amountReceived: val.toFixed(2).replace('.', ',') }))}
                        className="text-[10px] font-bold bg-neutral-800 hover:bg-neutral-700 text-neutral-300 px-2 py-1 rounded-lg border border-neutral-700 cursor-pointer"
                      >
                        R$ {val},00
                      </button>
                    )
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTablePaymentModal({ isOpen: false, order: null, table: null, paymentMethod: 'PIX', amountReceived: '' })}
                className="w-1/3 bg-neutral-800 text-neutral-300 py-3 rounded-2xl text-xs font-bold hover:bg-neutral-700 transition cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleConfirmTablePayment}
                className="w-2/3 bg-emerald-600 hover:bg-emerald-500 text-white py-3 rounded-2xl text-xs font-black uppercase transition shadow-lg shadow-emerald-950/60 flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
              >
                <CheckCircle2 className="w-4 h-4" /> Confirmar Pagamento & Baixa
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
