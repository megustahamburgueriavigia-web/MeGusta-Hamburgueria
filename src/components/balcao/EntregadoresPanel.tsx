import React, { useState, useMemo } from 'react';
import { Order, Entregador, OrderStatus } from '../../types';
import { formatCurrency, padOrderId } from '../../lib/printer';
import { Search, CheckCircle2, AlertCircle, Eye } from 'lucide-react';
import { ViewOrderModal } from '../admin/ViewOrderModal';

interface EntregadoresPanelProps {
  orders: Order[];
  entregadores: Entregador[];
  onUpdateOrders?: (orders: Order | Order[]) => void;
}

export const EntregadoresPanel: React.FC<EntregadoresPanelProps> = ({ orders, entregadores, onUpdateOrders }) => {
  const [filterEntregador, setFilterEntregador] = useState<string>('all');
  const [filterDate, setFilterDate] = useState<string>(''); // YYYY-MM-DD
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [tokenInputModal, setTokenInputModal] = useState<{ isOpen: boolean; order: Order | null; input: string; error: string }>({ isOpen: false, order: null, input: '', error: '' });

  const filteredOrders = useMemo(() => {
    const now = new Date();
    const shiftStart = new Date(now);
    if (now.getHours() < 6) {
      shiftStart.setDate(shiftStart.getDate() - 1);
    }
    shiftStart.setHours(6, 0, 0, 0);
    const shiftStartTime = shiftStart.getTime();

    return orders.filter(o => {
      // 1. Apenas pedidos de Delivery
      const isDelivery = o.origin.toLowerCase().includes('delivery') && !o.origin.toLowerCase().includes('balcão');
      if (!isDelivery) return false;
      
      // 2. Apenas do turno atual (a partir das 06:00)
      if (o.id < shiftStartTime) return false;
      
      if (o.status === 'Arquivado') return false;

      // 4. Filtro por entregador, se selecionado
      if (filterEntregador !== 'all' && o.entregadorId !== filterEntregador) return false;
      
      if (filterDate) {
        // dateTime format is 'DD/MM/YYYY — HH:MM'
        const datePart = o.dateTime.split(' — ')[0]; // DD/MM/YYYY
        if (datePart) {
          const [day, month, year] = datePart.split('/');
          const orderDate = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
          if (orderDate !== filterDate) return false;
        }
      }
      return true;
    }).sort((a, b) => b.id - a.id);
  }, [orders, filterEntregador, filterDate]);

  const handleConfirmDelivery = (e: React.FormEvent) => {
    e.preventDefault();
    const { order, input } = tokenInputModal;
    if (!order || !onUpdateOrders) return;
    
    if (input.trim() !== order.deliveryToken) {
      setTokenInputModal(prev => ({ ...prev, error: 'Código inválido. Verifique com o cliente.' }));
      return;
    }
    
    const updatedOrder = { ...order, status: 'Finalizado' as OrderStatus, paid: true };
    onUpdateOrders(updatedOrder);
    setTokenInputModal({ isOpen: false, order: null, input: '', error: '' });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <select
          value={filterEntregador}
          onChange={(e) => setFilterEntregador(e.target.value)}
          className="bg-[#1a1a1a] border border-[#333] rounded-lg px-3 py-2 text-xs text-white focus:outline-none"
        >
          <option value="all">Todos os Entregadores</option>
          {entregadores.map(e => (
            <option key={e.id} value={e.id}>{e.name}</option>
          ))}
        </select>
        
        <input
          type="date"
          value={filterDate}
          onChange={(e) => setFilterDate(e.target.value)}
          className="bg-[#1a1a1a] border border-[#333] rounded-lg px-3 py-2 text-xs text-white focus:outline-none [color-scheme:dark]"
        />
        <button onClick={() => setFilterDate('')} className="bg-neutral-800 text-neutral-300 px-3 py-2 rounded-lg text-xs hover:bg-neutral-700 transition">
          Limpar Data
        </button>
      </div>

      <div className="bg-[#1a1a1a] rounded-xl border border-[#333] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#333] bg-[#222]">
                <th className="p-3 text-[10px] uppercase font-bold text-neutral-400">Pedido</th>
                <th className="p-3 text-[10px] uppercase font-bold text-neutral-400">Data</th>
                <th className="p-3 text-[10px] uppercase font-bold text-neutral-400">Entregador</th>
                <th className="p-3 text-[10px] uppercase font-bold text-neutral-400">Valor</th>
                <th className="p-3 text-[10px] uppercase font-bold text-neutral-400">Status</th>
                <th className="p-3 text-[10px] uppercase font-bold text-neutral-400 text-center">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-xs text-neutral-500">Nenhum pedido encontrado.</td>
                </tr>
              ) : filteredOrders.map(order => {
                const entregador = entregadores.find(e => e.id === order.entregadorId);
                return (
                  <tr key={order.id} className="border-b border-[#333] hover:bg-neutral-900/50">
                    <td className="p-3 text-xs font-bold text-white">#{padOrderId(order.id)}</td>
                    <td className="p-3 text-[11px] text-neutral-400">{order.dateTime}</td>
                    <td className="p-3 text-xs text-neutral-300">{entregador?.name || 'Desconhecido'}</td>
                    <td className="p-3 text-xs font-bold text-emerald-400">{formatCurrency(order.total)}</td>
                    <td className="p-3">
                      {order.status === 'Finalizado' ? (
                        <span className="bg-emerald-900/50 text-emerald-400 border border-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold uppercase flex items-center gap-1 w-max">
                          <CheckCircle2 className="w-3 h-3" /> Entregue
                        </span>
                      ) : order.status === 'Saiu para Entrega' ? (
                        <span className="bg-amber-900/50 text-amber-400 border border-amber-800 px-2 py-0.5 rounded text-[10px] font-bold uppercase flex items-center gap-1 w-max">
                          <AlertCircle className="w-3 h-3" /> Em Rota
                        </span>
                      ) : order.status === 'Cancelado' ? (
                        <span className="bg-red-900/50 text-red-400 border border-red-800 px-2 py-0.5 rounded text-[10px] font-bold uppercase flex items-center gap-1 w-max">
                          Cancelado
                        </span>
                      ) : (
                        <span className="bg-sky-900/50 text-sky-400 border border-sky-800 px-2 py-0.5 rounded text-[10px] font-bold uppercase flex items-center gap-1 w-max">
                          {order.status}
                        </span>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => setViewingOrder(order)}
                          className="bg-neutral-800 hover:bg-neutral-700 text-sky-400 font-bold px-2 py-1.5 rounded text-[10px] uppercase transition flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> Ver
                        </button>
                        {order.status === 'Saiu para Entrega' && order.entregadorId && (
                          <button
                            onClick={() => setTokenInputModal({ isOpen: true, order, input: '', error: '' })}
                            className="bg-emerald-600 hover:bg-emerald-500 text-white px-2 py-1.5 rounded text-[10px] font-bold uppercase transition"
                          >
                            Validar Token
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {viewingOrder && (
        <ViewOrderModal order={viewingOrder} onClose={() => setViewingOrder(null)} />
      )}
      {tokenInputModal.isOpen && tokenInputModal.order && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-neutral-900 border border-neutral-800 w-full max-w-sm rounded-2xl p-6 shadow-2xl">
            <h3 className="text-white font-black text-lg mb-2">Validar Entrega (Balcão)</h3>
            <p className="text-neutral-400 text-xs mb-4">Insira o código de segurança de 4 dígitos informado pelo cliente para o Pedido #{padOrderId(tokenInputModal.order.id)}.</p>
            <form onSubmit={handleConfirmDelivery} className="space-y-4">
              <input
                type="text"
                maxLength={4}
                value={tokenInputModal.input}
                onChange={e => setTokenInputModal(prev => ({ ...prev, input: e.target.value.replace(/\D/g, '') }))}
                className="w-full bg-[#1a1a1a] border border-[#333] text-center text-3xl tracking-widest font-black text-white p-4 rounded-xl focus:outline-none focus:border-emerald-500"
                placeholder="0000"
                autoFocus
              />
              {tokenInputModal.error && <p className="text-red-400 text-xs font-bold text-center">{tokenInputModal.error}</p>}
              <div className="flex gap-2">
                <button type="button" onClick={() => setTokenInputModal({ isOpen: false, order: null, input: '', error: '' })} className="flex-1 bg-neutral-800 text-white py-3 rounded-xl font-bold text-xs uppercase hover:bg-neutral-700">Cancelar</button>
                <button type="submit" disabled={tokenInputModal.input.length !== 4} className="flex-1 bg-emerald-600 disabled:opacity-50 text-white py-3 rounded-xl font-bold text-xs uppercase hover:bg-emerald-500">Confirmar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
