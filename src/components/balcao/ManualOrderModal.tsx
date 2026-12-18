import {useOrderSubmission} from '../../lib/useOrderSubmission';
import React, { useState, useMemo } from 'react';
import { Category, Order, OrderItem, PaymentMethod, Product, ComboItemChoice } from '../../types';
import {
  Plus,
  Minus,
  Trash2,
  X,
  ShoppingBag,
  Store,
  Search,
  Check,
  Bike,
  MapPin,
  DollarSign,
  Phone,
  User,
  XCircle,
} from 'lucide-react';
import { formatCurrency } from '../../lib/printer';
import { DELIVERY_ZONES } from '../../lib/deliveryZones';

interface ManualOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  categories?: Category[];
  onSubmitOrder: (newOrder: Order) => Promise<Order | void>;
  initialOrigin?: string;
  initialClientName?: string;
  tableOptions?: string[];
}

export const ManualOrderModal: React.FC<ManualOrderModalProps> = ({
  isOpen,
  onClose,
  products = [],
  categories = [],
  onSubmitOrder,
  initialOrigin,
  initialClientName,
  tableOptions = [],
}) => {
  const [activeTab, setActiveTab] = useState<'cardapio' | 'dados'>('cardapio');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchCardapio, setSearchCardapio] = useState('');

  const [origin, setOrigin] = useState<string>(() => initialOrigin || 'Balcão');
  const [clientName, setClientName] = useState(() => initialClientName || '');
  const [address, setAddress] = useState('');
  const [houseNumber, setHouseNumber] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [payerEmail,setPayerEmail] = useState('');
  const [whatsappConsent,setWhatsappConsent] = useState(false);
  const {sending,send}=useOrderSubmission(onSubmitOrder);
  const [phone, setPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PIX');
  const [changeFor, setChangeFor] = useState<string>('');
  const [orderNotes, setOrderNotes] = useState('');

  React.useEffect(() => {
    if (isOpen) {
      if (initialOrigin) setOrigin(initialOrigin);
      if (initialClientName) setClientName(initialClientName);
    }
  }, [isOpen, initialOrigin, initialClientName]);

  const [items, setItems] = useState<OrderItem[]>([]);

  // Combo Modal State
  const [comboModalProduct, setComboModalProduct] = useState<Product | null>(null);
  const [comboDrinkType, setComboDrinkType] = useState<'refrigerante' | 'suco'>('refrigerante');
  const [comboSelectedDrink, setComboSelectedDrink] = useState<string>('Refrigerante Coca-Cola 100ml');
  const [comboQty, setComboQty] = useState<number>(1);

  // Helper para identificar se um produto é Combo
  const isComboProduct = (p: Product | null | undefined): boolean => {
    if (!p) return false;
    const cat = p.category ? p.category.toLowerCase() : '';
    const name = p.name ? p.name.toLowerCase() : '';
    return p.isCombo === true || cat.includes('combo') || name.includes('combo');
  };

  // Sucos disponíveis no cardápio
  const availableSucos = useMemo(() => {
    const fromMenu = products
      .filter((p) => {
        const cat = p.category ? p.category.toLowerCase() : '';
        const name = p.name ? p.name.toLowerCase() : '';
        return (
          (cat.includes('bebida') || cat.includes('suco') || name.includes('suco')) &&
          name.includes('suco') &&
          p.status !== 'Indisponível'
        );
      })
      .map((p) => p.name);

    if (fromMenu.length > 0) return Array.from(new Set(fromMenu));
    return [
      'Suco Natural de Laranja 500ml',
      'Suco Natural de Acerola 500ml',
      'Suco Natural de Maracujá 500ml',
      'Suco Natural de Cupuaçu 500ml',
      'Suco Natural de Goiaba 500ml',
    ];
  }, [products]);

  // Refrigerantes inclusos (100ml)
  const availableRefrigerantes = useMemo(() => {
    const sodas = [
      'Refrigerante Coca-Cola 100ml',
      'Refrigerante Guaraná Antarctica 100ml',
      'Refrigerante Fanta Laranja 100ml',
      'Refrigerante Sprite 100ml',
      'Refrigerante Kuat 100ml',
    ];

    const fromMenu = products
      .filter((p) => {
        const cat = p.category ? p.category.toLowerCase() : '';
        const name = p.name ? p.name.toLowerCase() : '';
        return (
          (cat.includes('bebida') || cat.includes('refrigerante')) &&
          !name.includes('suco') &&
          p.status !== 'Indisponível'
        );
      })
      .map((p) => (p.name.toLowerCase().includes('100ml') ? p.name : `${p.name} (100ml)`));

    if (fromMenu.length > 0) return Array.from(new Set([...sodas, ...fromMenu]));
    return sodas;
  }, [products]);

  // Categorias únicas disponíveis
  const availableCategories = useMemo(() => {
    if (categories && categories.length > 0) {
      return categories.map((c) => c.name);
    }
    return Array.from(new Set(products.map((p) => p.category))).filter(Boolean);
  }, [categories, products]);

  // Produtos filtrados do Cardápio
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) {
        return false;
      }
      if (searchCardapio.trim()) {
        const term = searchCardapio.toLowerCase();
        const matchesName = p.name.toLowerCase().includes(term);
        const matchesDesc = p.description?.toLowerCase().includes(term);
        const matchesCat = p.category?.toLowerCase().includes(term);
        if (!matchesName && !matchesDesc && !matchesCat) return false;
      }
      return true;
    });
  }, [products, selectedCategory, searchCardapio]);

  if (!isOpen) return null;

  const handleAddProduct = (prod: Product, quantityToAdd: number = 1) => {
    if (prod.status === 'Indisponível') {
      alert('Este produto está indisponível no cardápio.');
      return;
    }

    if (isComboProduct(prod)) {
      setComboModalProduct(prod);
      setComboDrinkType('refrigerante');
      setComboSelectedDrink(availableRefrigerantes[0] || 'Refrigerante Coca-Cola 100ml');
      setComboQty(quantityToAdd);
      return;
    }

    setItems((prev) => {
      const idx = prev.findIndex((i) => i.id === prod.id && !i.comboDetails);
      if (idx > -1) {
        const updated = [...prev];
        updated[idx].quantity += quantityToAdd;
        return updated;
      } else {
        return [
          ...prev,
          {
            id: prod.id,
            name: prod.name,
            price: prod.price,
            quantity: quantityToAdd,
          },
        ];
      }
    });
  };

  const handleConfirmComboModal = () => {
    if (!comboModalProduct) return;

    const comboDetails: ComboItemChoice = {
      fries: true,
      drinkType: comboDrinkType,
      drinkName: comboSelectedDrink,
    };
    const comboNotes = `🍟 Batata Frita Inclusa • ${comboDrinkType === 'suco' ? '🧃' : '🥤'} ${comboSelectedDrink}`;

    setItems((prev) => {
      const comboSignature = JSON.stringify(comboDetails);
      const idx = prev.findIndex(
        (i) => i.id === comboModalProduct.id && JSON.stringify(i.comboDetails) === comboSignature
      );

      if (idx > -1) {
        const updated = [...prev];
        updated[idx].quantity += comboQty;
        return updated;
      } else {
        return [
          ...prev,
          {
            id: comboModalProduct.id,
            name: comboModalProduct.name,
            price: comboModalProduct.price,
            quantity: comboQty,
            comboDetails,
            notes: comboNotes,
          },
        ];
      }
    });

    setComboModalProduct(null);
  };

  const handleUpdateItemQty = (prodId: number, delta: number) => {
    setItems((prev) => {
      return prev
        .map((item) => {
          if (item.id === prodId) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean) as OrderItem[];
    });
  };

  const handleRemoveItem = (prodId: number) => {
    setItems((prev) => prev.filter((i) => i.id !== prodId));
  };

  const deliveryFee =
    origin === 'Delivery' && neighborhood
      ? DELIVERY_ZONES.find((z) => z.name === neighborhood)?.fee || 0
      : 0;

  const subtotalAmount = items.reduce((acc, i) => {
    const itemTotal = i.price * i.quantity;
    const addonsTotal =
      (i.addons || []).reduce((sum, a) => sum + a.price * a.quantity, 0) * i.quantity;
    return acc + itemTotal + addonsTotal;
  }, 0);
  const totalAmount = subtotalAmount + deliveryFee;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (items.length === 0) {
      alert('Selecione ao menos um produto do cardápio para o pedido.');
      setActiveTab('cardapio');
      return;
    }

    if (!clientName.trim()) {
      alert('Informe o nome do cliente.');
      setActiveTab('dados');
      return;
    }

    if (origin === 'Delivery' && (!address.trim() || !neighborhood.trim())) {
      alert('Preencha o endereço completo e bairro para pedidos de delivery.');
      setActiveTab('dados');
      return;
    }

    const now = new Date();
    const dateTimeStr =
      now.toLocaleDateString('pt-BR') +
      ' — ' +
      now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    const cleanPhone = phone.replace(/\D/g, '');

    const parsedChangeFor = changeFor ? parseFloat(changeFor.replace(',', '.')) : 0;
    const amountReceived =
      paymentMethod === 'Dinheiro' && parsedChangeFor > totalAmount ? parsedChangeFor : undefined;
    const changeGiven = amountReceived ? amountReceived - totalAmount : undefined;

    const finalOrigin = origin.startsWith('Mesa')
      ? origin
      : origin === 'Delivery'
      ? 'Delivery'
      : 'Retirada no Balcão';

    const newOrder: Order = {
      id: 0,
      dateTime: dateTimeStr,
      origin: finalOrigin,
      clientName: clientName.trim(),
      items: JSON.parse(JSON.stringify(items)),
      total: totalAmount,
      status: 'Em Preparação', // Vai direto para a esteira
      paymentMethod,
      amountReceived,
      changeGiven,
      obs: orderNotes.trim() || undefined,
      deliveryDetails:
        origin === 'Delivery' || cleanPhone || (paymentMethod==='PIX' && payerEmail.trim())
          ? {
              address: origin === 'Delivery' ? address.trim() : 'Retirada no Balcão',
              number: origin === 'Delivery' ? houseNumber.replace(/\D/g, '') : '',
              neighborhood: origin === 'Delivery' ? neighborhood.trim() : 'Balcão',
              phone: cleanPhone, whatsappConsent,
              payerEmail: !origin.startsWith('Mesa') && paymentMethod==='PIX' && payerEmail.trim() ? payerEmail.trim() : undefined,
              deliveryFee: origin === 'Delivery' ? deliveryFee : undefined,
            }
          : null,
      operator: 'Balcão',
    };

    if (!await send(newOrder)) return;
    setPayerEmail('');
    setWhatsappConsent(false);
    onClose();

    // Limpar campos
    setClientName('');
    setAddress('');
    setHouseNumber('');
    setNeighborhood('');
    setPhone('');
    setChangeFor('');
    setOrderNotes('');
    setItems([]);
    setActiveTab('cardapio');
  };

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 z-50 no-print">
      <div className="bg-[#121212] border border-neutral-800 w-full max-w-5xl rounded-3xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header do Modal */}
        <div className="bg-neutral-950 p-4 sm:p-5 border-b border-neutral-800 flex justify-between items-center flex-shrink-0">
          <div className="flex items-center gap-3">
            <span className="p-2.5 bg-red-950/70 border border-red-800/80 rounded-2xl text-red-500">
              <Store className="w-5 h-5 sm:w-6 sm:h-6" />
            </span>
            <div>
              <h2 className="text-base sm:text-xl font-black uppercase text-white tracking-tight flex items-center gap-2">
                Cardápio do Balcão • Pedido Manual
              </h2>
              <p className="text-xs text-neutral-400 hidden sm:block">
                Consulte os produtos do cardápio, monte o pedido do cliente e envie diretamente para a esteira.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Mobile Tab Switcher */}
            <div className="flex sm:hidden bg-neutral-900 p-1 rounded-xl border border-neutral-800 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('cardapio')}
                className={`px-2.5 py-1 rounded-lg font-bold transition ${
                  activeTab === 'cardapio' ? 'bg-red-600 text-white' : 'text-neutral-400'
                }`}
              >
                Cardápio
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('dados')}
                className={`px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1 ${
                  activeTab === 'dados' ? 'bg-red-600 text-white' : 'text-neutral-400'
                }`}
              >
                <span>Pedido</span>
                {items.length > 0 && (
                  <span className="bg-white text-black text-[10px] font-black px-1.5 rounded-full">
                    {items.length}
                  </span>
                )}
              </button>
            </div>

            <button
              onClick={onClose}
              className="text-neutral-400 hover:text-white p-2 rounded-xl hover:bg-neutral-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Corpo do Modal: Split View (Cardápio à Esquerda, Pedido à Direita) */}
        <div className="flex-grow flex flex-col md:flex-row overflow-hidden">
          {/* Coluna 1: Cardápio Completo (Produtos & Categorias) */}
          <div
            className={`md:w-7/12 flex flex-col border-b md:border-b-0 md:border-r border-neutral-800 bg-neutral-900/60 p-4 sm:p-5 overflow-hidden ${
              activeTab === 'cardapio' ? 'flex' : 'hidden md:flex'
            }`}
          >
            {/* Barra de Busca no Cardápio */}
            <div className="relative mb-3 flex-shrink-0">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                type="text"
                placeholder="Buscar hambúrguer, bebida ou porção no cardápio..."
                value={searchCardapio}
                onChange={(e) => setSearchCardapio(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-red-500"
              />
            </div>

            {/* Categorias Pills */}
            <div className="flex gap-1.5 overflow-x-auto pb-2.5 mb-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  selectedCategory === 'all'
                    ? 'bg-red-600 text-white shadow-md shadow-red-950/40'
                    : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
                }`}
              >
                Todos ({products.length})
              </button>
              {availableCategories.map((catName) => (
                <button
                  key={catName}
                  type="button"
                  onClick={() => setSelectedCategory(catName)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    selectedCategory === catName
                      ? 'bg-red-600 text-white shadow-md shadow-red-950/40'
                      : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
                  }`}
                >
                  {catName}
                </button>
              ))}
            </div>

            {/* Grid de Produtos do Cardápio */}
            <div className="flex-grow overflow-y-auto pr-1 space-y-2.5">
              {filteredProducts.length === 0 ? (
                <div className="py-12 text-center text-neutral-500 text-xs">
                  Nenhum produto encontrado no cardápio para esta busca.
                </div>
              ) : (
                filteredProducts.map((prod) => {
                  const itemInCart = items.find((i) => i.id === prod.id);
                  const isAvailable = prod.status !== 'Indisponível';

                  return (
                    <div
                      key={prod.id}
                      className={`p-3 rounded-2xl border transition flex items-center justify-between gap-3 ${
                        itemInCart
                          ? 'bg-neutral-950 border-red-900/80 shadow-sm'
                          : 'bg-neutral-950/70 border-neutral-800/80 hover:border-neutral-700'
                      } ${!isAvailable ? 'opacity-50' : ''}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {prod.image ? (
                          <img
                            src={prod.image}
                            alt={prod.name}
                            className="w-12 h-12 rounded-xl object-cover border border-neutral-800 flex-shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center text-xl flex-shrink-0">
                            🍔
                          </div>
                        )}
                        <div className="min-w-0">
                          <h4 className="text-xs sm:text-sm font-bold text-white truncate">
                            {prod.name}
                          </h4>
                          {prod.description && (
                            <p className="text-[10px] text-neutral-400 line-clamp-1 mt-0.5">
                              {prod.description}
                            </p>
                          )}
                          <div className="text-xs font-mono font-black text-amber-400 mt-1">
                            {formatCurrency(prod.price)}
                          </div>
                        </div>
                      </div>

                      {/* Controle de Adição */}
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {itemInCart ? (
                          <div className="flex items-center gap-1.5 bg-neutral-900 border border-neutral-800 p-1 rounded-xl">
                            <button
                              type="button"
                              onClick={() => handleUpdateItemQty(prod.id, -1)}
                              className="w-7 h-7 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-6 text-center font-mono font-black text-xs text-white">
                              {itemInCart.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUpdateItemQty(prod.id, 1)}
                              className="w-7 h-7 bg-red-600 hover:bg-red-500 text-white rounded-lg flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!isAvailable}
                            onClick={() => handleAddProduct(prod, 1)}
                            className="bg-red-600 hover:bg-red-500 disabled:bg-neutral-800 text-white px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center gap-1.5 cursor-pointer shadow-md shadow-red-950/40"
                          >
                            <Plus className="w-3.5 h-3.5" /> Adicionar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Botão Mobile para Ir para Dados */}
            <div className="pt-3 md:hidden border-t border-neutral-800 flex justify-between items-center flex-shrink-0">
              <span className="text-xs text-neutral-400 font-bold">
                {items.length} {items.length === 1 ? 'item' : 'itens'} no pedido
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('dados')}
                className="bg-red-600 hover:bg-red-500 text-white text-xs font-black uppercase px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-1.5 cursor-pointer"
              >
                <span>Avançar para Dados</span>
                <span className="font-mono">({formatCurrency(totalAmount)})</span>
              </button>
            </div>
          </div>

          {/* Coluna 2: Dados do Cliente & Carrinho */}
          <div
            className={`md:w-5/12 flex flex-col bg-[#141414] p-4 sm:p-5 overflow-hidden ${
              activeTab === 'dados' ? 'flex' : 'hidden md:flex'
            }`}
          >
            <form onSubmit={handleSubmit} className="flex flex-col h-full overflow-hidden">
              <div className="flex-grow overflow-y-auto pr-1 space-y-4">
                {/* Resumo dos Itens Selecionados */}
                <div className="bg-neutral-900 border border-neutral-800 p-3.5 rounded-2xl space-y-2">
                  <div className="flex justify-between items-center border-b border-neutral-800 pb-2">
                    <span className="text-xs font-bold text-white uppercase flex items-center gap-1.5">
                      <ShoppingBag className="w-4 h-4 text-red-500" /> Itens do Pedido ({items.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('cardapio')}
                      className="text-[10px] text-amber-400 hover:underline font-bold md:hidden"
                    >
                      + Adicionar do Cardápio
                    </button>
                  </div>

                  {items.length === 0 ? (
                    <p className="text-xs text-neutral-500 py-3 text-center">
                      Nenhum item selecionado. Escolha os itens ao lado no cardápio.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                      {items.map((item) => (
                        <div
                          key={item.id}
                          className="flex justify-between items-center text-xs bg-neutral-950 p-2.5 rounded-xl border border-neutral-850"
                        >
                          <div className="min-w-0 pr-2">
                            <span className="font-bold text-white block truncate">
                              {item.quantity}x {item.name}
                            </span>
                            {item.comboDetails && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {item.comboDetails.fries && (
                                  <span className="bg-amber-950/80 border border-amber-800/80 text-amber-300 text-[9px] font-bold px-1.5 py-0.5 rounded">
                                    🍟 Batata Inclusa
                                  </span>
                                )}
                                {item.comboDetails.drinkName && (
                                  <span className="bg-cyan-950/80 border border-cyan-800/80 text-cyan-300 text-[9px] font-bold px-1.5 py-0.5 rounded">
                                    {item.comboDetails.drinkType === 'suco' ? '🧃' : '🥤'} {item.comboDetails.drinkName}
                                  </span>
                                )}
                              </div>
                            )}
                            <span className="text-[10px] text-neutral-500 font-mono mt-0.5 block">
                              {formatCurrency(item.price)} cada
                            </span>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className="font-bold font-mono text-amber-400">
                              {formatCurrency(item.price * item.quantity)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item.id)}
                              className="text-red-400 hover:text-red-300 p-1 rounded-lg hover:bg-neutral-900 transition cursor-pointer"
                              title="Remover item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Origem e Dados do Cliente */}
                <div className="space-y-3">
                  {initialOrigin?.startsWith('Mesa') ? (
                    <div className="bg-gradient-to-r from-amber-950/70 via-neutral-900 to-amber-950/40 p-3 rounded-2xl border border-amber-500/50 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="text-xl">🍽️</span>
                        <div>
                          <span className="text-xs font-black uppercase text-amber-400 block tracking-wider">
                            Atendimento na {origin}
                          </span>
                          <span className="text-[10px] text-neutral-400">
                            Os itens serão lançados na conta desta mesa
                          </span>
                        </div>
                      </div>
                      {tableOptions && tableOptions.length > 1 && (
                        <select
                          value={origin}
                          onChange={(e) => setOrigin(e.target.value)}
                          className="bg-neutral-950 border border-neutral-700 text-white text-xs font-bold rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-amber-500"
                        >
                          {tableOptions.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
                        Origem do Pedido
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => setOrigin('Balcão')}
                          className={`py-2 px-2 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                            origin === 'Balcão'
                              ? 'bg-red-600 text-white border-red-500 shadow-md shadow-red-950/40'
                              : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                          }`}
                        >
                          <Store className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">Balcão</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setOrigin('Delivery')}
                          className={`py-2 px-2 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                            origin === 'Delivery'
                              ? 'bg-purple-600 text-white border-purple-500 shadow-md shadow-purple-950/40'
                              : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                          }`}
                        >
                          <Bike className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">Delivery</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setOrigin(tableOptions[0] || 'Mesa 1')}
                          className={`py-2 px-2 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                            origin.startsWith('Mesa')
                              ? 'bg-amber-600 text-white border-amber-500 shadow-md shadow-amber-950/40'
                              : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                          }`}
                        >
                          <span className="text-sm">🍽️</span> <span className="truncate">Mesa</span>
                        </button>
                      </div>

                      {origin.startsWith('Mesa') && (
                        <div className="mt-2 bg-neutral-900 p-2.5 rounded-xl border border-amber-500/40 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-amber-400 flex items-center gap-1.5">
                            <span>🍽️</span> Selecione a Mesa:
                          </span>
                          <select
                            value={origin}
                            onChange={(e) => setOrigin(e.target.value)}
                            className="bg-neutral-950 border border-neutral-700 text-white text-xs font-bold rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-amber-500"
                          >
                            {(tableOptions.length > 0 ? tableOptions : ['Mesa 1', 'Mesa 2', 'Mesa 3', 'Mesa 4', 'Mesa 5', 'Mesa 6', 'Mesa 7', 'Mesa 8', 'Mesa 9', 'Mesa 10', 'Mesa 11', 'Mesa 12']).map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
                        Nome do Cliente *
                      </label>
                      <input
                        type="text"
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        placeholder="Ex: João da Silva"
                        required
                        className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
                        WhatsApp do Cliente
                      </label>
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                        placeholder="91985868932"
                        className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500 font-mono"
                      />
                    </div>
                  </div>

                  <label className="flex gap-2 text-xs items-center text-neutral-200">
                    <input type="checkbox" checked={whatsappConsent} onChange={e=>setWhatsappConsent(e.target.checked)}/>
                    Cliente autorizou receber a via pelo WhatsApp
                  </label>
                  {origin === 'Delivery' && (
                    <div className="bg-neutral-950 p-3 rounded-2xl border border-neutral-800 space-y-2 text-xs">
                      <span className="text-[10px] font-bold text-purple-400 uppercase block">
                        📍 Endereço de Entrega
                      </span>
                      <div>
                        <input
                          type="text"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="Rua, Travessa, Avenida *"
                          required
                          className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={houseNumber}
                          onChange={(e) => setHouseNumber(e.target.value.replace(/\D/g, ''))}
                          placeholder="Nº da Casa *"
                          required
                          className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500 font-mono"
                        />
                        <select
                          value={neighborhood}
                          onChange={(e) => setNeighborhood(e.target.value)}
                          required
                          className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                        >
                          <option value="">Selecione o Bairro *</option>
                          {DELIVERY_ZONES.map((zone) => (
                            <option key={zone.name} value={zone.name}>
                              {zone.name} (+ {formatCurrency(zone.fee)})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Forma de Pagamento (Removido do cardápio das mesas, pois a mesa paga apenas no fechamento da conta) */}
                  {!origin.startsWith('Mesa') && (
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
                        Forma de Pagamento
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                        className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500 font-bold"
                      >
                        <option value="PIX">⚡ PIX</option>
                        <option value="Cartão de Crédito">💳 Cartão de Crédito</option>
                        <option value="Cartão de Débito">💳 Cartão de Débito</option>
                        <option value="Dinheiro">💵 Dinheiro (Espécie)</option>
                      </select>

                      {paymentMethod === 'PIX' && (
                        <label className="block text-xs text-neutral-300 mt-2">
                          E-mail do pagador para gerar Pix pelo Mercado Pago
                          <input type="email" maxLength={254} autoComplete="email" value={payerEmail}
                            onChange={e=>setPayerEmail(e.target.value)} placeholder="nome@exemplo.com"
                            className="mt-1 w-full bg-neutral-950 rounded-xl border border-neutral-700 p-3 text-white" />
                          Sem e-mail, combine o pagamento com o Balcão.
                        </label>
                      )}
                      {paymentMethod === 'Dinheiro' && (
                        <div className="mt-2">
                          <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                            Troco para quanto? (Opcional)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            value={changeFor}
                            onChange={(e) => setChangeFor(e.target.value)}
                            placeholder="Ex: 50.00"
                            className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-500"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Footer com Total e Botão de Envio */}
              <div className="pt-3 border-t border-neutral-800 space-y-2 flex-shrink-0">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-neutral-400 font-bold">Subtotal:</span>
                  <span className="font-mono text-neutral-300">{formatCurrency(subtotalAmount)}</span>
                </div>
                {deliveryFee > 0 && (
                  <div className="flex justify-between items-center text-xs text-purple-400">
                    <span>Taxa de Entrega:</span>
                    <span className="font-mono">+{formatCurrency(deliveryFee)}</span>
                  </div>
                )}
                <div className="flex justify-between items-center text-sm font-black border-t border-neutral-800/80 pt-1.5">
                  <span className="text-white">TOTAL:</span>
                  <span className="font-mono text-amber-400 text-base">
                    {formatCurrency(totalAmount)}
                  </span>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white font-bold py-3 rounded-xl uppercase text-xs transition cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={sending || items.length === 0}
                    className="flex-1 bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-black py-3 rounded-xl uppercase text-xs shadow-lg shadow-red-950/50 transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" /> {sending ? "Enviando…" : "Enviar Pedido"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Sub-modal de Customização de Combo do Balcão */}
      {comboModalProduct && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 z-[60] animate-in fade-in duration-200">
          <div className="bg-[#121212] border border-neutral-700 w-full max-w-md rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-start border-b border-neutral-800 pb-3">
              <div>
                <span className="bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] font-black uppercase px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                  🍟 Configurar Combo
                </span>
                <h3 className="text-base font-black uppercase text-white tracking-tight mt-1">
                  {comboModalProduct.name}
                </h3>
                <span className="text-xs font-black text-amber-400">
                  {formatCurrency(comboModalProduct.price)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setComboModalProduct(null)}
                className="text-neutral-500 hover:text-white p-1"
              >
                <XCircle className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-3.5 max-h-[60vh] overflow-y-auto pr-1">
              {/* 1. Batata Frita Inclusa */}
              <div className="bg-neutral-900 border border-amber-500/30 rounded-2xl p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="text-xl">🍟</span>
                  <div>
                    <h4 className="text-xs font-black uppercase text-white">Batata Frita Crocante</h4>
                    <p className="text-[10px] text-amber-400 font-bold">✓ Inclusa automaticamente no combo</p>
                  </div>
                </div>
                <span className="bg-emerald-950 text-emerald-400 border border-emerald-800 text-[10px] font-black uppercase px-2 py-0.5 rounded-full">
                  Grátis
                </span>
              </div>

              {/* 2. Seleção de Bebida Inclusa */}
              <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5">
                <div className="flex justify-between items-center">
                  <h4 className="text-xs font-black uppercase text-white flex items-center gap-1.5">
                    <span>🥤</span> Bebida Inclusa
                  </h4>
                  <span className="text-[10px] text-neutral-400 font-bold uppercase">1 opção inclusa</span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setComboDrinkType('refrigerante');
                      if (!comboSelectedDrink.toLowerCase().includes('refrigerante') && !comboSelectedDrink.toLowerCase().includes('coca') && !comboSelectedDrink.toLowerCase().includes('guaraná')) {
                        setComboSelectedDrink(availableRefrigerantes[0] || 'Refrigerante Coca-Cola 100ml');
                      }
                    }}
                    className={`p-2 rounded-xl border text-left transition flex items-center gap-2 cursor-pointer ${
                      comboDrinkType === 'refrigerante'
                        ? 'bg-red-950/70 border-red-500 text-white shadow-md'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                  >
                    <span className="text-base">🥤</span>
                    <div>
                      <p className="text-xs font-black uppercase leading-tight">Refrigerante</p>
                      <p className="text-[9px] font-bold text-amber-400">100ml Incluso</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setComboDrinkType('suco');
                      if (!comboSelectedDrink.toLowerCase().includes('suco')) {
                        setComboSelectedDrink(availableSucos[0] || 'Suco Natural de Laranja 500ml');
                      }
                    }}
                    className={`p-2 rounded-xl border text-left transition flex items-center gap-2 cursor-pointer ${
                      comboDrinkType === 'suco'
                        ? 'bg-amber-950/70 border-amber-500 text-white shadow-md'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                  >
                    <span className="text-base">🧃</span>
                    <div>
                      <p className="text-xs font-black uppercase leading-tight">Suco Natural</p>
                      <p className="text-[9px] font-bold text-emerald-400">Do Cardápio</p>
                    </div>
                  </button>
                </div>

                {comboDrinkType === 'refrigerante' ? (
                  <div className="space-y-1 pt-1">
                    <p className="text-[10px] font-bold uppercase text-neutral-400">Sabores de Refrigerante 100ml:</p>
                    <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                      {availableRefrigerantes.map((soda) => {
                        const isSelected = comboSelectedDrink === soda;
                        return (
                          <button
                            key={soda}
                            type="button"
                            onClick={() => setComboSelectedDrink(soda)}
                            className={`w-full p-2 rounded-xl text-left text-xs font-bold transition flex items-center justify-between border cursor-pointer ${
                              isSelected
                                ? 'bg-red-600/20 border-red-500 text-white font-black'
                                : 'bg-neutral-950 border-neutral-800/80 text-neutral-300 hover:bg-neutral-800/60'
                            }`}
                          >
                            <span className="truncate">🥤 {soda}</span>
                            <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                              isSelected ? 'border-red-500 bg-red-600 text-white text-[8px]' : 'border-neutral-700'
                            }`}>
                              {isSelected && '✓'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1 pt-1">
                    <p className="text-[10px] font-bold uppercase text-neutral-400">Sucos do Cardápio:</p>
                    <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                      {availableSucos.map((suco) => {
                        const isSelected = comboSelectedDrink === suco;
                        return (
                          <button
                            key={suco}
                            type="button"
                            onClick={() => setComboSelectedDrink(suco)}
                            className={`w-full p-2 rounded-xl text-left text-xs font-bold transition flex items-center justify-between border cursor-pointer ${
                              isSelected
                                ? 'bg-amber-600/20 border-amber-500 text-white font-black'
                                : 'bg-neutral-950 border-neutral-800/80 text-neutral-300 hover:bg-neutral-800/60'
                            }`}
                          >
                            <span className="truncate">🧃 {suco}</span>
                            <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                              isSelected ? 'border-amber-500 bg-amber-600 text-white text-[8px]' : 'border-neutral-700'
                            }`}>
                              {isSelected && '✓'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-neutral-800 pt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setComboModalProduct(null)}
                className="w-1/3 bg-neutral-800 hover:bg-neutral-700 text-white font-bold py-2.5 rounded-xl uppercase text-xs transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmComboModal}
                className="w-2/3 bg-red-600 hover:bg-red-500 text-white font-black py-2.5 rounded-xl uppercase text-xs shadow-lg shadow-red-950/50 transition cursor-pointer"
              >
                Adicionar Combo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
