import {instructions} from '../../lib/tablePayment'
import {customerNote} from '../../lib/itemNotes'
import {tableBalance, tableLedger} from '../../lib/tableOrders'
import React, { useState, useEffect, useMemo } from 'react';
import { Category, Order, PaymentMethod, Product, Table, PixConfig } from '../../types';
import {
  Armchair,
  Plus,
  CheckCircle2,
  Printer,
  DollarSign,
  X,
  Receipt,
  UserCheck,
  Trash2,
  XCircle,
  AlertTriangle,
  ShoppingBag,
  Store,
} from 'lucide-react';
import {
  formatCurrency,
  generateTableBillHtml,
  generateOrderReceiptHtml,
} from '../../lib/printer';
import { PrintReceiptModal } from '../PrintReceiptModal';
import { ManualOrderModal } from '../balcao/ManualOrderModal';
import { supabase } from '../../lib/supabase'
import { acceptOrder } from '../../lib/orderAcceptance'

interface TableManagementProps {
  tables: Table[];
  products: Product[];
  categories?: Category[];
  orders: Order[];
  pixConfig?: PixConfig | null;
  initialNumber?: string;
  onFocused: () => void;
  onAddOrderToHistory: (order:Order)=>Promise<Order|void>;
  onDeleteOrder?: (orderId: number, reason?: string) => void;
}

