import React from 'react';
import { Bell, CheckCircle2 } from 'lucide-react';

interface AlertBannerProps {
  hasPendingAlert: boolean;
  onAcknowledge: () => void;
  latestOrderId?: number;
}

export const AlertBanner: React.FC<AlertBannerProps> = ({
  hasPendingAlert,
  onAcknowledge,
  latestOrderId,
}) => {
  if (!hasPendingAlert) return null;

  return (
    <div onClick={onAcknowledge} className="cursor-pointer bg-amber-500 text-neutral-950 px-4 py-3 shadow-lg flex flex-col sm:flex-row justify-between items-center gap-3 animate-pulse border-b border-amber-600 no-print">
      <div className="flex items-center gap-3">
        <div className="bg-black/20 p-2 rounded-xl">
          <Bell className="w-5 h-5 animate-bounce" />
        </div>
        <div>
          <span className="font-extrabold text-sm uppercase block">
            {latestOrderId ? `🔔 Novo pedido #${String(latestOrderId).padStart(3, '0')}` : 'Mesa solicitou a conta'}
          </span>
          <span className="text-xs font-medium text-neutral-900">
            {latestOrderId ? 'Toque para silenciar sem aceitar o pedido.' : 'Confira as mesas no Balcão.'}
          </span>
        </div>
      </div>

      <button
        type="button"
        className="bg-neutral-950 hover:bg-neutral-900 text-white px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow"
      >
        <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {latestOrderId ? "Silenciar" : "Fechar aviso"}
      </button>
    </div>
  );
};
