import React from 'react';
import { Order } from '../../types';
import { FileText, Truck, X, Share2 } from 'lucide-react';
import { formatCurrency, padOrderId } from '../../lib/printer';

interface ViewOrderModalProps {
  order: Order;
  onClose: () => void;
}

export const ViewOrderModal: React.FC<ViewOrderModalProps> = ({ order, onClose }) => {
  if (!order) return null;
  

  const handleShare = async () => {
    let msg = `*COMPROVANTE DE PEDIDO #${padOrderId(order.id)}*\n\n`;
    msg += `*Data:* ${order.dateTime || new Date().toLocaleString()}\n`;
    msg += `*Cliente:* ${order.clientName}\n`;
    msg += `*Status:* ${order.status}\n`;
    msg += `*Origem:* ${order.origin}\n`;
    
    if (order.deliveryDetails) {
      msg += `\n*ENTREGA:*\n`;
      msg += `Endereço: ${order.deliveryDetails.address}, ${order.deliveryDetails.number}\n`;
      msg += `Bairro: ${order.deliveryDetails.neighborhood}\n`;
      if (order.deliveryDetails.reference) msg += `Ref: ${order.deliveryDetails.reference}\n`;
      msg += `Taxa: ${formatCurrency(order.deliveryDetails.deliveryFee || 0)}\n`;
    }
    
    msg += `\n*ITENS:*\n`;
    order.items.forEach(item => {
      msg += `- ${item.quantity}x ${item.name} (${formatCurrency(item.price * item.quantity)})\n`;
      if (item.addons && item.addons.length > 0) {
        item.addons.forEach(addon => {
          msg += `   + ${addon.quantity}x ${addon.name}\n`;
        });
      }
    });
    
    msg += `\n*Pagamento:* ${order.paymentMethod}\n`;
    if (order.obs) {
      msg += `*Obs/Cancelamento:* ${order.obs}\n`;
    }
    msg += `\n*TOTAL: ${formatCurrency(order.total)}*`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: `Pedido #${padOrderId(order.id)}`,
          text: msg,
        });
      } else {
        const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(msg)}`;
        window.open(whatsappUrl, '_blank');
      }
    } catch (error) {
      console.log('Error sharing', error);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-[#121212] border border-[#333] rounded-3xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]">
        <div className="bg-sky-950/30 p-6 border-b border-sky-900/30 flex justify-between items-center shrink-0 rounded-t-3xl">
          <div>
            <h3 className="text-lg font-black text-white uppercase italic tracking-tight flex items-center gap-2">
              <FileText className="w-5 h-5 text-sky-500" /> Detalhes do Pedido
            </h3>
            <p className="text-xs text-neutral-400 mt-1">Pedido #{padOrderId(order.id)}</p>
          </div>
          <button onClick={onClose} className="text-neutral-500 hover:text-white transition">
            <X className="w-6 h-6" />
          </button>
        </div>
        
        <div className="p-6 overflow-y-auto space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-neutral-900/50 p-4 rounded-xl border border-neutral-800">
              <span className="text-[10px] text-neutral-500 uppercase font-bold block mb-1">Cliente</span>
              <span className="text-sm font-bold text-white">{order.clientName}</span>
            </div>
            <div className="bg-neutral-900/50 p-4 rounded-xl border border-neutral-800">
              <span className="text-[10px] text-neutral-500 uppercase font-bold block mb-1">Pagamento</span>
              <span className="text-sm font-bold text-white">{order.paymentMethod}</span>
            </div>
          </div>

          <div className="bg-neutral-900/50 p-4 rounded-xl border border-neutral-800">
             <span className="text-[10px] text-neutral-500 uppercase font-bold block mb-1">Origem / Status</span>
             <div className="flex justify-between items-center">
               <span className="text-xs font-bold text-white">{order.origin}</span>
               <span className={`text-[10px] font-bold uppercase px-2 py-1 rounded border ${
                 order.status === 'Cancelado' ? 'bg-red-900/20 text-red-400 border-red-900/50' : 
                 order.status === 'Finalizado' ? 'bg-emerald-900/20 text-emerald-400 border-emerald-900/50' :
                 'bg-sky-900/20 text-sky-400 border-sky-900/50'
               }`}>
                 {order.status}
               </span>
             </div>
          </div>

          {order.deliveryDetails && (
            <div className="bg-sky-900/10 p-4 rounded-xl border border-sky-900/30 space-y-2">
              <h4 className="text-[10px] text-sky-400 uppercase font-black tracking-wider flex items-center gap-1 mb-2">
                <Truck className="w-3.5 h-3.5" /> Endereço de Entrega
              </h4>
              <p className="text-xs text-neutral-300">
                <strong className="text-white">Rua/Endereço:</strong> {order.deliveryDetails.address}, Nº {order.deliveryDetails.number}
              </p>
              <p className="text-xs text-neutral-300">
                <strong className="text-white">Bairro:</strong> {order.deliveryDetails.neighborhood}
              </p>
              {order.deliveryDetails.reference && (
                <p className="text-xs text-neutral-300">
                  <strong className="text-white">Ref:</strong> {order.deliveryDetails.reference}
                </p>
              )}
              <p className="text-xs text-neutral-300">
                <strong className="text-white">Contato:</strong> {order.deliveryDetails.phone}
              </p>
              <div className="mt-2 pt-2 border-t border-sky-900/30 flex justify-between">
                <span className="text-xs font-bold text-sky-400">Taxa de Entrega:</span>
                <span className="text-xs font-black text-white">{formatCurrency(order.deliveryDetails.deliveryFee || 0)}</span>
              </div>
            </div>
          )}

          <div className="space-y-3">
            <h4 className="text-[10px] text-neutral-400 uppercase font-black tracking-wider">Itens do Pedido</h4>
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl divide-y divide-neutral-800">
              {order.items.map((item, idx) => (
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

          {order.obs && (
            <div className="bg-amber-900/10 p-3 rounded-xl border border-amber-900/30">
              <strong className="text-[10px] text-amber-500 uppercase tracking-wider block mb-1">Observação / Cancelamento</strong>
              <p className="text-xs text-amber-200">{order.obs}</p>
            </div>
          )}

          <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#333] flex justify-between items-center">
            <span className="text-xs font-bold text-neutral-400 uppercase">Total do Pedido</span>
            <span className="text-xl font-black text-emerald-400">{formatCurrency(order.total)}</span>
          </div>
        </div>
        
        <div className="p-4 border-t border-[#333] shrink-0 bg-black rounded-b-3xl flex gap-3">
          <button 
            onClick={onClose} 
            className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white font-bold py-3 rounded-xl uppercase text-xs transition"
          >
            Fechar
          </button>
          <button 
            onClick={handleShare} 
            className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 rounded-xl uppercase text-xs transition flex items-center justify-center gap-2"
          >
            <Share2 className="w-4 h-4" /> Compartilhar
          </button>
        </div>
      </div>
    </div>
  );
};
