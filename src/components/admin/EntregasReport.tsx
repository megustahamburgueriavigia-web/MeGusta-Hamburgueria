import React, { useState } from 'react';
import { Order, Entregador } from '../../types';
import { ViewOrderModal } from './ViewOrderModal';
import { Search, Printer, Truck, FileText, CheckCircle2, XCircle, X, Eye } from 'lucide-react';
import { formatCurrency, padOrderId } from '../../lib/printer';

interface EntregasReportProps {
  orders: Order[];
  entregadores: Entregador[];
  onUpdateOrders: (orders: Order | Order[]) => void;
}

export const EntregasReport: React.FC<EntregasReportProps> = ({ orders, entregadores, onUpdateOrders }) => {
  const [filterMonth, setFilterMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [filterDay, setFilterDay] = useState(''); // YYYY-MM-DD
  const [filterEntregador, setFilterEntregador] = useState<string>('todos');
  const [filterStatus, setFilterStatus] = useState<string>('todos');
  
  const [estornarModalOpen, setEstornarModalOpen] = useState(false);
  const [orderToEstornar, setOrderToEstornar] = useState<Order | null>(null);
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [estornarReason, setEstornarReason] = useState('');

  // 1. Filter deliveries only
  const deliveryOrders = orders.filter(o => o.origin.toLowerCase().includes('delivery') && !o.origin.toLowerCase().includes('balcão') && o.status !== 'Arquivado');

  // 2. Apply dynamic filters
  const filtered = deliveryOrders.filter(o => {
    // Month filter (if day is empty)
    if (!filterDay && filterMonth && o.dateTime) {
      const parts = o.dateTime.split('/');
      if (parts.length >= 3) {
        const orderMonth = parts[1];
        const orderYear = parts[2].split(' ')[0];
        const [y, m] = filterMonth.split('-');
        if (orderYear !== y || orderMonth !== m) return false;
      }
    }
    
    // Day filter
    if (filterDay && o.dateTime) {
      // o.dateTime is DD/MM/YYYY HH:MM
      const parts = o.dateTime.split(' ')[0].split('/'); // [DD, MM, YYYY]
      if (parts.length === 3) {
        const orderDateStr = `${parts[2]}-${parts[1]}-${parts[0]}`;
        if (orderDateStr !== filterDay) return false;
      }
    }

    // Entregador filter
    if (filterEntregador !== 'todos' && o.entregadorId !== filterEntregador) return false;

    // Status filter
    if (filterStatus === 'cancelados' && o.status !== 'Cancelado') return false;
    if (filterStatus === 'finalizados' && o.status !== 'Finalizado') return false;

    return true;
  });

  const getEntregadorName = (id?: string) => {
    if (!id) return 'Não atribuído';
    const ent = entregadores.find(e => e.id === id);
    return ent ? ent.name : 'Desconhecido';
  };

  const totalTaxas = filtered.reduce((acc, o) => {
    if (o.status === 'Cancelado') return acc;
    return acc + (o.deliveryDetails?.deliveryFee || 0);
  }, 0);

  const totalPedidos = filtered.length;
  const totalCancelados = filtered.filter(o => o.status === 'Cancelado').length;

  const handlePrint = () => {
    window.print();
  };

  const handleEstornar = (e: React.FormEvent) => {
    e.preventDefault();
    if (orderToEstornar && onUpdateOrders) {
      if (!estornarReason) return alert('Motivo é obrigatório.');
      onUpdateOrders({
        ...orderToEstornar,
        status: 'Cancelado',
        isRefunded: true,
        obs: estornarReason
      });
      setEstornarModalOpen(false);
      setOrderToEstornar(null);
      setEstornarReason('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-neutral-900 border border-neutral-800 p-6 rounded-2xl shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-neutral-800 pb-4">
          <div>
            <h3 className="text-sm font-black uppercase text-white flex items-center gap-2">
              <Truck className="w-5 h-5 text-sky-400" /> Relatório de Entregas
            </h3>
            <p className="text-xs text-neutral-400 mt-1">
              Extrato detalhado de rotas, taxas e entregadores.
            </p>
          </div>
          <button
            onClick={handlePrint}
            className="mt-4 sm:mt-0 bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs uppercase px-5 py-2.5 rounded-xl border border-neutral-700 transition flex items-center gap-2 no-print"
          >
            <Printer className="w-4 h-4 text-sky-400" /> Exportar Relatório
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 no-print">
          <div>
            <label className="text-[10px] font-bold text-neutral-400 uppercase block mb-1">Mês / Ano</label>
            <input
              type="month"
              value={filterMonth}
              onChange={(e) => { setFilterMonth(e.target.value); setFilterDay(''); }}
              className="w-full bg-neutral-950 border border-neutral-800 text-white text-xs rounded-xl px-3 py-2 font-bold focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-neutral-400 uppercase block mb-1">Dia Específico (Opcional)</label>
            <input
              type="date"
              value={filterDay}
              onChange={(e) => { setFilterDay(e.target.value); if(e.target.value) setFilterMonth(''); }}
              className="w-full bg-neutral-950 border border-neutral-800 text-white text-xs rounded-xl px-3 py-2 font-bold focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-neutral-400 uppercase block mb-1">Entregador</label>
            <select
              value={filterEntregador}
              onChange={(e) => setFilterEntregador(e.target.value)}
              className="w-full bg-neutral-950 border border-neutral-800 text-white text-xs rounded-xl px-3 py-2 font-bold focus:outline-none"
            >
              <option value="todos">Todos</option>
              {entregadores.map(e => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold text-neutral-400 uppercase block mb-1">Status</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full bg-neutral-950 border border-neutral-800 text-white text-xs rounded-xl px-3 py-2 font-bold focus:outline-none"
            >
              <option value="todos">Todos</option>
              <option value="finalizados">Apenas Finalizados</option>
              <option value="cancelados">Apenas Cancelados</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
           <div className="bg-sky-500/10 border border-sky-500/20 p-4 rounded-xl">
             <span className="text-[10px] font-bold text-sky-400 uppercase block">Total Taxas (Líquido)</span>
             <span className="text-2xl font-black text-sky-500 block mt-1">{formatCurrency(totalTaxas)}</span>
           </div>
           <div className="bg-neutral-950 border border-neutral-800 p-4 rounded-xl">
             <span className="text-[10px] font-bold text-neutral-400 uppercase block">Entregas Computadas</span>
             <span className="text-2xl font-black text-white block mt-1">{totalPedidos - totalCancelados}</span>
           </div>
           <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-xl">
             <span className="text-[10px] font-bold text-red-400 uppercase block">Canceladas</span>
             <span className="text-2xl font-black text-red-500 block mt-1">{totalCancelados}</span>
           </div>
        </div>

        <div className="overflow-x-auto bg-neutral-950 rounded-2xl border border-neutral-800 shadow-lg mt-6">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-800 text-neutral-400 font-bold uppercase bg-[#111]">
                <th className="p-3">Nº</th>
                <th className="p-3">Data/Hora</th>
                <th className="p-3">Cliente</th>
                <th className="p-3">Entregador</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Taxa (R$)</th>
                <th className="p-3 text-center no-print">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80">
              {filtered.map((o) => {
                const isCanceled = o.status === 'Cancelado';
                return (
                  <tr key={o.id} className={`hover:bg-neutral-900 transition ${isCanceled ? 'bg-red-950/20' : ''}`}>
                    <td className="p-3 font-mono font-bold">#{padOrderId(o.id)}</td>
                    <td className="p-3 text-neutral-400">{o.dateTime}</td>
                    <td className="p-3">
                      <div className="font-bold text-white">{o.clientName}</div>
                      {isCanceled && o.obs && (
                        <div className="text-[9px] text-red-400 font-bold mt-0.5 uppercase max-w-[150px] truncate" title={o.obs}>
                          ⚠️ {o.obs}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-1 bg-neutral-800 text-sky-400 rounded-lg text-[10px] font-bold tracking-wider">
                        {getEntregadorName(o.entregadorId)}
                      </span>
                    </td>
                    <td className="p-3">
                      {isCanceled ? (
                        <span className="text-red-500 font-bold text-[10px] uppercase">Cancelado</span>
                      ) : (
                        <span className="text-emerald-500 font-bold text-[10px] uppercase">{o.status}</span>
                      )}
                    </td>
                    <td className="p-3 text-right font-bold text-white">
                      {isCanceled ? (
                        <span className="text-red-500">R$ 0,00</span>
                      ) : (
                        <span className="text-sky-400">{formatCurrency(o.deliveryDetails?.deliveryFee || 0)}</span>
                      )}
                    </td>
                    <td className="p-3 text-center no-print">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => setViewingOrder(o)}
                          className="bg-neutral-800 hover:bg-neutral-700 text-sky-400 font-bold px-2 py-1.5 rounded text-[10px] uppercase transition flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> Ver
                        </button>
                        {!isCanceled && (
                          <button
                            onClick={() => {
                              setOrderToEstornar(o);
                              setEstornarModalOpen(true);
                            }}
                            className="bg-red-900/40 hover:bg-red-800/60 text-red-400 font-bold px-2 py-1.5 rounded text-[10px] uppercase transition"
                          >
                            Cancelar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-neutral-500 font-medium">
                    Nenhuma entrega encontrada para os filtros selecionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Estornar */}
      {estornarModalOpen && orderToEstornar && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#121212] border border-[#333] rounded-3xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="bg-red-950/30 p-6 border-b border-red-900/30 flex justify-between items-center">
              <div>
                <h3 className="text-lg font-black text-white uppercase italic tracking-tight flex items-center gap-2">
                  <XCircle className="w-5 h-5 text-red-500" /> Cancelar Entrega
                </h3>
                <p className="text-xs text-neutral-400 mt-1">Pedido #{padOrderId(orderToEstornar.id)}</p>
              </div>
              <button onClick={() => setEstornarModalOpen(false)} className="text-neutral-500 hover:text-white transition">
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <form onSubmit={handleEstornar} className="p-6 space-y-5">
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-2 uppercase">Motivo do Cancelamento</label>
                <textarea
                  value={estornarReason}
                  onChange={e => setEstornarReason(e.target.value)}
                  className="w-full bg-black border border-neutral-800 rounded-xl p-3 text-white focus:border-red-500 focus:outline-none min-h-[100px] text-sm"
                  placeholder="Ex: Cliente recusou receber, Endereço incorreto..."
                  required
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setEstornarModalOpen(false)} className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white font-bold py-3 rounded-xl uppercase text-xs transition">
                  Voltar
                </button>
                <button type="submit" className="flex-1 bg-red-600 hover:bg-red-500 text-white font-bold py-3 rounded-xl uppercase text-xs shadow-lg shadow-red-900/20 transition flex items-center justify-center gap-2">
                  <CheckCircle2 className="w-4 h-4" /> Confirmar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewingOrder && (
        <ViewOrderModal order={viewingOrder} onClose={() => setViewingOrder(null)} />
      )}

      {/* Modal Estornar */}
      {estornarModalOpen && orderToEstornar && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#121212] border border-[#333] rounded-3xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="bg-red-950/30 p-6 border-b border-red-900/30 flex justify-between items-center">
              <div>
                <h3 className="text-lg font-black text-white uppercase italic tracking-tight flex items-center gap-2">
                  <XCircle className="w-5 h-5 text-red-500" /> Cancelar Entrega
                </h3>
                <p className="text-xs text-neutral-400 mt-1">Pedido #{padOrderId(orderToEstornar.id)}</p>
              </div>
              <button onClick={() => setEstornarModalOpen(false)} className="text-neutral-500 hover:text-white transition">
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <form onSubmit={handleEstornar} className="p-6 space-y-5">
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-2 uppercase">Motivo do Cancelamento</label>
                <textarea
                  value={estornarReason}
                  onChange={e => setEstornarReason(e.target.value)}
                  className="w-full bg-black border border-neutral-800 rounded-xl p-3 text-white focus:border-red-500 focus:outline-none min-h-[100px] text-sm"
                  placeholder="Ex: Cliente recusou receber, Endereço incorreto..."
                  required
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setEstornarModalOpen(false)} className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white font-bold py-3 rounded-xl uppercase text-xs transition">
                  Voltar
                </button>
                <button type="submit" className="flex-1 bg-red-600 hover:bg-red-500 text-white font-bold py-3 rounded-xl uppercase text-xs shadow-lg shadow-red-900/20 transition flex items-center justify-center gap-2">
                  <CheckCircle2 className="w-4 h-4" /> Confirmar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Visualizar Pedido */}
      {viewingOrder && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#121212] border border-[#333] rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-sky-950/30 p-6 border-b border-sky-900/30 flex justify-between items-center">
              <div>
                <h3 className="text-lg font-black text-white uppercase italic tracking-tight flex items-center gap-2">
                  <FileText className="w-5 h-5 text-sky-500" /> Detalhes do Pedido
                </h3>
                <p className="text-xs text-neutral-400 mt-1">Pedido #{padOrderId(viewingOrder.id)}</p>
              </div>
              <button onClick={() => setViewingOrder(null)} className="text-neutral-500 hover:text-white transition">
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-neutral-900/50 p-4 rounded-xl border border-neutral-800">
                  <span className="text-[10px] text-neutral-500 uppercase font-bold block mb-1">Cliente</span>
                  <span className="text-sm font-bold text-white">{viewingOrder.clientName}</span>
                </div>
                <div className="bg-neutral-900/50 p-4 rounded-xl border border-neutral-800">
                  <span className="text-[10px] text-neutral-500 uppercase font-bold block mb-1">Pagamento</span>
                  <span className="text-sm font-bold text-white">{viewingOrder.paymentMethod}</span>
                </div>
              </div>

              {viewingOrder.deliveryDetails && (
                <div className="bg-sky-900/10 p-4 rounded-xl border border-sky-900/30 space-y-2">
                  <h4 className="text-[10px] text-sky-400 uppercase font-black tracking-wider flex items-center gap-1 mb-2">
                    <Truck className="w-3.5 h-3.5" /> Endereço de Entrega
                  </h4>
                  <p className="text-xs text-neutral-300">
                    <strong className="text-white">Rua/Endereço:</strong> {viewingOrder.deliveryDetails.address}, Nº {viewingOrder.deliveryDetails.number}
                  </p>
                  <p className="text-xs text-neutral-300">
                    <strong className="text-white">Bairro:</strong> {viewingOrder.deliveryDetails.neighborhood}
                  </p>
                  {viewingOrder.deliveryDetails.reference && (
                    <p className="text-xs text-neutral-300">
                      <strong className="text-white">Ref:</strong> {viewingOrder.deliveryDetails.reference}
                    </p>
                  )}
                  <p className="text-xs text-neutral-300">
                    <strong className="text-white">Contato:</strong> {viewingOrder.deliveryDetails.phone}
                  </p>
                  <div className="mt-2 pt-2 border-t border-sky-900/30 flex justify-between">
                    <span className="text-xs font-bold text-sky-400">Taxa de Entrega:</span>
                    <span className="text-xs font-black text-white">{formatCurrency(viewingOrder.deliveryDetails.deliveryFee || 0)}</span>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <h4 className="text-[10px] text-neutral-400 uppercase font-black tracking-wider">Itens do Pedido</h4>
                <div className="bg-neutral-900 border border-neutral-800 rounded-xl divide-y divide-neutral-800">
                  {viewingOrder.items.map((item, idx) => (
                    <div key={idx} className="p-3">
                      <div className="flex justify-between text-xs">
                        <div>
                          <span className="font-bold text-neutral-400 mr-1">{item.quantity}x</span>
                          <span className="font-bold text-white">{item.name}</span>
                        </div>
                        <span className="text-neutral-400">{formatCurrency(item.price * item.quantity)}</span>
                      </div>
                      {item.addons && item.addons.map(addon => (
                        <div key={addon.name} className="flex justify-between text-[10px] mt-1 ml-4 text-neutral-500">
                          <span>+ {addon.quantity}x {addon.name}</span>
                          <span>{formatCurrency(addon.price * addon.quantity)}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>

              {viewingOrder.obs && (
                <div className="bg-amber-900/10 p-3 rounded-xl border border-amber-900/30">
                  <strong className="text-[10px] text-amber-500 uppercase tracking-wider block mb-1">Observação / Cancelamento</strong>
                  <p className="text-xs text-amber-200">{viewingOrder.obs}</p>
                </div>
              )}

              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333] flex justify-between items-center">
                <span className="text-xs font-bold text-neutral-400 uppercase">Total do Pedido</span>
                <span className="text-xl font-black text-emerald-400">{formatCurrency(viewingOrder.total)}</span>
              </div>
            </div>
            
            <div className="p-4 border-t border-[#333] bg-black">
              <button 
                onClick={() => setViewingOrder(null)} 
                className="w-full bg-neutral-800 hover:bg-neutral-700 text-white font-bold py-3 rounded-xl uppercase text-xs transition"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
