import React, { useState, useMemo } from 'react';
import { CaixaRecord, Order, User } from '../../types';
import { Lock, Unlock, FileText, Printer, CheckCircle2, DollarSign, ArrowUpRight, ArrowDownRight, Clock, AlertTriangle } from 'lucide-react';
import { formatCurrency } from '../../lib/printer';

interface CaixaAdminPanelProps {
  caixa: CaixaRecord | null;
  orders: Order[];
  currentUser: User | null;
  onUpdateCaixa?: (caixa: CaixaRecord) => void;
}

function parseOrderDate(dateTimeStr: string): number {
  if (!dateTimeStr) return 0;
  const d = new Date(dateTimeStr);
  if (!isNaN(d.getTime())) return d.getTime();
  
  // Format: 'DD/MM/YYYY — HH:mm' or 'DD/MM/YYYY HH:mm' or 'DD/MM/YYYY'
  const match = dateTimeStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s*[—\-]?\s*(\d{1,2}):(\d{2}))?/);
  if (match) {
    const day = parseInt(match[1], 10);
    const month = parseInt(match[2], 10) - 1;
    const year = parseInt(match[3], 10);
    const hour = match[4] ? parseInt(match[4], 10) : 0;
    const min = match[5] ? parseInt(match[5], 10) : 0;
    return new Date(year, month, day, hour, min).getTime();
  }
  return 0;
}

