import React, { useState, useEffect, useMemo } from 'react';
import { Category, Order, OrderItem, PaymentMethod, Product, Table, PixConfig } from '../../types';
import { QRCodeSVG } from 'qrcode.react';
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
  QrCode,
  Store,
} from 'lucide-react';
import {
  formatCurrency,
  generateTableBillHtml,
  generateTableSubComandaHtml,
} from '../../lib/printer';
import { PrintReceiptModal } from '../PrintReceiptModal';
import { ManualOrderModal } from '../balcao/ManualOrderModal';
import { clearTableBillRequestInDb } from '../../lib/dbServices';

interface TableManagementProps {
  tables: Table[];
  products: Product[];
  categories?: Category[];
  orders: Order[];
  pixConfig?: PixConfig | null;
  onUpdateTables: (updatedTables: Table[]) => void;
  onAddOrderToHistory: (newOrder: Order) => void;
  onUpdateOrders: (updatedOrders: Order[]) => void;
  onDeleteOrder?: (orderId: number, reason?: string) => void;
}

export const TableManagement: React.FC<TableManagementProps> = ({
  tables,
  products,
  categories = [],
  orders,
  pixConfig,
  onUpdateTables,
  onAddOrderToHistory,
  onUpdateOrders,
  onDeleteOrder,
}) => {
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);

  // Manual Order (Cardápio) Modal State
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualModalTable, setManualModalTable] = useState<Table | null>(null);

  // Forms for Table Detail Modal
  const [clientNameInput, setClientNameInput] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<number>(
    products[0]?.id || 1
  );
  const [productQty, setProductQty] = useState<number>(1);

  // Draft items for new sub-comanda
  const [draftItems, setDraftItems] = useState<OrderItem[]>([]);

  // Closing & Payment Form
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PIX');
  const [amountReceived, setAmountReceived] = useState<string>('');

  // Print modal state
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printHtml, setPrintHtml] = useState('');
  const [printOrderObj, setPrintOrderObj] = useState<Order | undefined>(undefined);
  const [printTitle, setPrintTitle] = useState('');

  const [qrCodeModal, setQrCodeModal] = useState<{ isOpen: boolean; table: Table | null }>({ isOpen: false, table: null });

  // Sync selectedTable whenever tables or orders change
  useEffect(() => {
    if (selectedTable) {
      const refreshed = tables.find(
        (t) => t.id === selectedTable.id || parseInt(t.number, 10) === parseInt(selectedTable.number, 10)
      );
      if (refreshed) {
        setSelectedTable(refreshed);
      }
    }
  }, [tables]);

  const calculateTableTotal = (table: Table) => {
    const itemsTotal = (table.items || []).reduce((acc, i) => {
      const addonsTotal = (i.addons || []).reduce((sum, a) => sum + (a.price * a.quantity), 0) * i.quantity;
      return acc + (i.price * i.quantity) + addonsTotal;
    }, 0);

    if (itemsTotal > 0) return itemsTotal;

    // Fallback: search active non-finalized orders for this table
    const tableNumInt = parseInt(table.number, 10);
    const activeOrdersForTable = orders.filter((o) => {
      if (o.status === 'Finalizado' || o.status === 'Cancelado' || o.status === 'Arquivado') return false;
      const match = o.origin.match(/\d+/);
      return match && parseInt(match[0], 10) === tableNumInt;
    });

    if (activeOrdersForTable.length > 0) {
      return activeOrdersForTable.reduce((sum, o) => sum + o.total, 0);
    }

    return 0;
  };

  const handleManualOrderFromModal = (newOrder: Order) => {
    // Determine target table number
    const targetTableNumber = newOrder.origin.startsWith('Mesa')
      ? parseInt(newOrder.origin.replace(/\D/g, ''), 10)
      : (manualModalTable ? parseInt(manualModalTable.number, 10) : (selectedTable ? parseInt(selectedTable.number, 10) : null));

    if (targetTableNumber) {
      const fullOrder: Order = {
        ...newOrder,
        origin: `Mesa ${String(targetTableNumber).padStart(2, '0')}`,
        clientName: newOrder.clientName || selectedTable?.clientName || manualModalTable?.clientName || `Cliente Mesa ${targetTableNumber}`,
      };
      onAddOrderToHistory(fullOrder);
    } else {
      onAddOrderToHistory(newOrder);
    }
  };

  const handleSelectTable = (table: Table) => {
    setSelectedTable(table);
    setClientNameInput(table.clientName || '');
    setSelectedProductId(products[0]?.id || 1);
    setProductQty(1);
    setDraftItems([]);
    setPaymentMethod('PIX');
    setAmountReceived('');
  };

  const handleOpenTable = () => {
    if (!selectedTable) return;
    if (!clientNameInput.trim()) {
      alert('Por favor, informe o nome do cliente da mesa.');
      return;
    }

    const updatedTables = tables.map((t) => {
      if (t.id === selectedTable.id) {
        return {
          ...t,
          status: 'occupied' as const,
          clientName: clientNameInput.trim(),
          items: [],
          subComandas: [],
          openedAt: new Date().toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        };
      }
      return t;
    });

    onUpdateTables(updatedTables);
    const freshlyOpened = updatedTables.find((t) => t.id === selectedTable.id);
    if (freshlyOpened) setSelectedTable(freshlyOpened);
  };

  // Add selected product & quantity to draft list
  const handleAddToDraft = () => {
    const prod = products.find((p) => p.id === Number(selectedProductId));
    if (!prod) return;
    if (productQty < 1) return;

    setDraftItems((prev) => {
      const idx = prev.findIndex((i) => i.id === prod.id);
      if (idx > -1) {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          quantity: updated[idx].quantity + productQty,
        };
        return updated;
      }
      return [
        ...prev,
        {
          id: prod.id,
          name: prod.name,
          price: prod.price,
          quantity: productQty,
        },
      ];
    });
    setProductQty(1);
  };

  const handleUpdateDraftQty = (index: number, delta: number) => {
    setDraftItems((prev) => {
      const updated = [...prev];
      const newQty = updated[index].quantity + delta;
      if (newQty <= 0) {
        return updated.filter((_, i) => i !== index);
      }
      updated[index] = { ...updated[index], quantity: newQty };
      return updated;
    });
  };

  const handleRemoveFromDraft = (index: number) => {
    setDraftItems((prev) => prev.filter((_, i) => i !== index));
  };

  // Generate sub-comanda from draft items
  const handleGenerateSubComanda = () => {
    if (!selectedTable) return;

    let itemsToLaunch = [...draftItems];

    // If draft is empty, check if user picked a product and auto-add it
    if (itemsToLaunch.length === 0) {
      const prod = products.find((p) => p.id === Number(selectedProductId));
      if (prod) {
        itemsToLaunch = [
          {
            id: prod.id,
            name: prod.name,
            price: prod.price,
            quantity: productQty,
          },
        ];
      }
    }

    if (itemsToLaunch.length === 0) {
      alert('Selecione ao menos um produto para adicionar à comanda.');
      return;
    }

    const newSubComandaNumber = selectedTable.subComandas.length + 1;
    const subComandaCode = `#${selectedTable.number}-${String(
      newSubComandaNumber
    ).padStart(2, '0')}`;

    const now = new Date();
    const dateTimeStr =
      now.toLocaleDateString('pt-BR') +
      ' — ' +
      now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    const newSubComanda = {
      code: subComandaCode,
      dateTime: dateTimeStr,
      items: JSON.parse(JSON.stringify(itemsToLaunch)),
      total: itemsToLaunch.reduce((a, b) => a + b.price * b.quantity, 0),
    };

    const updatedTables = tables.map((t) => {
      if (t.id === selectedTable.id) {
        let updatedItems = [...t.items];
        itemsToLaunch.forEach((newItem) => {
          const existingIdx = updatedItems.findIndex((i) => i.id === newItem.id);
          if (existingIdx > -1) {
            updatedItems[existingIdx] = {
              ...updatedItems[existingIdx],
              quantity: updatedItems[existingIdx].quantity + newItem.quantity,
            };
          } else {
            updatedItems.push({ ...newItem });
          }
        });

        return {
          ...t,
          items: updatedItems,
          subComandas: [...t.subComandas, newSubComanda],
        };
      }
      return t;
    });

    onUpdateTables(updatedTables);
    const updated = updatedTables.find((t) => t.id === selectedTable.id);
    if (updated) setSelectedTable(updated);

    // Also dispatch order to Balcão Order Stream ("Novos Pedidos")
    const newComandaOrder: Order = {
      id: 0,
      dateTime: dateTimeStr,
      origin: `Mesa ${selectedTable.number}`,
      clientName: selectedTable.clientName,
      items: JSON.parse(JSON.stringify(itemsToLaunch)),
      total: itemsToLaunch.reduce((a, b) => a + b.price * b.quantity, 0),
      status: 'Novo',
      paymentMethod: 'PIX',
      operator: 'Atendimento Mesa',
      subComandaCode: subComandaCode,
    };

    onAddOrderToHistory(newComandaOrder);

    // Trigger Print Sub-Comanda Receipt
    const subHtml = generateTableSubComandaHtml(
      selectedTable.number,
      selectedTable.clientName,
      subComandaCode,
      itemsToLaunch
    );

    setPrintHtml(subHtml);
    setPrintOrderObj(undefined); setPrintTitle(`Nova Comanda ${subComandaCode} - Mesa ${selectedTable.number}`);
    setPrintModalOpen(true);

    setDraftItems([]);
    setProductQty(1);
  };

  // Modify quantity of item on active table
  const handleUpdateTableItemQty = (itemIndex: number, delta: number) => {
    if (!selectedTable) return;
    const updatedItems = [...selectedTable.items];
    const newQty = updatedItems[itemIndex].quantity + delta;

    if (newQty <= 0) {
      updatedItems.splice(itemIndex, 1);
    } else {
      updatedItems[itemIndex] = {
        ...updatedItems[itemIndex],
        quantity: newQty,
      };
    }

    const updatedTables = tables.map((t) =>
      t.id === selectedTable.id ? { ...t, items: updatedItems } : t
    );

    onUpdateTables(updatedTables);
    const updated = updatedTables.find((t) => t.id === selectedTable.id);
    if (updated) setSelectedTable(updated);
  };

  // Delete item from active table
  const [deleteItemModal, setDeleteItemModal] = useState<{
    isOpen: boolean;
    itemIndex: number | null;
    itemName: string;
  }>({ isOpen: false, itemIndex: null, itemName: '' });

  const handleRemoveTableItem = (itemIndex: number) => {
    if (!selectedTable) return;
    const itemToRemove = selectedTable.items[itemIndex];
    if (!itemToRemove) return;
    setDeleteItemModal({ isOpen: true, itemIndex, itemName: itemToRemove.name });
  };

  const confirmRemoveTableItem = () => {
    if (!selectedTable || deleteItemModal.itemIndex === null) return;
    const itemIndex = deleteItemModal.itemIndex;
    const updatedItems = selectedTable.items.filter((_, i) => i !== itemIndex);
    const updatedTables = tables.map((t) =>
      t.id === selectedTable.id ? { ...t, items: updatedItems } : t
    );
    onUpdateTables(updatedTables);
    const updated = updatedTables.find((t) => t.id === selectedTable.id);
    if (updated) setSelectedTable(updated);
    setDeleteItemModal({ isOpen: false, itemIndex: null, itemName: '' });
  };

  // Delete specific sub-comanda launched for the selected table
  const [deleteSubModal, setDeleteSubModal] = useState<{
    isOpen: boolean;
    subCode: string | null;
  }>({ isOpen: false, subCode: null });

  const handleDeleteSubComanda = (subCode: string) => {
    if (!selectedTable) return;
    setDeleteSubModal({ isOpen: true, subCode });
  };

  const confirmDeleteSubComanda = () => {
    if (!selectedTable || !deleteSubModal.subCode) return;
    const subCode = deleteSubModal.subCode;
    const targetSub = selectedTable.subComandas.find((s) => s.code === subCode);
    if (!targetSub) return;

    const updatedSubComandas = selectedTable.subComandas.filter((s) => s.code !== subCode);

    // Subtract items from selectedTable.items
    const updatedItems = [...selectedTable.items];
    targetSub.items.forEach((subItem) => {
      const idx = updatedItems.findIndex((i) => i.id === subItem.id);
      if (idx > -1) {
        if (updatedItems[idx].quantity <= subItem.quantity) {
          updatedItems.splice(idx, 1);
        } else {
          updatedItems[idx] = {
            ...updatedItems[idx],
            quantity: updatedItems[idx].quantity - subItem.quantity,
          };
        }
      }
    });

    const updatedTables = tables.map((t) =>
      t.id === selectedTable.id
        ? { ...t, items: updatedItems, subComandas: updatedSubComandas }
        : t
    );

    onUpdateTables(updatedTables);
    const updated = updatedTables.find((t) => t.id === selectedTable.id);
    if (updated) setSelectedTable(updated);

    // Cancel or remove the corresponding order in global orders
    const targetOrigin = `Mesa ${selectedTable.number}`;
    const toDelete = orders.find(o => o.origin === targetOrigin && o.subComandaCode === subCode);
    if (toDelete && onDeleteOrder) {
      onDeleteOrder(toDelete.id);
    }
    setDeleteSubModal({ isOpen: false, subCode: null });
  };

  // Cancel order / Cancel table session completely
  const [cancelTableModal, setCancelTableModal] = useState<{
    isOpen: boolean;
    reason: string;
  }>({ isOpen: false, reason: '' });

  const handleCancelTableOrder = () => {
    if (!selectedTable) return;
    setCancelTableModal({ isOpen: true, reason: '' });
  };

  const confirmCancelTableOrder = () => {
    if (!selectedTable) return;
    const cancelReason = cancelTableModal.reason.trim() || 'Cancelado pelo operador';

    // Mark pending or active orders for this table as Cancelled in global orders with observation
    const targetOrigin = `Mesa ${selectedTable.number}`;
    const changedOrders: Order[] = [];
    orders.forEach((o) => {
      if (o.origin === targetOrigin && o.status !== 'Finalizado') {
        changedOrders.push({
          ...o,
          status: 'Cancelado' as const,
          obs: o.obs ? `[CANCELADO]: ${cancelReason} | ${o.obs}` : `[CANCELADO]: ${cancelReason}`,
        });
      }
    });
    if (changedOrders.length > 0) onUpdateOrders(changedOrders);

    const updatedTables = tables.map((t) => {
      if (t.id === selectedTable.id) {
        return {
          ...t,
          status: 'free' as const,
          clientName: '',
          items: [],
          subComandas: [],
        };
      }
      return t;
    });

    onUpdateTables(updatedTables);
    setSelectedTable(null);
    setDraftItems([]);
    setCancelTableModal({ isOpen: false, reason: '' });
  };

  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const handleCloseAndPayTable = () => {
    if (!selectedTable) return;
    setCheckoutError(null);

    const total = calculateTableTotal(selectedTable);
    let numReceived = parseFloat(amountReceived.replace(',', '.')) || total;
    if (paymentMethod === 'Dinheiro' && numReceived < total) {
      setCheckoutError(
        `O valor recebido (${formatCurrency(numReceived)}) é menor que o total da conta (${formatCurrency(total)}).`
      );
      return;
    }

    const changeGiven = paymentMethod === 'Dinheiro' ? numReceived - total : 0;

    const targetOrigin = `Mesa ${selectedTable.number}`;

    const tableNumInt = parseInt(selectedTable.number, 10);
    const tableOrders = orders.filter((o) => {
      if (o.status === 'Cancelado') return false;
      const match = o.origin.match(/\d+/);
      return match && parseInt(match[0], 10) === tableNumInt;
    });

    if (tableOrders.length > 0) {
      const changedOrders: Order[] = [];
      orders.forEach((o) => {
        const match = o.origin.match(/\d+/);
        if (match && parseInt(match[0], 10) === tableNumInt && o.status !== 'Cancelado') {
          changedOrders.push({
            ...o,
            status: 'Finalizado' as const,
            paymentMethod: paymentMethod,
            amountReceived: paymentMethod === 'Dinheiro' ? numReceived : o.total,
            changeGiven: changeGiven,
          });
        }
      });
      if (changedOrders.length > 0) onUpdateOrders(changedOrders);
    } else {
      // Fallback if no sub-comanda orders were found
      const now = new Date();
      const dateTimeStr =
        now.toLocaleDateString('pt-BR') +
        ' — ' +
        now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

      const finalOrder: Order = {
        id: 0,
        dateTime: dateTimeStr,
        origin: targetOrigin,
        clientName: selectedTable.clientName,
        items: JSON.parse(JSON.stringify(selectedTable.items)),
        total: total,
        status: 'Finalizado',
        paymentMethod,
        amountReceived: paymentMethod === 'Dinheiro' ? numReceived : total,
        changeGiven: changeGiven,
        operator: 'Balcão',
      };

      onAddOrderToHistory(finalOrder);
    }

    // Print Consolidated Bill Receipt
    const itemsForBill = selectedTable.items && selectedTable.items.length > 0
      ? selectedTable.items
      : tableOrders.flatMap((o) => o.items);

    const tableForBill = {
      ...selectedTable,
      items: itemsForBill,
    };

    const billHtml = generateTableBillHtml(
      tableForBill,
      paymentMethod,
      paymentMethod === 'Dinheiro' ? numReceived : total,
      changeGiven
    );

    setPrintHtml(billHtml);
    setPrintOrderObj(undefined); setPrintTitle(`Conta Final - Mesa ${selectedTable.number}`);
    setPrintModalOpen(true);

    // Free the table
    const updatedTables = tables.map((t) => {
      if (t.id === selectedTable.id) {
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

    // Clear bill requested in DB
    clearTableBillRequestInDb(selectedTable.id);

    onUpdateTables(updatedTables);
    setSelectedTable(null);
    setDraftItems([]);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#121212] border border-[#222] p-5 sm:p-6 rounded-3xl shadow-2xl">
        <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white italic flex items-center gap-3">
          <Armchair className="w-7 h-7 text-[#dc2626]" /> Mapa de Mesas & Comandas
        </h2>
        <p className="text-xs text-neutral-400 mt-1">
          Gerencie o atendimento presencial, abra comandas com rascunho por pedido e emita a conta consolidada.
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
                className={`aspect-square rounded-2xl p-4 flex flex-col justify-between cursor-pointer active:scale-95 transition-all shadow-xl relative overflow-hidden ${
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
                
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setQrCodeModal({ isOpen: true, table }); }}
                  className="mt-1 w-max self-start px-2 py-1 rounded-lg border border-current text-current hover:opacity-70 transition flex items-center gap-1.5"
                  title="Exibir QR Code para Cardápio"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span className="text-[9px] font-black uppercase">QR Code</span>
                </button>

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
                onClick={() => setSelectedTable(null)}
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
                  onClick={handleOpenTable}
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
                      {Math.max(
                        selectedTable.subComandas?.length || 0,
                        orders.filter((o) => {
                          if (o.status === 'Finalizado' || o.status === 'Cancelado' || o.status === 'Arquivado') return false;
                          const match = o.origin.match(/\d+/);
                          return match && parseInt(match[0], 10) === parseInt(selectedTable.number, 10);
                        }).length
                      )} comanda(s)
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
                          {selectedTable.clientName ? `${selectedTable.clientName} solicitou` : 'O cliente desta mesa solicitou'} a conta no balcão. Dirija-se até a mesa ou conclua o pagamento e liberação abaixo.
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

                {/* Section 2: Consolidated Item History */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-black uppercase tracking-wider text-neutral-300">
                      📋 Consumo Consolidado da Mesa
                    </span>
                    <span className="text-xs font-black text-[#fbbf24]">
                      Total: {formatCurrency(calculateTableTotal(selectedTable))}
                    </span>
                  </div>

                  {(() => {
                    const activeOrdersForTable = orders.filter((o) => {
                      if (o.status === 'Finalizado' || o.status === 'Cancelado' || o.status === 'Arquivado') return false;
                      const match = o.origin.match(/\d+/);
                      return match && parseInt(match[0], 10) === parseInt(selectedTable.number, 10);
                    });
                    const itemsToRender = selectedTable.items && selectedTable.items.length > 0
                      ? selectedTable.items
                      : activeOrdersForTable.flatMap((o) => o.items);

                    return (
                      <div className="max-h-40 overflow-y-auto space-y-2 pr-1 text-xs">
                        {itemsToRender.map((item, idx) => (
                          <div
                            key={idx}
                            className="flex justify-between items-center bg-[#1a1a1a] p-2.5 rounded-xl border border-[#262626]"
                          >
                            <div className="flex-1 pr-2">
                              <span className="font-bold text-white block">{item.name}</span>
                              <span className="text-[10px] text-neutral-500">
                                {formatCurrency(item.price)} x {item.quantity} = {formatCurrency(item.price * item.quantity)}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <div className="flex items-center bg-[#121212] border border-[#333] rounded-lg px-1">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateTableItemQty(idx, -1)}
                                  className="px-1.5 py-0.5 text-neutral-400 hover:text-white font-bold text-xs"
                                  title="Diminuir Quantidade"
                                >
                                  -
                                </button>
                                <span className="px-1.5 text-xs font-black text-white">{item.quantity}</span>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateTableItemQty(idx, 1)}
                                  className="px-1.5 py-0.5 text-neutral-400 hover:text-white font-bold text-xs"
                                  title="Aumentar Quantidade"
                                >
                                  +
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleRemoveTableItem(idx)}
                                className="text-neutral-500 hover:text-red-500 p-1 transition"
                                title="Excluir Item da Mesa"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}

                        {itemsToRender.length === 0 && (
                          <p className="text-center text-neutral-500 py-4 text-xs bg-[#1a1a1a] rounded-xl border border-[#262626]">
                            Nenhum item lançado para esta mesa ainda.
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Section 2.5: Sub-Comandas Geradas */}
                {selectedTable.subComandas.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-[#262626]">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-black uppercase tracking-wider text-neutral-300 flex items-center gap-1.5">
                        🧾 Comandas Lançadas ({selectedTable.subComandas.length})
                      </span>
                    </div>

                    <div className="max-h-48 overflow-y-auto space-y-2 pr-1 text-xs">
                      {selectedTable.subComandas.map((sub, sIdx) => (
                        <div
                          key={sIdx}
                          className="bg-[#1a1a1a] p-3 rounded-xl border border-[#262626] space-y-2"
                        >
                          <div className="flex justify-between items-center">
                            <span className="font-black text-[#fbbf24] text-xs">{sub.code}</span>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-neutral-500">{sub.dateTime}</span>
                              <button
                                type="button"
                                onClick={() => handleDeleteSubComanda(sub.code)}
                                className="bg-red-950/60 hover:bg-red-900 text-red-400 p-1 px-2 rounded-lg text-[10px] flex items-center gap-1 font-bold border border-red-800/50 transition active:scale-95"
                                title="Excluir Comanda e Pedido Correspondente"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Excluir Comanda
                              </button>
                            </div>
                          </div>

                          <div className="text-[11px] text-neutral-300 bg-[#121212] p-2 rounded-lg space-y-1">
                            {sub.items.map((it, itIdx) => (
                              <div key={itIdx} className="flex justify-between text-[11px]">
                                <span>{it.quantity}x {it.name}</span>
                                <span className="text-neutral-500 font-mono">{formatCurrency(it.price * it.quantity)}</span>
                              </div>
                            ))}
                            <div className="flex justify-between text-[11px] font-bold text-white pt-1 border-t border-[#222]">
                              <span>Total Comanda:</span>
                              <span className="text-[#fbbf24]">{formatCurrency(sub.total)}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Section 3: Closing Table & Payment */}
                {(selectedTable.items.length > 0 || calculateTableTotal(selectedTable) > 0) && (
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
                      onClick={handleCloseAndPayTable}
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
                    onClick={handleCancelTableOrder}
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
                onClick={confirmCancelTableOrder}
                className="w-1/2 bg-red-600 hover:bg-red-700 text-white py-2.5 rounded-xl text-xs font-black uppercase transition shadow-lg shadow-red-900/30 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" /> Confirmar Cancelamento
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Delete Item Modal */}
      {deleteItemModal.isOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 no-print">
          <div className="bg-neutral-900 border border-neutral-800 w-full max-w-sm rounded-2xl p-6 shadow-2xl space-y-4">
            <h3 className="text-sm font-black uppercase text-red-500 flex items-center gap-2">
              <Trash2 className="w-5 h-5" /> Remover Item da Mesa
            </h3>
            <p className="text-xs text-neutral-300">
              Deseja remover o item <strong className="text-white">"{deleteItemModal.itemName}"</strong> da mesa?
            </p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteItemModal({ isOpen: false, itemIndex: null, itemName: '' })}
                className="w-1/2 bg-neutral-800 text-neutral-300 py-2 rounded-xl text-xs font-bold hover:bg-neutral-700 transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmRemoveTableItem}
                className="w-1/2 bg-red-600 hover:bg-red-700 text-white py-2 rounded-xl text-xs font-black uppercase transition"
              >
                Remover
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Delete Sub-Comanda Modal */}
      {deleteSubModal.isOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 no-print">
          <div className="bg-neutral-900 border border-neutral-800 w-full max-w-sm rounded-2xl p-6 shadow-2xl space-y-4">
            <h3 className="text-sm font-black uppercase text-red-500 flex items-center gap-2">
              <Trash2 className="w-5 h-5" /> Deletar Comanda
            </h3>
            <p className="text-xs text-neutral-300">
              Deseja deletar a Comanda <strong className="text-amber-400 font-mono">{deleteSubModal.subCode}</strong> da mesa? Isso cancelará os itens lançados nesta comanda.
            </p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteSubModal({ isOpen: false, subCode: null })}
                className="w-1/2 bg-neutral-800 text-neutral-300 py-2 rounded-xl text-xs font-bold hover:bg-neutral-700 transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDeleteSubComanda}
                className="w-1/2 bg-red-600 hover:bg-red-700 text-white py-2 rounded-xl text-xs font-black uppercase transition"
              >
                Deletar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Modal */}
      {qrCodeModal.isOpen && qrCodeModal.table && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-neutral-900 border border-neutral-800 w-full max-w-sm rounded-2xl p-6 shadow-2xl flex flex-col items-center">
            <h3 className="text-xl font-black italic uppercase tracking-tight text-white mb-2">
              Mesa {qrCodeModal.table.number}
            </h3>
            <p className="text-xs text-neutral-400 mb-6 text-center">
              Escaneie o QR Code abaixo para abrir o cardápio digital vinculado a esta mesa.
            </p>
            
            <div className="bg-white p-4 rounded-xl mb-6 shadow-xl">
              <QRCodeSVG
                value={`${window.location.origin}/cardapio/?table=${qrCodeModal.table.number}`}
                size={200}
                bgColor={"#ffffff"}
                fgColor={"#000000"}
                level={"H"}
                includeMargin={false}
              />
            </div>

            <button
              type="button"
              onClick={() => setQrCodeModal({ isOpen: false, table: null })}
              className="w-full bg-neutral-800 text-white py-3 rounded-xl font-bold hover:bg-neutral-700 transition"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Manual Order (Cardápio) Modal */}
      <ManualOrderModal
        isOpen={isManualModalOpen}
        onClose={() => {
          setIsManualModalOpen(false);
          setManualModalTable(null);
        }}
        products={products}
        categories={categories}
        initialOrigin={manualModalTable ? `Mesa ${manualModalTable.number}` : (selectedTable ? `Mesa ${selectedTable.number}` : undefined)}
        initialClientName={manualModalTable ? (manualModalTable.clientName || '') : (selectedTable ? (selectedTable.clientName || '') : undefined)}
        tableOptions={tables.map((t) => `Mesa ${t.number}`)}
        onSubmitOrder={handleManualOrderFromModal}
      />
    </div>
  );
};