export const TableManagement: React.FC<TableManagementProps> = ({
  tables,
  products,
  categories = [],
  orders,
  pixConfig,
  initialNumber,onFocused,onAddOrderToHistory,
  onDeleteOrder,
}) => {
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);

  // Manual Order (Cardápio) Modal State
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualModalTable, setManualModalTable] = useState<Table | null>(null);

  // Forms for Table Detail Modal
  const [clientNameInput, setClientNameInput] = useState('');
  // Closing & Payment Form
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PIX');
  const [amountReceived, setAmountReceived] = useState<string>('');

  // Print modal state
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printHtml, setPrintHtml] = useState('');
  const [printOrderObj, setPrintOrderObj] = useState<Order | undefined>(undefined);
  const [billPhone,setBillPhone]=useState('')
  const [printTitle, setPrintTitle] = useState('');

  // Cancel order / Cancel table session completely
  const [cancelTableModal, setCancelTableModal] = useState<{
    isOpen: boolean;
    reason: string;
  }>({ isOpen: false, reason: '' });

  const handleCancelTableOrder = () => {
    if (!selectedTable) return;
    setCancelTableModal({ isOpen: true, reason: '' });
  };


  const [busy,setBusy] = useState(false)
  const [checkoutError,setCheckoutError] = useState('')
  const ledger = useMemo(()=>tableLedger(orders),[orders])
  const tickets = (table:Table)=>ledger.get(table.number) ?? []
  const calculateTableTotal = (table:Table)=>tableBalance(tickets(table))
  const current = selectedTable ? tickets(selectedTable) : []
  const pending = current.some(o=>o.status==='Novo')
  function handleSelectTable(table:Table) {
    setSelectedTable(table)
    setClientNameInput(table.clientName || '')
    setAmountReceived(table.billPayment?.received ? (table.billPayment.received/100).toFixed(2) : '')
    setPaymentMethod(table.billPayment && table.billPayment.method!=='Balcão'?table.billPayment.method:'PIX')
    setCheckoutError('')
  }
  useEffect(()=>{
    const target = tables.find(t=>t.number===initialNumber)
    if(target){handleSelectTable(target);onFocused()}
    else if(selectedTable) {
      const updated = tables.find(t=>t.id===selectedTable.id)
      if(!updated || (updated.status==='free' && selectedTable.status==='occupied')) {
        setSelectedTable(null)
        setCancelTableModal({isOpen:false,reason:''})
        setIsManualModalOpen(false)
      } else if(JSON.stringify(updated.billPayment)!==JSON.stringify(selectedTable.billPayment)) handleSelectTable(updated)
      else setSelectedTable(updated)
    }
  },[tables,initialNumber])
  async function handleOpenTable(){
    if(!selectedTable || busy) return
    if(!clientNameInput.trim()) return alert('Informe o nome do cliente.')
    setBusy(true)
    try {
      const {data,error}=await supabase!.from('tables').update({
        status:'occupied',client_name:clientNameInput.trim(),opened_at:new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})
      }).eq('id',selectedTable.id).eq('status','free').select('id').single()
      if(error || !data) throw Error()

    } catch {alert('Não foi possível abrir esta mesa. Confira a conexão e a ocupação.')}
    finally {setBusy(false)}
  }
  function showPrint(title:string,html:string,order?:Order){
    const numbers=new Set(current.map(o=>(o.clientPhone||o.deliveryDetails?.phone||'').replace(/\D/g,'')).filter(Boolean))
    setBillPhone(numbers.size===1 ? [...numbers][0] : '')
    setPrintTitle(title);setPrintHtml(html);setPrintOrderObj(order);setPrintModalOpen(true)
  }
  function bill(table:Table,received?:number){
    const total=calculateTableTotal(table)
    return generateTableBillHtml({...table,items:current.flatMap(o=>o.items),
      subComandas:current.map(o=>({...o,code:String(o.id)}))},
      received===undefined?'EM ABERTO':paymentMethod,received,received===undefined?undefined:Math.round((received-total)*100)/100,total)
  }
  async function settle(cancel=false){
    if(!selectedTable || busy) return
    const total=calculateTableTotal(selectedTable)
    const cash=paymentMethod==='Dinheiro'
    const received=cash ? Number(amountReceived.trim().replace(',','.')) : total
    if(!cancel && (pending || !total)) return setCheckoutError('Aceite ou cancele os pedidos pendentes antes de receber.')
    if(!cancel && cash && (!/^\d+([,.]\d{1,2})?$/.test(amountReceived.trim()) || received<total))
      return setCheckoutError('Informe o valor recebido em dinheiro, igual ou superior à conta.')
    if(!cancel && !window.confirm('Confirma o recebimento de '+formatCurrency(total)+' em '+paymentMethod+' na mesa '+selectedTable.number+'?')) return
    setBusy(true)
    setCheckoutError('')
    try {
      const {error,data}=await supabase!.rpc('settle_table',{
        p_id:selectedTable.id,p_ids:current.map(o=>o.id).sort((a,b)=>a-b),
        p_total:total,p_method:paymentMethod,p_received:cancel?0:received,
        p_cancel:cancel?(cancelTableModal.reason.trim()||'Cancelado pelo operador'):null
      })
      if(error || data!==true) throw Error()
      setSelectedTable(null)
      if(!cancel) showPrint('Conta paga • Mesa '+selectedTable.number,bill(selectedTable,received))
    } catch {
      setCheckoutError('Operação sem confirmação. Confira a conexão, os pedidos e o saldo antes de tentar novamente.')
    } finally {
      setBusy(false)
      setCancelTableModal({isOpen:false,reason:''})
    }
  }
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#121212] border border-[#222] p-5 sm:p-6 rounded-3xl shadow-2xl">
        <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white italic flex items-center gap-3">
          <Armchair className="w-7 h-7 text-[#dc2626]" /> Mapa de Mesas & Comandas
        </h2>
        <p className="text-xs text-neutral-400 mt-1">
          Gerencie o atendimento presencial, acompanhe cada pedido e emita a conta consolidada.
        </p>
      </div>

      {/* Tables Grid */}
      <div className="bg-[#121212] border border-[#222] rounded-3xl p-6 shadow-2xl space-y-4">
        <h3 className="text-sm font-black uppercase tracking-wider text-neutral-400">
          Mapa de Ocupação em Tempo Real
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {tables.map((table) => {
            const isOccupied = table.status === 'occupied';
            const tableTotal = calculateTableTotal(table);
            const isBillRequested = Boolean(table.billRequested);

            return (
              <div
                key={table.id}
                onClick={() => handleSelectTable(table)}
                className={`min-h-32 rounded-2xl p-4 flex flex-col justify-between cursor-pointer active:scale-95 transition-all shadow-xl relative overflow-hidden ${
                  isBillRequested
                    ? 'bg-gradient-to-br from-amber-500 via-red-600 to-amber-600 text-white ring-4 ring-yellow-400 border-2 border-yellow-300 animate-pulse shadow-[0_0_30px_rgba(234,179,8,0.9)]'
                    : isOccupied
                    ? 'bg-[#dc2626] text-white shadow-red-900/30'
                    : 'bg-[#1a1a1a] border border-[#333] text-neutral-500 hover:border-neutral-400 hover:text-neutral-300'
                }`}
              >
                <div className="flex justify-between items-start">
                  <p className="text-2xl font-black italic">
                    {table.number}
                  </p>
                  {isBillRequested ? (
                    <span className="bg-yellow-300 text-black font-black text-[9px] uppercase px-2 py-0.5 rounded-full tracking-wider animate-bounce flex items-center gap-1 shadow">
                      🚨 PEDIU CONTA
                    </span>
                  ) : (
                    <span
                      className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full tracking-wider ${
                        isOccupied
                          ? 'bg-black text-white'
                          : 'bg-neutral-800 text-neutral-400 border border-[#333]'
                      }`}
                    >
                      {isOccupied ? 'Ocupada' : 'Livre'}
                    </span>
                  )}
                </div>

                {isBillRequested && (
                  <div className="bg-black/80 border border-yellow-300/80 rounded-lg px-2 py-1 my-1 text-center">
                    <span className="text-[10px] font-black text-yellow-300 uppercase tracking-tight flex items-center justify-center gap-1">
                      🚨 SOLICITA CONTA
                    </span>
                  </div>
                )}
                
                <div className="text-[10px] font-bold leading-tight uppercase">
                  {isOccupied ? (
                    <>
                      <p className="truncate font-black text-white">{table.clientName}</p>
                      <p className="text-[#fbbf24] font-black text-xs mt-1">
                        {formatCurrency(tableTotal)}
                      </p>
                    </>
                  ) : (
                    <span className="text-neutral-500 uppercase tracking-wider">Livre</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Table Detail / Management Modal */}
      {selectedTable && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 z-50 no-print">
          <div className="bg-[#121212] border border-[#333] w-full max-w-lg rounded-3xl p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start border-b border-[#222] pb-4">
              <div>
                <h3 className="text-2xl font-black text-white uppercase italic flex items-center gap-2">
                  <Armchair className="w-6 h-6 text-[#dc2626]" /> Mesa {selectedTable.number}
                </h3>
                {selectedTable.status === 'occupied' && (
                  <p className="text-xs text-neutral-400 mt-1">
                    Total Acumulado:{' '}
                    <strong className="text-[#fbbf24] font-black text-sm">
                      {formatCurrency(calculateTableTotal(selectedTable))}
                    </strong>
                  </p>
                )}
              </div>
              <button
                disabled={busy} onClick={() => setSelectedTable(null)}
                className="bg-[#1a1a1a] p-2 rounded-xl border border-[#333] text-neutral-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* IF TABLE IS FREE -> OPEN TABLE FORM */}
            {selectedTable.status === 'free' ? (
              <div className="space-y-4 py-2">
                <p className="text-xs text-neutral-400">
                  Esta mesa está livre. Informe o nome do cliente responsável para iniciar o atendimento.
                </p>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
                    Nome do Cliente *
                  </label>
                  <input
                    type="text"
                    value={clientNameInput}
                    onChange={(e) => setClientNameInput(e.target.value)}
                    placeholder="Ex: João Silva"
                    required
                    className="w-full bg-[#1a1a1a] border border-[#333] rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-[#dc2626]"
                  />
                </div>
                <button
                  disabled={busy} onClick={handleOpenTable}
                  className="w-full bg-emerald-600 hover:bg-emerald-500 text-white py-3 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-lg"
                >
                  <UserCheck className="w-4 h-4" /> Iniciar Atendimento na Mesa {selectedTable.number}
                </button>
              </div>
            ) : (
              /* IF TABLE IS OCCUPIED -> ADD ITEMS / SUB-COMANDAS / CLOSE / CANCEL TABLE */
              <div className="space-y-5">
                <div className="flex justify-between items-center text-xs text-neutral-300 bg-[#1a1a1a] p-3 rounded-2xl border border-[#262626]">
                  <div>
                    <span className="text-neutral-500 font-bold uppercase tracking-wider block text-[10px]">
                      Cliente
                    </span>
                    <strong className="text-white text-sm">{selectedTable.clientName || 'Cliente'}</strong>
                  </div>
                  <div className="text-right">
                    <span className="text-neutral-500 font-bold uppercase tracking-wider block text-[10px]">
                      Comandas Geradas
                    </span>
                    <strong className="text-[#fbbf24] text-sm">
                      {current.length} comanda(s)
                    </strong>
                  </div>
                </div>

                {/* Luminous Alert if Bill Requested */}
                {selectedTable.billRequested && (
                  <div className="bg-gradient-to-r from-amber-500/20 via-yellow-500/30 to-amber-500/20 border-2 border-yellow-400 p-4 rounded-2xl flex items-center justify-between gap-3 animate-pulse shadow-lg shadow-yellow-950/40">
                    <div className="flex items-center gap-3">
                      <span className="text-3xl animate-bounce">🚨</span>
                      <div>
                        <p className="text-yellow-400 font-black text-xs uppercase tracking-wider">
                          CLIENTE SOLICITA A CONTA
                        </p>
                        <p className="text-[11px] text-neutral-300">
                          {instructions(selectedTable.billPayment)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Section 1: Lançar Pedidos na Mesa (Cardápio Visual) */}
                <div className="bg-[#1a1a1a] p-4 rounded-2xl border border-[#262626] flex flex-col sm:flex-row justify-between items-center gap-3">
                  <div>
                    <span className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                      <Store className="w-4 h-4 text-[#dc2626]" /> Lançar Pedido na Mesa {selectedTable.number}
                    </span>
                    <p className="text-[11px] text-neutral-400 mt-0.5">
                      Abra o cardápio completo com combos, fotos e adicionais para adicionar comanda a esta mesa.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setManualModalTable(selectedTable);
                      setIsManualModalOpen(true);
                    }}
                    className="w-full sm:w-auto bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-lg shadow-red-950/40 cursor-pointer border border-red-500/50 ring-2 ring-red-500/30 active:scale-95 shrink-0"
                  >
                    <Store className="w-4 h-4" />
                    <span>+ Cardápio Visual</span>
                  </button>
                </div>


                <div className="space-y-3">
                  {current.map(order=><article key={order.id} className="rounded-xl bg-neutral-900 p-3 space-y-2 text-sm">
                    <div className="flex flex-wrap justify-between font-bold"><span>Pedido #{order.id}</span><span>{formatCurrency(order.total)}</span></div>
                    <p className="text-xs text-neutral-400">{order.dateTime} · {order.clientName} · {order.status==='Pronto'?'Em mesa':order.status}</p>
                    {order.items.map((item,i)=><div key={i}>{item.quantity} × {item.name}
                      {customerNote(item) && <small className="block text-amber-300 break-words">Obs: {item.notes}</small>}
                      {item.comboDetails?.drinkName && <small className="block text-amber-300">Bebida: {item.comboDetails.drinkName}</small>}
                      {item.addons?.map((a,j)=><small key={j} className="block text-neutral-300">+ {a.quantity} × {a.name}</small>)}
                    </div>)}
                    {order.obs && <p>{order.obs}</p>}
                    <div className="flex flex-wrap gap-3">
                      {order.status==='Novo' ?
                        <button className="text-amber-300" onClick={()=>acceptOrder(order,false)}>Aceitar Pedido</button> :
                        <button onClick={()=>showPrint('Comanda '+order.id,generateOrderReceiptHtml(order),order)}>Reimprimir comanda</button>}
                      <button className="text-red-400" onClick={()=>{
                        const reason=window.prompt('Motivo do cancelamento do pedido #'+order.id)
                        if(reason?.trim()) onDeleteOrder?.(order.id,reason.trim())
                      }}>Cancelar pedido</button>
                    </div>
                  </article>)}
                  {checkoutError && <p role="alert" className="text-red-300">{checkoutError}</p>}
                  {pending && <p className="text-amber-300">Aceite ou cancele os novos pedidos para fechar a conta.</p>}
                  {!pending && current.length>0 && <button className="text-amber-300" onClick={()=>showPrint('Conferência da mesa',bill(selectedTable))}>Imprimir conta em aberto</button>}
                </div>
                {/* Section 3: Closing Table & Payment */}
                {(calculateTableTotal(selectedTable) > 0) && (
                  <div className="border-t border-[#222] pt-4 space-y-3">
                    <span className="block text-xs font-black uppercase tracking-wider text-neutral-300">
                      💳 Fechamento de Conta & Pagamento
                    </span>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[9px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                          Forma de Pagamento
                        </label>
                        <select
                          value={paymentMethod}
                          onChange={(e) =>
                            setPaymentMethod(e.target.value as PaymentMethod)
                          }
                          className="w-full bg-[#1a1a1a] border border-[#333] rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
                        >
                          <option value="PIX">⚡ PIX</option>
                          <option value="Cartão de Crédito">💳 Cartão de Crédito</option>
                          <option value="Cartão de Débito">💳 Cartão de Débito</option>
                          <option value="Dinheiro">💵 Dinheiro (Espécie)</option>
                        </select>
                      </div>

                      {paymentMethod === 'Dinheiro' && (
                        <div>
                          <label className="block text-[9px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                            Valor Recebido (R$)
                          </label>
                          <input
                            type="text"
                            value={amountReceived}
                            onChange={(e) => setAmountReceived(e.target.value)}
                            placeholder={formatCurrency(
                              calculateTableTotal(selectedTable)
                            )}
                            className="w-full bg-[#1a1a1a] border border-[#333] rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
                          />
                        </div>
                      )}
                    </div>

                    {/* Automatic Change Calculation Display */}
                    {paymentMethod === 'Dinheiro' &&
                      amountReceived &&
                      parseFloat(amountReceived.replace(',', '.')) >
                        calculateTableTotal(selectedTable) && (
                        <div className="bg-emerald-950/60 border border-emerald-800 p-2.5 rounded-xl text-xs flex justify-between items-center text-emerald-200">
                          <span>Troco a Devolver ao Cliente:</span>
                          <strong className="text-emerald-400 font-black text-sm">
                            {formatCurrency(
                              parseFloat(amountReceived.replace(',', '.')) -
                                calculateTableTotal(selectedTable)
                            )}
                          </strong>
                        </div>
                      )}

                    <button
                      type="button"
                      disabled={busy || pending} onClick={()=>settle()}
                      className="w-full bg-emerald-600 hover:bg-emerald-500 text-white py-3 rounded-xl text-xs font-black uppercase tracking-widest transition shadow-lg flex items-center justify-center gap-2 active:scale-95"
                    >
                      <Receipt className="w-4 h-4" /> Confirmar Pagamento & Liberar Mesa {selectedTable.number}
                    </button>
                  </div>
                )}

                {/* Section 4: Cancel Table Order Button */}
                <div className="border-t border-[#222] pt-3">
                  <button
                    type="button"
                    disabled={busy} onClick={handleCancelTableOrder}
                    className="w-full bg-red-950/40 hover:bg-red-900/60 text-red-400 hover:text-red-200 border border-red-800/60 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-2"
                  >
                    <XCircle className="w-4 h-4" /> Cancelar Pedido / Atendimento da Mesa {selectedTable.number}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Print Receipt Modal */}
      <PrintReceiptModal
        isOpen={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        title={printTitle}
        htmlContent={printHtml}
        order={printOrderObj}
        tablePhone={printOrderObj ? undefined : billPhone}
      />

      {/* Modal 1: Cancel Table Session Modal */}
      {cancelTableModal.isOpen && selectedTable && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 no-print">
          <div className="bg-neutral-900 border border-neutral-800 w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <h3 className="text-sm font-black uppercase text-red-500 flex items-center gap-2">
                <XCircle className="w-5 h-5" /> Cancelar Atendimento da Mesa {selectedTable.number}
              </h3>
              <button
                onClick={() => setCancelTableModal({ isOpen: false, reason: '' })}
                className="text-neutral-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-neutral-300">
              Todos os itens da Mesa {selectedTable.number} ({selectedTable.clientName}) serão liberados e os pedidos pendentes serão registrados como <strong className="text-red-400">CANCELADOS</strong> no histórico de vendas.
            </p>

            <div>
              <label className="block text-[11px] font-bold text-neutral-400 uppercase mb-1">
                Motivo / Observação do Cancelamento:
              </label>
              <textarea
                value={cancelTableModal.reason}
                onChange={(e) => setCancelTableModal({ isOpen: true, reason: e.target.value })}
                placeholder="Ex: Desistência do cliente, mesa mudou de ideia, etc."
                rows={3}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCancelTableModal({ isOpen: false, reason: '' })}
                className="w-1/2 bg-neutral-800 text-neutral-300 py-2.5 rounded-xl text-xs font-bold hover:bg-neutral-700 transition"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={busy} onClick={()=>settle(true)}
                className="w-1/2 bg-red-600 hover:bg-red-700 text-white py-2.5 rounded-xl text-xs font-black uppercase transition shadow-lg shadow-red-900/30 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" /> Confirmar Cancelamento
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Manual Order (Cardápio) Modal */}
      <ManualOrderModal
        key={manualModalTable?.id ?? 'closed'}
        isOpen={isManualModalOpen}
        onClose={() => {
          setIsManualModalOpen(false);
          setManualModalTable(null);
        }}
        products={products}
        categories={categories}
        initialOrigin={manualModalTable ? `Mesa ${manualModalTable.number}` : (selectedTable ? `Mesa ${selectedTable.number}` : undefined)}
        initialClientName={manualModalTable?.clientName}
        onSubmitOrder={onAddOrderToHistory}
      />
    </div>
  );
};

