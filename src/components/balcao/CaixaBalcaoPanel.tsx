import React, { useState } from 'react';
import { CaixaRecord, User } from '../../types';
import { Lock, Unlock } from 'lucide-react';

interface CaixaBalcaoPanelProps {
  caixa: CaixaRecord | null;
  currentUser: User | null;
  onUpdateCaixa?: (caixa: CaixaRecord) => void;
}

export const CaixaBalcaoPanel: React.FC<CaixaBalcaoPanelProps> = ({ caixa, currentUser, onUpdateCaixa }) => {
  const [initialAmount, setInitialAmount] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleOpenCaixa = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // In a real app we'd verify the user's password against the DB here.
    // For now, we simulate a simple validation.
    if (!password) {
      setError('Informe sua senha para abrir o caixa.');
      return;
    }

    if (!currentUser || !onUpdateCaixa) return;

    const amount = parseFloat(initialAmount.replace(',', '.')) || 0;
    
    const newCaixa: CaixaRecord = {
      id: Date.now().toString(),
      openedAt: new Date().toISOString(),
      openedBy: currentUser.name,
      initialAmount: amount,
      isOpen: true,
    };
    onUpdateCaixa(newCaixa);
  };

  if (caixa && caixa.isOpen) {
    return (
      <div className="bg-emerald-900/20 border border-emerald-800 rounded-2xl p-6 text-center space-y-3">
        <div className="w-16 h-16 bg-emerald-900/50 rounded-full flex items-center justify-center mx-auto mb-2">
          <Unlock className="w-8 h-8 text-emerald-400" />
        </div>
        <h3 className="text-xl font-black text-emerald-400">Caixa Aberto</h3>
        <p className="text-xs text-neutral-300">
          O caixa está aberto e operando normalmente. <br/>
          <strong>Aberto por:</strong> {caixa.openedBy} em {new Date(caixa.openedAt).toLocaleString('pt-BR')}
        </p>
        <p className="text-[10px] text-emerald-500 font-bold uppercase mt-4 block">
          * O fechamento e acerto do caixa devem ser feitos pelo Administrador Master.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-[#1a1a1a] border border-[#333] rounded-2xl p-6 max-w-md mx-auto">
      <div className="text-center mb-6">
        <div className="w-16 h-16 bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-3">
          <Lock className="w-8 h-8 text-red-500" />
        </div>
        <h3 className="text-xl font-black text-white">Abrir Caixa</h3>
        <p className="text-xs text-neutral-400 mt-2">O caixa está fechado. Informe o valor do troco inicial e sua senha para iniciar as operações.</p>
      </div>

      <form onSubmit={handleOpenCaixa} className="space-y-4">
        <div>
          <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">Troco Inicial (R$)</label>
          <input
            type="number"
            step="0.01"
            value={initialAmount}
            onChange={(e) => setInitialAmount(e.target.value)}
            className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-3 text-sm text-white focus:outline-none focus:border-emerald-500"
            placeholder="0.00"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">Sua Senha</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-3 text-sm text-white focus:outline-none focus:border-emerald-500"
            placeholder="******"
          />
        </div>
        {error && <p className="text-red-400 text-xs font-bold text-center">{error}</p>}
        <button
          type="submit"
          className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm uppercase py-4 rounded-xl transition shadow-lg flex items-center justify-center gap-2 mt-2"
        >
          <Unlock className="w-4 h-4" /> Abrir Caixa Agora
        </button>
      </form>
    </div>
  );
};