export const CaixaAdminPanel: React.FC<CaixaAdminPanelProps> = ({ caixa, orders, currentUser, onUpdateCaixa }) => {
  // Abrir caixa states
  const [initialAmount, setInitialAmount] = useState<number>(100);
  const [operatorName, setOperatorName] = useState<string>(currentUser?.name || 'Administrador Master');
  const [isOpeningForm, setIsOpeningForm] = useState(false);

  // Fechar caixa states
  const [expenses, setExpenses] = useState<number>(0);
  const [expensesDesc, setExpensesDesc] = useState('');
  const [cashInDrawerCounted, setCashInDrawerCounted] = useState<string>('');
  const [showCloseConfirmModal, setShowCloseConfirmModal] = useState(false);

  // Calculate totals since Caixa opened
  const caixaTotals = useMemo(() => {
    if (!caixa || !caixa.isOpen) {
      return { totalDinheiro: 0, totalPix: 0, totalCartao: 0, totalGeral: 0, orderCount: 0 };
    }
    const openedAtTime = new Date(caixa.openedAt).getTime();
    
    // Filter orders finished during this open session
    const validOrders = orders.filter(o => {
      if (o.status !== 'Finalizado' || o.isRefunded) return false;
      const orderTime = parseOrderDate(o.dateTime);
      return orderTime >= openedAtTime || orderTime === 0;
    });

    let totalDinheiro = 0;
    let totalPix = 0;
    let totalCartao = 0;

    validOrders.forEach(o => {
      if (o.paymentMethod === 'Dinheiro') totalDinheiro += o.total;
      else if (o.paymentMethod === 'PIX') totalPix += o.total;
      else totalCartao += o.total;
    });

    return {
      totalDinheiro,
      totalPix,
      totalCartao,
      totalGeral: totalDinheiro + totalPix + totalCartao,
      orderCount: validOrders.length,
    };
  }, [caixa, orders]);

  // Expected physical cash in drawer
  const expectedCashInDrawer = useMemo(() => {
    if (!caixa) return 0;
    return Math.max(0, caixa.initialAmount + caixaTotals.totalDinheiro - (expenses || 0));
  }, [caixa, caixaTotals.totalDinheiro, expenses]);

  // Difference between counted and expected
  const difference = useMemo(() => {
    if (!cashInDrawerCounted || isNaN(parseFloat(cashInDrawerCounted))) return null;
    return parseFloat(cashInDrawerCounted) - expectedCashInDrawer;
  }, [cashInDrawerCounted, expectedCashInDrawer]);

  const handleOpenCaixaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateCaixa) return;

    const newCaixa: CaixaRecord = {
      id: Date.now().toString(),
      openedAt: new Date().toISOString(),
      openedBy: operatorName.trim() || currentUser?.name || 'Administrador Master',
      initialAmount: Number(initialAmount) || 0,
      isOpen: true,
      expenses: 0,
      expensesDescription: '',
    };
    onUpdateCaixa(newCaixa);
    setIsOpeningForm(false);
  };

  const handleConfirmCloseCaixa = () => {
    if (!onUpdateCaixa || !caixa) return;

    const counted = cashInDrawerCounted !== '' ? parseFloat(cashInDrawerCounted) : expectedCashInDrawer;

    const closedCaixa: CaixaRecord = {
      ...caixa,
      isOpen: false,
      closedAt: new Date().toISOString(),
      closedBy: currentUser?.name || 'Administrador Master',
      expenses: expenses || 0,
      expensesDescription: expensesDesc.trim(),
      finalCalculatedAmount: counted,
    };

    onUpdateCaixa(closedCaixa);
    setShowCloseConfirmModal(false);
    setExpenses(0);
    setExpensesDesc('');
    setCashInDrawerCounted('');
  };

  const handlePrintRelatorio = () => {
    document.body.classList.add('printing-report');
    window.print();
    setTimeout(() => document.body.classList.remove('printing-report'), 1000);
  };

  // --- VIEW: CAIXA FECHADO ---
  if (!caixa || !caixa.isOpen) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Closed Banner */}
        <div className="bg-[#141414] border border-[#2b2b2b] rounded-3xl p-6 sm:p-8 shadow-2xl text-center space-y-6">
          <div className="w-20 h-20 bg-red-950/60 border border-red-800/50 rounded-3xl flex items-center justify-center mx-auto shadow-lg shadow-red-950/40">
            <Lock className="w-10 h-10 text-red-500" />
          </div>

          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-950/80 border border-red-800/80 text-xs text-red-400 font-bold uppercase tracking-wider mb-2">
              <span className="w-2 h-2 rounded-full bg-red-500"></span>
              Caixa Fechado
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white uppercase italic tracking-tight">
              O Caixa Está Encerrado
            </h2>
            <p className="text-xs sm:text-sm text-neutral-400 mt-1 max-w-md mx-auto">
              Abra o caixa informando o fundo de troco inicial para registrar vendas e controlar as entradas do expediente.
            </p>
          </div>

          {/* Last Closing Information */}
          {caixa?.closedAt && (
            <div className="bg-neutral-900/80 border border-neutral-800 p-4 rounded-2xl text-left text-xs space-y-1.5 text-neutral-300">
              <p className="font-bold text-neutral-400 uppercase text-[10px] tracking-widest border-b border-neutral-800 pb-1">
                Último Expediente Fechado
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                <p>
                  <strong>Fechado por:</strong> <span className="text-white font-semibold">{caixa.closedBy || 'Administrador'}</span>
                </p>
                <p>
                  <strong>Data/Hora:</strong> <span className="text-neutral-400">{new Date(caixa.closedAt).toLocaleString('pt-BR')}</span>
                </p>
                {caixa.finalCalculatedAmount !== undefined && (
                  <p>
                    <strong>Valor Final em Caixa:</strong> <span className="text-amber-400 font-black">{formatCurrency(caixa.finalCalculatedAmount)}</span>
                  </p>
                )}
                {caixa.expenses && caixa.expenses > 0 ? (
                  <p>
                    <strong>Despesas/Sangrias:</strong> <span className="text-red-400 font-bold">{formatCurrency(caixa.expenses)}</span> ({caixa.expensesDescription || 'Geral'})
                  </p>
                ) : null}
              </div>
            </div>
          )}

          {/* Open Form or Big Button */}
          {!isOpeningForm ? (
            <button
              type="button"
              onClick={() => setIsOpeningForm(true)}
              className="w-full sm:w-auto min-w-[240px] bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm uppercase tracking-wider py-4 px-8 rounded-2xl shadow-xl shadow-emerald-950/50 transition-all hover:scale-105 active:scale-95 flex items-center justify-center gap-2.5 mx-auto"
            >
              <Unlock className="w-5 h-5" /> Abrir Caixa Agora
            </button>
          ) : (
            <form onSubmit={handleOpenCaixaSubmit} className="bg-neutral-900 border border-neutral-800 p-5 sm:p-6 rounded-2xl text-left space-y-4 shadow-xl">
              <h3 className="text-sm font-black text-white uppercase italic tracking-wider flex items-center gap-2 border-b border-neutral-800 pb-2">
                <Unlock className="w-4 h-4 text-emerald-400" /> Formulário de Abertura do Caixa
              </h3>

              <div>
                <label className="block text-xs font-bold text-neutral-300 uppercase tracking-wider mb-1.5">
                  Fundo de Troco Inicial (R$) *
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-3 text-neutral-500 font-bold text-sm">R$</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={initialAmount}
                    onChange={(e) => setInitialAmount(parseFloat(e.target.value) || 0)}
                    required
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-10 pr-4 py-3 text-white font-mono font-bold text-base focus:outline-none focus:border-emerald-500"
                    placeholder="0.00"
                  />
                </div>

                {/* Quick Shortcuts */}
                <div className="flex gap-2 mt-2">
                  {[50, 100, 150, 200].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setInitialAmount(val)}
                      className={`text-[11px] font-bold py-1 px-2.5 rounded-lg border transition ${
                        initialAmount === val
                          ? 'bg-emerald-600/30 text-emerald-400 border-emerald-500'
                          : 'bg-neutral-950 text-neutral-400 border-neutral-800 hover:text-white'
                      }`}
                    >
                      R$ {val}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-300 uppercase tracking-wider mb-1.5">
                  Operador Responsável *
                </label>
                <input
                  type="text"
                  value={operatorName}
                  onChange={(e) => setOperatorName(e.target.value)}
                  required
                  placeholder="Nome do operador de caixa"
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsOpeningForm(false)}
                  className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold py-3 rounded-xl uppercase text-xs transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-black py-3 rounded-xl uppercase text-xs shadow-lg shadow-emerald-950/50 transition flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" /> Confirmar e Abrir
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // --- VIEW: CAIXA ABERTO / OPERANTE ---
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Active Caixa Status Banner */}
      <div className="bg-[#121212] border border-[#2b2b2b] rounded-3xl p-6 sm:p-7 shadow-2xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-neutral-800 pb-5">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/80 border border-emerald-800/80 text-xs text-emerald-400 font-bold uppercase tracking-wider mb-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
              Caixa Aberto • Em Operação
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white uppercase italic tracking-tight flex items-center gap-2.5">
              <Unlock className="w-7 h-7 text-emerald-400" /> Caixa Operante
            </h2>
            <p className="text-xs text-neutral-400 mt-1 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-neutral-500" />
              Aberto em {new Date(caixa.openedAt).toLocaleString('pt-BR')} por <strong className="text-white font-bold">{caixa.openedBy}</strong>
            </p>
          </div>

          <button
            type="button"
            onClick={handlePrintRelatorio}
            className="bg-neutral-900 hover:bg-neutral-800 text-neutral-200 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition flex items-center gap-2 border border-neutral-800 shadow"
          >
            <Printer className="w-4 h-4 text-amber-400" /> Imprimir Parcial
          </button>
        </div>

        {/* Live Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-5">
          <div className="bg-neutral-950 p-4 rounded-2xl border border-neutral-800">
            <span className="text-[10px] font-black uppercase text-neutral-500 tracking-wider block">Fundo de Troco</span>
            <span className="text-xl font-black text-white mt-1 block">{formatCurrency(caixa.initialAmount)}</span>
            <span className="text-[10px] text-neutral-400">Saldo inicial</span>
          </div>

          <div className="bg-neutral-950 p-4 rounded-2xl border border-neutral-800">
            <span className="text-[10px] font-black uppercase text-emerald-500 tracking-wider block">Dinheiro (Espécie)</span>
            <span className="text-xl font-black text-emerald-400 mt-1 block">{formatCurrency(caixaTotals.totalDinheiro)}</span>
            <span className="text-[10px] text-neutral-400">Vendas em espécie</span>
          </div>

          <div className="bg-neutral-950 p-4 rounded-2xl border border-neutral-800">
            <span className="text-[10px] font-black uppercase text-amber-500 tracking-wider block">PIX</span>
            <span className="text-xl font-black text-amber-400 mt-1 block">{formatCurrency(caixaTotals.totalPix)}</span>
            <span className="text-[10px] text-neutral-400">Transferências PIX</span>
          </div>

          <div className="bg-neutral-950 p-4 rounded-2xl border border-neutral-800">
            <span className="text-[10px] font-black uppercase text-blue-500 tracking-wider block">Cartões</span>
            <span className="text-xl font-black text-blue-400 mt-1 block">{formatCurrency(caixaTotals.totalCartao)}</span>
            <span className="text-[10px] text-neutral-400">Crédito & Débito</span>
          </div>
        </div>

        {/* Total in Drawer Box */}
        <div className="mt-4 bg-gradient-to-r from-neutral-950 to-neutral-900 border border-neutral-800 p-5 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <span className="text-xs font-black text-neutral-300 uppercase tracking-wider block">
              💵 Total de Dinheiro Previsto na Gaveta
            </span>
            <p className="text-[11px] text-neutral-500">
              (Troco inicial {formatCurrency(caixa.initialAmount)} + Vendas em dinheiro {formatCurrency(caixaTotals.totalDinheiro)} {expenses > 0 ? `- Despesas ${formatCurrency(expenses)}` : ''})
            </p>
          </div>
          <span className="text-2xl sm:text-3xl font-black text-[#fbbf24] tracking-tighter italic">
            {formatCurrency(expectedCashInDrawer)}
          </span>
        </div>
      </div>

      {/* Close Caixa Section */}
      <div className="bg-[#121212] border border-[#2b2b2b] rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5">
        <div>
          <h3 className="text-lg font-black text-white uppercase italic tracking-tight flex items-center gap-2">
            <Lock className="w-5 h-5 text-red-500" /> Fechamento de Caixa
          </h3>
          <p className="text-xs text-neutral-400 mt-0.5">
            Ao encerrar o expediente, confira o valor em espécie na gaveta e lance eventuais despesas ou sangrias.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-neutral-300 uppercase tracking-wider mb-1.5">
              Retiradas / Sangrias / Despesas (R$)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-neutral-500 font-bold text-xs">R$</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={expenses || ''}
                onChange={(e) => setExpenses(parseFloat(e.target.value) || 0)}
                placeholder="0.00"
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-9 pr-3 py-2.5 text-white text-xs font-mono focus:outline-none focus:border-red-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-300 uppercase tracking-wider mb-1.5">
              Motivo da Despesa / Retirada
            </label>
            <input
              type="text"
              value={expensesDesc}
              onChange={(e) => setExpensesDesc(e.target.value)}
              placeholder="Ex: Pagamento Motoboy, Compra de Gelo..."
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2.5 text-white text-xs focus:outline-none focus:border-red-500"
            />
          </div>
        </div>

        {/* Physical count validation */}
        <div>
          <label className="block text-xs font-bold text-neutral-300 uppercase tracking-wider mb-1.5">
            Dinheiro Físico Contado na Gaveta (R$)
          </label>
          <div className="relative">
            <span className="absolute left-3.5 top-3 text-neutral-500 font-bold text-sm">R$</span>
            <input
              type="number"
              step="0.01"
              min="0"
              value={cashInDrawerCounted}
              onChange={(e) => setCashInDrawerCounted(e.target.value)}
              placeholder={`Previsto: ${expectedCashInDrawer.toFixed(2)}`}
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-10 pr-4 py-3 text-white font-mono font-bold text-sm focus:outline-none focus:border-amber-500"
            />
          </div>

          {difference !== null && (
            <div className="mt-2 text-xs font-bold flex items-center gap-1.5">
              {difference === 0 ? (
                <span className="text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" /> Caixa bateu perfeitamente! Sem sobras nem faltas.
                </span>
              ) : difference > 0 ? (
                <span className="text-amber-400 flex items-center gap-1">
                  <ArrowUpRight className="w-4 h-4" /> Sobra de Caixa: +{formatCurrency(difference)}
                </span>
              ) : (
                <span className="text-red-400 flex items-center gap-1">
                  <ArrowDownRight className="w-4 h-4" /> Falta de Caixa: {formatCurrency(difference)}
                </span>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowCloseConfirmModal(true)}
          className="w-full bg-red-600 hover:bg-red-700 text-white font-black text-xs uppercase tracking-wider py-4 rounded-2xl shadow-xl shadow-red-950/50 transition flex items-center justify-center gap-2 cursor-pointer active:scale-95"
        >
          <Lock className="w-4 h-4" /> Confirmar Fechamento de Caixa
        </button>
      </div>

      {/* Confirmation Modal */}
      {showCloseConfirmModal && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-[#121212] border border-red-900/50 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-4 text-center">
            <div className="w-16 h-16 bg-red-950/80 border border-red-800 rounded-full flex items-center justify-center mx-auto text-red-500">
              <Lock className="w-8 h-8" />
            </div>

            <div>
              <h3 className="text-xl font-black text-white uppercase italic">Encerrar Caixa?</h3>
              <p className="text-xs text-neutral-400 mt-1">
                Ao fechar o caixa, os dados deste expediente serão gravados e arquivados no sistema.
              </p>
            </div>

            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 text-left text-xs space-y-1.5 text-neutral-300">
              <p><strong>Fundo Inicial:</strong> {formatCurrency(caixa.initialAmount)}</p>
              <p><strong>Vendas Dinheiro:</strong> {formatCurrency(caixaTotals.totalDinheiro)}</p>
              <p><strong>Vendas Cartões/PIX:</strong> {formatCurrency(caixaTotals.totalCartao + caixaTotals.totalPix)}</p>
              {expenses > 0 && <p className="text-red-400"><strong>Despesas/Sangrias:</strong> -{formatCurrency(expenses)}</p>}
              <p className="border-t border-neutral-800 pt-1 font-bold text-white">
                <strong>Dinheiro Final na Gaveta:</strong> {formatCurrency(cashInDrawerCounted !== '' ? parseFloat(cashInDrawerCounted) : expectedCashInDrawer)}
              </p>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowCloseConfirmModal(false)}
                className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold py-3 rounded-xl uppercase text-xs transition"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleConfirmCloseCaixa}
                className="flex-1 bg-red-600 hover:bg-red-500 text-white font-black py-3 rounded-xl uppercase text-xs shadow-lg shadow-red-950/50 transition flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" /> Sim, Fechar Caixa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
