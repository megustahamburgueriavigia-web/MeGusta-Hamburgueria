import {useOrderSubmission} from '../../lib/useOrderSubmission';
import { ClientOrders } from './ClientOrders';
import React, { useState, useEffect } from 'react';
import { Category, Order, OrderItem, PaymentMethod, Product, ComboItemChoice } from '../../types';
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  Truck,
  Store,
  CheckCircle2,
  XCircle,
  Search,
  Home,
  FileText,
  Sparkles,
  X,
  Package,
  Bell,
} from 'lucide-react';
import { formatCurrency, padOrderId } from '../../lib/printer';
import { DELIVERY_ZONES } from '../../lib/deliveryZones';

import { PixConfig } from '../../types';
import {
  getOrCreateClientDeviceToken,
  loadMyOrderIds,
  saveMyOrderId,
} from '../../lib/storage';
import { requestTableBillInDb } from '../../lib/dbServices';

interface ClientMenuProps {
  categories: Category[];
  products: Product[];
  onAddOrder: (newOrder: Order) => Promise<Order | void>;
  isStoreOpen?: boolean;
  pixConfig?: PixConfig | null;
}

export const ClientMenu: React.FC<ClientMenuProps> = ({
  categories,
  products,
  onAddOrder,
  isStoreOpen = true,
  pixConfig,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('todas');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'menu' | 'orders'>('menu');
  const [myOrderIds, setMyOrderIds] = useState<number[]>(() => loadMyOrderIds());
  
  useEffect(() => {
    localStorage.setItem('myOrderIds', JSON.stringify(myOrderIds));
  }, [myOrderIds]);

  useEffect(() => {
    const handleOpenOrders = () => setActiveTab('orders');
    const handleOpenMenu = () => setActiveTab('menu');
    window.addEventListener('megusta:open-my-orders', handleOpenOrders);
    window.addEventListener('megusta:open-menu', handleOpenMenu);
    return () => {
      window.removeEventListener('megusta:open-my-orders', handleOpenOrders);
      window.removeEventListener('megusta:open-menu', handleOpenMenu);
    };
  }, []);
  
  const [cart, setCart] = useState<OrderItem[]>(() => { try { const saved = localStorage.getItem('clientCart'); return saved ? JSON.parse(saved) : []; } catch { return []; } });
  const [checkoutType, setCheckoutType] = useState<'delivery' | 'pickup'>(() => { return (localStorage.getItem('checkoutType') as any) || 'delivery'; });
  const [isEditingAddress, setIsEditingAddress] = useState(!localStorage.getItem('clientAddress'));
  const [isClosedModalOpen, setIsClosedModalOpen] = useState(false);
  const [isCartModalOpen, setIsCartModalOpen] = useState(false);
  const [tableOrigin, setTableOrigin] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tableNum = params.get('table');
    if (tableNum) {
      setCheckoutType('pickup');
      setTableOrigin(`Mesa ${tableNum}`);
    }
    
    const trackId = params.get('track');
    if (trackId) {
      const orderId = parseInt(trackId, 10);
      if (!isNaN(orderId)) {
        setMyOrderIds(prev => {
          if (!prev.includes(orderId)) {
            return [...prev, orderId];
          }
          return prev;
        });
        setActiveTab('orders');
        
        // Optional: Clean up URL without reloading
        const url = new URL(window.location.href);
        url.searchParams.delete('track');
        window.history.replaceState({}, '', url);
      }
    }
  }, []);

  // Checkout Form Fields
  const [clientName, setClientName] = useState(() => localStorage.getItem('clientName') || '');
  const [address, setAddress] = useState(() => localStorage.getItem('clientAddress') || '');
  const [houseNumber, setHouseNumber] = useState(() => localStorage.getItem('clientHouseNumber') || '');
  const [neighborhood, setNeighborhood] = useState(() => localStorage.getItem('clientNeighborhood') || '');
  const [reference, setReference] = useState(() => localStorage.getItem('clientReference') || '');
  const [payerEmail,setPayerEmail] = useState('');
  const [whatsappConsent,setWhatsappConsent] = useState(false);
  const {sending,send}=useOrderSubmission(onAddOrder);
  const [phone, setPhone] = useState(() => localStorage.getItem('clientPhone') || '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(() => (localStorage.getItem('clientPaymentMethod') as PaymentMethod) || 'PIX');
  const [changeFor, setChangeFor] = useState<string>('');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Confirmation state
  const [lastSubmittedOrder, setLastSubmittedOrder] = useState<Order | null>(null);

  // Table Bill Request State
  const [isBillRequested, setIsBillRequested] = useState<boolean>(false);
  const [billRequestSuccess, setBillRequestSuccess] = useState<string | null>(null);
  const [isRequestingBill, setIsRequestingBill] = useState<boolean>(false);

  const handleRequestBill = async () => {
    if (!tableOrigin) return;
    setIsRequestingBill(true);
    try {
      await requestTableBillInDb(tableOrigin,getOrCreateClientDeviceToken());
      setIsBillRequested(true);
      setBillRequestSuccess(`✅ Conta solicitada com sucesso! Aguarde o atendimento ou pague no balcão.`);
    } catch (err) {
      console.error('Erro ao pedir conta:', err);
      alert('Não foi possível enviar a solicitação da conta no momento. Por favor chame o atendente no balcão.');
    } finally {
      setIsRequestingBill(false);
    }
  };
  
  // Persist cart and form data
  useEffect(() => {
    localStorage.setItem('clientCart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem('checkoutType', checkoutType);
    localStorage.setItem('clientName', clientName);
    localStorage.setItem('clientAddress', address);
    localStorage.setItem('clientHouseNumber', houseNumber);
    localStorage.setItem('clientNeighborhood', neighborhood);
    localStorage.setItem('clientReference', reference);
    localStorage.setItem('clientPhone', phone);
    localStorage.setItem('clientPaymentMethod', paymentMethod);
  }, [checkoutType, clientName, address, houseNumber, neighborhood, reference, phone, paymentMethod]);
  const [selectedProductForAddon, setSelectedProductForAddon] = useState<Product | null>(null);
  const [selectedAddons, setSelectedAddons] = useState<{ [addonName: string]: number }>({});
  const [addonModalQty, setAddonModalQty] = useState(1);

  // Combo drink states
  const [comboDrinkType, setComboDrinkType] = useState<'refrigerante' | 'suco'>('refrigerante');
  const [comboSelectedDrink, setComboSelectedDrink] = useState<string>('Refrigerante Coca-Cola 100ml');

  // Helper para identificar se um produto é Combo
  const isComboProduct = (p: Product | null | undefined): boolean => {
    if (!p) return false;
    const cat = p.category ? p.category.toLowerCase() : '';
    const name = p.name ? p.name.toLowerCase() : '';
    return p.isCombo === true || cat.includes('combo') || name.includes('combo');
  };

  // Sucos disponíveis dinamicamente no cardápio
  const availableSucos = React.useMemo(() => {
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

    if (fromMenu.length > 0) {
      return Array.from(new Set(fromMenu));
    }

    return [
      'Suco Natural de Laranja 500ml',
      'Suco Natural de Acerola 500ml',
      'Suco Natural de Maracujá 500ml',
      'Suco Natural de Cupuaçu 500ml',
      'Suco Natural de Goiaba 500ml',
    ];
  }, [products]);

  // Refrigerantes inclusos (100ml / opções disponíveis)
  const availableRefrigerantes = React.useMemo(() => {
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
          (cat.includes('bebida') || cat.includes('refrigerante') || cat.includes('refrigerantes')) &&
          !name.includes('suco') &&
          p.status !== 'Indisponível'
        );
      })
      .map((p) => (p.name.toLowerCase().includes('100ml') ? p.name : `${p.name} (100ml)`));

    if (fromMenu.length > 0) {
      return Array.from(new Set([...sodas, ...fromMenu]));
    }
    return sodas;
  }, [products]);

  // Filtered products list
  const filteredProducts = products.filter((p) => {
    const matchCategory =
      selectedCategory === 'todas' || p.category === selectedCategory;
    const matchSearch =
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.description.toLowerCase().includes(searchTerm.toLowerCase());
    return matchCategory && matchSearch;
  });

  // Store closure uses the global state that can be manually overridden or auto-toggled
  const isClosed = !isStoreOpen;

  const handleAddToCart = (product: Product) => {
    if (isClosed) {
      setIsClosedModalOpen(true);
      return;
    }
    if (product.status === 'Indisponível') return;

    const isCombo = isComboProduct(product);

    // Se for combo ou tiver adicionais opcionais, abre modal de customização
    if (isCombo || (product.addons && product.addons.length > 0)) {
      setSelectedProductForAddon(product);
      setSelectedAddons({});
      setAddonModalQty(1);
      if (isCombo) {
        setComboDrinkType('refrigerante');
        setComboSelectedDrink(availableRefrigerantes[0] || 'Refrigerante Coca-Cola 100ml');
      }
      return;
    }

    setCart((prevCart) => {
      const existingIndex = prevCart.findIndex(
        (i) => i.id === product.id && (!i.addons || i.addons.length === 0) && !i.comboDetails
      );
      if (existingIndex > -1) {
        const updated = [...prevCart];
        updated[existingIndex].quantity += 1;
        return updated;
      } else {
        return [
          ...prevCart,
          {
            id: product.id,
            name: product.name,
            price: product.price,
            quantity: 1,
            addons: [],
          },
        ];
      }
    });
  };

  const handleConfirmAddonModal = () => {
    if (!selectedProductForAddon) return;

    const isCombo = isComboProduct(selectedProductForAddon);
    const addonsToAdd: import('../../types').OrderItemAddon[] = [];

    for (const addon of selectedProductForAddon.addons || []) {
      const qty = selectedAddons[addon.name] || 0;
      if (qty > 0) {
        addonsToAdd.push({
          name: addon.name,
          price: addon.price,
          quantity: qty,
        });
      }
    }

    const comboDetails: ComboItemChoice | undefined = isCombo
      ? {
          fries: true,
          drinkType: comboDrinkType,
          drinkName: comboSelectedDrink,
        }
      : undefined;

    const comboNotes = isCombo
      ? `🍟 Batata Frita Inclusa • ${comboDrinkType === 'suco' ? '🧃' : '🥤'} ${comboSelectedDrink}`
      : undefined;

    setCart((prevCart) => {
      const addonsSignature = JSON.stringify(addonsToAdd);
      const comboSignature = JSON.stringify(comboDetails);
      const existingIndex = prevCart.findIndex(
        (i) =>
          i.id === selectedProductForAddon.id &&
          JSON.stringify(i.addons || []) === addonsSignature &&
          JSON.stringify(i.comboDetails) === comboSignature
      );
      
      if (existingIndex > -1) {
        const updated = [...prevCart];
        updated[existingIndex].quantity += addonModalQty;
        return updated;
      } else {
        return [
          ...prevCart,
          {
            id: selectedProductForAddon.id,
            name: selectedProductForAddon.name,
            price: selectedProductForAddon.price,
            quantity: addonModalQty,
            addons: addonsToAdd,
            comboDetails,
            notes: comboNotes,
          },
        ];
      }
    });

    setSelectedProductForAddon(null);
  };

  const handleUpdateQty = (index: number, delta: number) => {
    setCart((prevCart) => {
      const updated = [...prevCart];
      const item = updated[index];
      const newQty = item.quantity + delta;

      if (newQty <= 0) {
        return updated.filter((_, i) => i !== index);
      } else {
        updated[index] = { ...item, quantity: newQty };
        return updated;
      }
    });
  };

  const handleRemoveFromCart = (index: number) => {
    setCart((prevCart) => prevCart.filter((_, i) => i !== index));
  };

  const deliveryFee = checkoutType === 'delivery' && neighborhood
    ? DELIVERY_ZONES.find(z => z.name === neighborhood)?.fee || 0
    : 0;

  const cartSubtotal = cart.reduce((acc, item) => {
    const itemTotal = item.price * item.quantity;
    const addonsTotal = (item.addons || []).reduce((sum, a) => sum + (a.price * a.quantity), 0) * item.quantity;
    return acc + itemTotal + addonsTotal;
  }, 0);
  const cartTotal = cartSubtotal + deliveryFee;

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);

    if (isClosed) {
      setIsClosedModalOpen(true);
      return;
    }

    if (cart.length === 0) {
      setCheckoutError('Seu carrinho está vazio. Adicione produtos antes de finalizar.');
      return;
    }

    if (!clientName.trim()) {
      setCheckoutError('Por favor, informe seu nome para o pedido.');
      return;
    }

    if (!phone.trim()) {
      setCheckoutError('Por favor, informe seu número de WhatsApp.');
      return;
    }

    if (checkoutType === 'delivery') {
      if (!address.trim() || !houseNumber.trim() || !neighborhood.trim()) {
        setCheckoutError('Por favor, preencha todos os campos obrigatórios de entrega (Endereço, Nº da Casa, Bairro).');
        return;
      }
    }

    const now = new Date();
    const dateTimeStr =
      now.toLocaleDateString('pt-BR') +
      ' — ' +
      now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    let amountReceived = paymentMethod === 'Dinheiro' && changeFor ? parseFloat(changeFor.replace(',', '.')) : undefined;
    let changeGiven = undefined;
    
    if (paymentMethod === 'Dinheiro' && amountReceived !== undefined && !isNaN(amountReceived)) {
      if (amountReceived < cartTotal) {
        setCheckoutError(`O valor para troco (R$ ${amountReceived.toFixed(2)}) não pode ser menor que o total do pedido (R$ ${cartTotal.toFixed(2)}).`);
        return;
      }
      changeGiven = amountReceived - cartTotal;
    } else if (paymentMethod === 'Dinheiro') {
      amountReceived = undefined;
    }


    const protocolCode = `MGH-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
    let clientDeviceToken: string;
    try {clientDeviceToken=getOrCreateClientDeviceToken();}
    catch {
      setCheckoutError('Ative o armazenamento no navegador para enviar o pedido.');
      return;
    }
    const cleanClientPhone = phone.replace(/\D/g, '');

    const newOrder: Order = {
      id: 0, // Will be assigned sequentially in App state
      protocol: protocolCode,
      paid: false,
      clientDeviceToken,
      clientPhone: cleanClientPhone,
      dateTime: dateTimeStr,
      origin: checkoutType === 'delivery' ? 'Delivery' : (tableOrigin || 'Retirada no Balcão'),
      clientName: clientName.trim(),
      items: JSON.parse(JSON.stringify(cart)),
      total: Number(cartTotal.toFixed(2)),
      status: 'Novo',
      paymentMethod,
      amountReceived,
      changeGiven,
      deliveryDetails: {
          address: checkoutType === 'delivery' ? address.trim() : '',
          number: checkoutType === 'delivery' ? houseNumber.replace(/\D/g, '') : '',
          neighborhood: checkoutType === 'delivery' ? neighborhood.trim() : '',
          reference: checkoutType === 'delivery' ? reference.trim() : '',
          phone: cleanClientPhone, whatsappConsent,
          payerEmail: !tableOrigin && paymentMethod==='PIX' && payerEmail.trim() ? payerEmail.trim() : undefined,
          deliveryFee: checkoutType === 'delivery' ? deliveryFee : 0,
      },
    };

    if (sending) return;
    const finalOrder = await send(newOrder);
    if (finalOrder) {
      setPayerEmail('');
    setWhatsappConsent(false);
      setActiveTab('orders');
      setLastSubmittedOrder(finalOrder);
      if (finalOrder.id && finalOrder.id > 3) {
        saveMyOrderId(finalOrder.id);
        setMyOrderIds((prev) => (prev.includes(finalOrder.id) ? prev : [finalOrder.id, ...prev]));
      }
    } else {
      setCheckoutError('Envio sem confirmação. Confira Meus Pedidos ou consulte o balcão antes de repetir.');
      return;
    }

    // Reset Form & Cart
    setCart([]);
    setClientName('');
    setAddress('');
    setHouseNumber('');
    setNeighborhood('');
    setReference('');
    setPhone('');
    setChangeFor('');
    setIsCartModalOpen(false);
  };

  const getCategoryIcon = (name: string) => {
    const n = name.toLowerCase();
    if (n.includes('hambúrguer') || n.includes('artesanal') || n.includes('burger')) return '🍔';
    if (n.includes('batata') || n.includes('porç') || n.includes('frita')) return '🍟';
    if (n.includes('bebida') || n.includes('refri') || n.includes('suco') || n.includes('cerveja')) return '🥤';
    if (n.includes('sobremesa') || n.includes('doce') || n.includes('sorvete')) return '🍨';
    if (n.includes('combo') || n.includes('promo')) return '🔥';
    if (n.includes('adicional') || n.includes('molho') || n.includes('queijo')) return '🧀';
    return '🍽️';
  };

  const getCategoryCount = (catName: string) => {
    if (catName === 'todas') return products.length;
    return products.filter((p) => p.category === catName).length;
  };

  const activeOrdersCount = myOrderIds.filter((id) => id > 3).length;

  return (
    <div className="space-y-6 w-full max-w-full overflow-x-hidden">
      {/* Hero Header Banner */}
      <div className="bg-[#121212] border border-[#222] rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-5 pointer-events-none select-none">
          <span className="text-[120px] sm:text-[180px] font-black italic">ME GUSTA</span>
        </div>
        <div className="relative z-10 max-w-2xl space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-[#fbbf24]/10 text-[#fbbf24] border border-[#fbbf24]/20">
              <Sparkles className="w-3.5 h-3.5" /> Cardápio Digital Sol Nascente
            </span>
            {activeOrdersCount > 0 && (
              <button
                onClick={() => setActiveTab('orders')}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 transition cursor-pointer"
              >
                <span>📦 Acompanhar ({activeOrdersCount})</span>
              </button>
            )}
          </div>
          <h2 className="text-3xl sm:text-5xl font-black text-white tracking-tight uppercase italic leading-none">
            SABOR ARTESANAL & <span className="text-[#fbbf24]">AGILIDADE</span>
          </h2>
          <p className="text-xs sm:text-sm text-neutral-400 font-medium">
            Escolha seus hambúrgueres e acompanhamentos artesanais. Entregamos direto na sua casa ou preparamos para rápida retirada no balcão!
          </p>
        </div>
      </div>

      {/* Banner de Atendimento em Mesa via QR Code */}
      {tableOrigin && (
        <div className="space-y-3">
          <div className="bg-gradient-to-r from-amber-950/80 via-neutral-900 to-red-950/80 border-2 border-amber-500/80 rounded-3xl p-5 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-2xl text-amber-400 shrink-0 shadow-inner">
                🍽️
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-white font-black text-base sm:text-lg uppercase tracking-tight">
                    Atendimento na {tableOrigin}
                  </h3>
                  <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-[10px] font-black uppercase px-2 py-0.5 rounded-full">
                    QR Code Ativo
                  </span>
                </div>
                <p className="text-neutral-300 text-xs mt-0.5">
                  Faça seus pedidos pelo cardápio. Para encerrar o atendimento, utilize o botão <strong className="text-amber-400">Pedir a Conta</strong>.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('menu');
                  const el = document.getElementById('cardapio-itens-anchor');
                  el?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="w-full sm:w-auto bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-black text-xs uppercase px-5 py-3 rounded-2xl shadow-xl shadow-red-950/60 transition flex items-center justify-center gap-2 cursor-pointer border border-red-500/50"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>+ Pedido no Cardápio</span>
              </button>

              <button
                type="button"
                disabled={isRequestingBill}
                onClick={handleRequestBill}
                className={`w-full sm:w-auto font-black text-xs uppercase px-5 py-3 rounded-2xl shadow-xl transition flex items-center justify-center gap-2 cursor-pointer border ${
                  isBillRequested
                    ? 'bg-amber-400 text-black border-yellow-300 ring-2 ring-yellow-300 shadow-yellow-950/50 animate-pulse'
                    : 'bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-black border-amber-300/80 active:scale-95'
                }`}
              >
                <Bell className={`w-4 h-4 ${isBillRequested ? 'animate-bounce stroke-[3]' : 'stroke-[2.5]'}`} />
                <span>
                  {isRequestingBill
                    ? 'Solicitando...'
                    : isBillRequested
                    ? '🚨 Conta Solicitada!'
                    : '🔔 Pedir a Conta'}
                </span>
              </button>
            </div>
          </div>

          {billRequestSuccess && (
            <div className="bg-gradient-to-r from-amber-950/90 to-yellow-950/90 border-2 border-yellow-400/90 text-yellow-200 p-4 rounded-2xl flex items-center gap-3 animate-pulse shadow-xl shadow-yellow-950/50">
              <span className="text-2xl animate-bounce">🚨</span>
              <div className="flex-1">
                <p className="font-black text-xs sm:text-sm uppercase tracking-wider text-yellow-300">
                  {billRequestSuccess}
                </p>
                <p className="text-[11px] text-neutral-300 mt-0.5">
                  O alarme sonoro e luminoso foi ativado no balcão de atendimento.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      <div hidden={activeTab !== 'orders'}>
        <ClientOrders
          myOrderIds={myOrderIds}
          onGoToMenu={() => setActiveTab('menu')}
          onAddTrackedOrderId={(newId) => {
            setMyOrderIds((prev) => (prev.includes(newId) ? prev : [newId, ...prev]));
          }}
          onRemoveTrackedOrderId={(deliveredId) => {
            setLastSubmittedOrder(prev=>prev?.id===deliveredId ? null : prev);
            setMyOrderIds((prev) => prev.filter((id) => id !== deliveredId));
          }}
        />
      </div>
      {activeTab === 'menu' && (
        <>
        <div id="cardapio-itens-anchor" className="w-full max-w-5xl mx-auto space-y-6">

        {/* Left Column: Menu Products & Category Filters */}
        <div className="space-y-6">
          {/* Search bar & Category Scroll Bar */}
          <div className="space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-500 absolute left-4 top-3.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por hambúrguer, artesanal, suco ou acompanhamento..."
                className="w-full bg-[#121212] border border-[#222] rounded-xl pl-11 pr-4 py-3 text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#dc2626] font-bold transition shadow-inner"
              />
            </div>

            {/* Categorias em Grande Destaque e Visual Aumentado */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-neutral-200 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#fbbf24]" /> Categorias do Cardápio
                  </span>
                  <span className="text-[10px] font-bold text-neutral-400 bg-neutral-900 border border-neutral-800 px-2 py-0.5 rounded-full">
                    {categories.length + 1} seções
                  </span>
                </div>
                <span className="text-[10px] sm:text-[11px] text-neutral-500 font-medium">
                  Deslize para ver todas ➔
                </span>
              </div>

              {/* Large, Prominent Category Buttons with Horizontal Scroll */}
              <div className="flex gap-2.5 overflow-x-auto pb-3 pt-1 scrollbar-none snap-x snap-mandatory -mx-1 px-1">
                {/* Todas as Opções */}
                <button
                  type="button"
                  onClick={() => setSelectedCategory('todas')}
                  className={`group relative flex-shrink-0 snap-start flex items-center gap-3 px-5 py-3.5 sm:px-6 sm:py-4 rounded-2xl border text-left transition-all duration-200 cursor-pointer ${
                    selectedCategory === 'todas'
                      ? 'bg-gradient-to-r from-red-600 via-red-500 to-amber-500 text-white border-amber-400 shadow-xl shadow-red-950/60 ring-2 ring-amber-400/50 scale-[1.02]'
                      : 'bg-[#141414] border-[#282828] text-neutral-300 hover:text-white hover:border-[#383838] hover:bg-[#1a1a1a]'
                  }`}
                >
                  <span className="text-2xl sm:text-3xl filter drop-shadow">⚡</span>
                  <div className="flex flex-col">
                    <span className={`text-xs sm:text-sm font-black uppercase tracking-wider ${
                      selectedCategory === 'todas' ? 'text-white' : 'text-neutral-200'
                    }`}>
                      Todos os Itens
                    </span>
                    <span className={`text-[10px] font-bold ${
                      selectedCategory === 'todas' ? 'text-amber-200' : 'text-neutral-500'
                    }`}>
                      {products.length} itens disponíveis
                    </span>
                  </div>
                  {selectedCategory === 'todas' && (
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-300 animate-pulse ml-1" />
                  )}
                </button>

                {/* Categorias Específicas */}
                {categories.map((cat) => {
                  const isSelected = selectedCategory === cat.name;
                  const count = getCategoryCount(cat.name);
                  const icon = getCategoryIcon(cat.name);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.name)}
                      className={`group relative flex-shrink-0 snap-start flex items-center gap-3 px-5 py-3.5 sm:px-6 sm:py-4 rounded-2xl border text-left transition-all duration-200 cursor-pointer ${
                        isSelected
                          ? 'bg-gradient-to-r from-red-600 via-red-500 to-amber-500 text-white border-amber-400 shadow-xl shadow-red-950/60 ring-2 ring-amber-400/50 scale-[1.02]'
                          : 'bg-[#141414] border-[#282828] text-neutral-300 hover:text-white hover:border-[#383838] hover:bg-[#1a1a1a]'
                      }`}
                    >
                      <span className="text-2xl sm:text-3xl filter drop-shadow">{icon}</span>
                      <div className="flex flex-col">
                        <span className={`text-xs sm:text-sm font-black uppercase tracking-wider ${
                          isSelected ? 'text-white' : 'text-neutral-200'
                        }`}>
                          {cat.name}
                        </span>
                        <span className={`text-[10px] font-bold ${
                          isSelected ? 'text-amber-200' : 'text-neutral-500'
                        }`}>
                          {count} {count === 1 ? 'item' : 'itens'}
                        </span>
                      </div>
                      {isSelected && (
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-300 animate-pulse ml-1" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Products Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredProducts.map((product) => (
              <div
                key={product.id}
                onClick={() => {
                  if (isClosed) {
                    setIsClosedModalOpen(true);
                  } else if (product.addons && product.addons.length > 0) {
                    setSelectedProductForAddon(product);
                    setSelectedAddons({});
                    setAddonModalQty(1);
                  }
                }}
                className={`bg-[#121212] border border-[#222] rounded-3xl overflow-hidden flex flex-col justify-between hover:border-[#333] transition-all shadow-xl group cursor-pointer ${
                  isClosed ? 'hover:border-red-600/50' : 'hover:border-white/20'
                }`}
              >
                <div className="p-5 flex gap-4">
                  {/* Product Image */}
                  <div className="w-24 h-24 sm:w-28 sm:h-28 bg-[#1a1a1a] rounded-2xl overflow-hidden flex-shrink-0 relative border border-[#222]">
                    <img
                      src={product.image || 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop&q=80'}
                      alt={product.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      referrerPolicy="no-referrer"
                    />
                    {product.highlight === 'Sim' && (
                      <span className="absolute top-1 left-1 bg-[#fbbf24] text-black font-black text-[9px] px-2 py-0.5 rounded-md uppercase tracking-wider shadow">
                        Destaque
                      </span>
                    )}
                  </div>

                  {/* Product Info */}
                  <div className="flex-grow space-y-1">
                    <div className="flex justify-between items-start gap-1">
                      <h3 className="font-black text-base text-white uppercase italic tracking-tight line-clamp-1">
                        {product.name}
                      </h3>
                    </div>
                    <p className="text-xs text-neutral-400 line-clamp-2 leading-relaxed">
                      {product.description}
                    </p>
                    <div className="pt-2 flex items-center justify-between">
                      <span className="text-lg font-black text-[#fbbf24] tracking-tighter italic">
                        {formatCurrency(product.price)}
                      </span>
                      {product.status === 'Indisponível' && (
                        <span className="text-[10px] text-red-400 font-black bg-red-950/80 px-2 py-0.5 rounded-lg border border-red-800 uppercase tracking-widest">
                          Esgotado
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Add to Cart Button */}
                <div className="p-3 bg-[#1a1a1a] border-t border-[#222]">
                  {product.status === 'Disponível' ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAddToCart(product);
                      }}
                      className="w-full bg-white hover:bg-neutral-200 text-black text-xs py-2.5 rounded-xl font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg active:scale-95"
                    >
                      <Plus className="w-4 h-4 stroke-[3]" /> Adicionar ao Pedido
                    </button>
                  ) : (
                    <button
                      disabled
                      className="w-full bg-[#121212] text-neutral-600 text-xs py-2.5 rounded-xl font-bold uppercase tracking-wider cursor-not-allowed text-center border border-[#222]"
                    >
                      Indisponível no Momento
                    </button>
                  )}
                </div>
              </div>
            ))}

            {filteredProducts.length === 0 && (
              <div className="col-span-2 bg-neutral-900 border border-neutral-800 rounded-2xl p-12 text-center text-neutral-400 space-y-2">
                <p className="text-2xl">🍔</p>
                <p className="text-sm font-bold">Nenhum produto encontrado nesta categoria.</p>
                <p className="text-xs text-neutral-500">Tente buscar por outro nome de produto.</p>
              </div>
            )}
          </div>
        </div>
        </div>
        </>
      )}

        
      {/* Cart Modal Overlay */}
      {isCartModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-hidden">
          <div className="bg-[#121212] border border-[#222] w-full max-w-lg rounded-3xl p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto flex flex-col">
            <div className="flex justify-between items-center border-b border-[#222] pb-3 shrink-0">
              <h3 className="text-base font-black uppercase tracking-wider text-white flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-[#dc2626]" /> Seu Pedido
              </h3>
              <div className="flex items-center gap-3">
                {cart.length > 0 && (
                  <span className="bg-[#dc2626] text-white text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                    {cart.reduce((a, c) => a + c.quantity, 0)} itens
                  </span>
                )}
                <button onClick={() => setIsCartModalOpen(false)} className="text-neutral-500 hover:text-white transition">
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>
            <div className="pt-4 overflow-y-auto">
{cart.length === 0 ? (
              <div className="py-12 text-center text-neutral-500 space-y-2">
                <span className="text-4xl block">🛒</span>
                <p className="text-xs font-black uppercase tracking-wider text-neutral-400">Seu carrinho está vazio</p>
                <p className="text-[11px] text-neutral-500">
                  Selecione os hambúrgueres e bebidas ao lado para montar seu pedido.
                </p>
              </div>
            ) : (
              <div id="cart-section" className="space-y-4">
                {/* Cart Items List */}
                <div className="max-h-60 overflow-y-auto space-y-2.5 pr-1">
                  {cart.map((item, index) => (
                    <div
                      key={index}
                      className="flex justify-between items-center bg-[#1a1a1a] p-3 rounded-xl border border-[#262626]"
                    >
                      <div className="space-y-1 flex-1 min-w-0 pr-2">
                        <h4 className="text-xs font-bold text-white truncate">
                          {item.name}
                        </h4>
                        {item.comboDetails && (
                          <div className="flex flex-col gap-1 pt-0.5">
                            {item.comboDetails.fries && (
                              <span className="text-[9px] font-bold text-amber-300 bg-amber-950/70 border border-amber-800/80 px-1.5 py-0.5 rounded-md inline-flex items-center gap-1 w-fit">
                                🍟 Batata Frita Inclusa
                              </span>
                            )}
                            {item.comboDetails.drinkName && (
                              <span className="text-[9px] font-bold text-cyan-300 bg-cyan-950/70 border border-cyan-800/80 px-1.5 py-0.5 rounded-md inline-flex items-center gap-1 w-fit">
                                {item.comboDetails.drinkType === 'suco' ? '🧃' : '🥤'} {item.comboDetails.drinkName}
                              </span>
                            )}
                          </div>
                        )}
                        {item.addons && item.addons.length > 0 ? (
                          <div className="text-[9px] text-neutral-400 leading-tight">
                            {item.addons.map((addon, idx) => (
                              <div key={idx}>+ {addon.quantity}x {addon.name} ({formatCurrency(addon.price)})</div>
                            ))}
                          </div>
                        ) : null}
                        <p className="text-[11px] font-black text-[#fbbf24]">
                          {formatCurrency((item.price + (item.addons || []).reduce((sum, a) => sum + (a.price * a.quantity), 0)) * item.quantity)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex items-center bg-[#121212] rounded-lg border border-[#333] px-1 py-0.5">
                          <button
                            onClick={() => handleUpdateQty(index, -1)}
                            className="text-neutral-400 hover:text-white px-1.5 py-0.5 text-xs font-bold"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-extrabold px-1.5 text-white">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => handleUpdateQty(index, 1)}
                            className="text-neutral-400 hover:text-white px-1.5 py-0.5 text-xs font-bold"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <button
                          onClick={() => handleRemoveFromCart(index)}
                          className="text-[#dc2626] hover:text-red-400 p-1"
                          title="Remover produto"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Subtotal / Total Summary */}
                <div className="border-t border-[#222] pt-3 space-y-1.5 text-xs">
                  <div className="flex justify-between text-neutral-400 font-bold">
                    <span>Subtotal</span>
                    <span>{formatCurrency(cartSubtotal)}</span>
                  </div>
                  {checkoutType === 'delivery' && (
                    <div className="flex justify-between text-neutral-400 font-bold">
                      <span>Taxa de Entrega</span>
                      <span>{deliveryFee > 0 ? formatCurrency(deliveryFee) : '---'}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-black text-white border-t border-[#222] pt-2">
                    <span>Total a Pagar</span>
                    <span className="text-[#fbbf24] italic">{formatCurrency(cartTotal)}</span>
                  </div>
                </div>

                {/* Delivery Type Switch */}
                {!tableOrigin && (
                  <div className="bg-[#1a1a1a] p-1 rounded-xl border border-[#333] grid grid-cols-2 gap-1 text-center">
                    <button
                      type="button"
                      onClick={() => setCheckoutType('delivery')}
                      className={`py-2 rounded-lg text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-1.5 ${
                        checkoutType === 'delivery'
                          ? 'bg-[#dc2626] text-white shadow-md'
                          : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      <Truck className="w-3.5 h-3.5" /> 🚚 Delivery
                    </button>
                    <button
                      type="button"
                      onClick={() => setCheckoutType('pickup')}
                      className={`py-2 rounded-lg text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-1.5 ${
                        checkoutType === 'pickup'
                          ? 'bg-[#dc2626] text-white shadow-md'
                          : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      <Store className="w-3.5 h-3.5" /> 🏪 Retirada
                    </button>
                  </div>
                )}
                {tableOrigin && (
                  <div className="bg-amber-900/40 border border-amber-700/50 p-3 rounded-xl flex items-center gap-2">
                    <Store className="w-5 h-5 text-amber-500 shrink-0" />
                    <div>
                      <p className="text-amber-400 text-xs font-bold uppercase tracking-wider">
                        Atendimento na {tableOrigin}
                      </p>
                      <p className="text-amber-200/60 text-[10px]">
                        O pedido será enviado diretamente ao balcão.
                      </p>
                    </div>
                  </div>
                )}

                {/* Checkout Form */}
                <form onSubmit={handleSubmitOrder} className="space-y-3 pt-1">
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                      Seu Nome Completo *
                    </label>
                    <input
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Ex: João da Silva"
                      required
                      className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                    />
                  </div>

                  {checkoutType === 'delivery' && (
                    <div className="space-y-2.5 bg-neutral-950 p-3 rounded-xl border border-neutral-800">
                      {!isEditingAddress ? (
                        <div className="space-y-2">
                          <div className="flex justify-between items-start">
                            <div>
                              <h4 className="text-[10px] uppercase font-bold text-neutral-400">Entregar em:</h4>
                              <p className="text-white text-xs font-bold mt-1">{address}, {houseNumber}</p>
                              <p className="text-neutral-400 text-xs">{neighborhood}</p>
                              {reference && <p className="text-neutral-500 text-[10px] mt-0.5">Ref: {reference}</p>}
                            </div>
                            <button 
                              type="button" 
                              onClick={() => setIsEditingAddress(true)}
                              className="text-[#fbbf24] text-[10px] font-bold uppercase hover:underline"
                            >
                              Editar
                            </button>
                          </div>
                        </div>
                      ) : (
                      <>
                      <div>
                        <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                          Endereço Completo *
                        </label>
                        <input
                          type="text"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="Rua, Avenida, Travessa..."
                          required
                          className="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                            Nº (Apenas Números) *
                          </label>
                          <input
                            type="text"
                            value={houseNumber}
                            onChange={(e) =>
                              setHouseNumber(e.target.value.replace(/\D/g, ''))
                            }
                            placeholder="123"
                            required
                            className="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                            Bairro *
                          </label>
                          <select
                            value={neighborhood}
                            onChange={(e) => setNeighborhood(e.target.value)}
                            required
                            className="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                          >
                            <option value="" disabled>Selecione seu bairro...</option>
                            {DELIVERY_ZONES.map((zone) => (
                              <option key={zone.name} value={zone.name}>
                                {zone.name} (+ {formatCurrency(zone.fee)})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                          Complemento / Ponto de Referência
                        </label>
                        <input
                          type="text"
                          value={reference}
                          onChange={(e) => setReference(e.target.value)}
                          placeholder="Próximo ao colégio, mercadinho..."
                          className="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                        />
                      </div>

                      </>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-1">
                      WhatsApp (Apenas Números) *
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) =>
                        setPhone(e.target.value.replace(/\D/g, ''))
                      }
                      placeholder="Ex: 91985868932"
                      required
                      className="w-full bg-[#121212] border border-[#222] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#dc2626]"
                    />
                  </div>

                  <label className="flex gap-2 text-xs items-center text-neutral-200">
                    <input type="checkbox" checked={whatsappConsent} onChange={e=>setWhatsappConsent(e.target.checked)}/>
                    Quero receber a via deste pedido pelo WhatsApp
                  </label>
                  {!tableOrigin && (
                    <>
                      <div>
                        <label className="block text-[10px] uppercase font-black text-neutral-400 mb-1 tracking-wider">
                          Forma de Pagamento *
                        </label>
                        <select
                          value={paymentMethod}
                          onChange={(e) =>
                            setPaymentMethod(e.target.value as PaymentMethod)
                          }
                          className="w-full bg-[#121212] border border-[#222] rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#dc2626] font-bold"
                        >
                          <option value="PIX">⚡ PIX</option>
                          <option value="Cartão de Crédito">💳 Cartão de Crédito</option>
                          <option value="Cartão de Débito">💳 Cartão de Débito</option>
                          <option value="Dinheiro">💵 Dinheiro (Espécie)</option>
                        </select>
                      </div>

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
                        <div>
                          <label className="block text-[10px] uppercase font-black text-neutral-400 mb-1 tracking-wider">
                            Troco para quanto? (Deixe em branco se não precisar)
                          </label>
                          <div className="relative flex items-center">
                            <span className="absolute left-3 text-neutral-500 font-bold text-xs">R$</span>
                            <input
                              type="number"
                              step="0.01"
                              value={changeFor}
                              onChange={(e) => setChangeFor(e.target.value)}
                              placeholder="Ex: 50.00"
                              className="w-full bg-[#121212] border border-[#222] rounded-xl pl-8 pr-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#dc2626]"
                            />
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  <button
                    type="submit" disabled={sending}
                    className="w-full bg-white hover:bg-neutral-200 text-black py-3.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-xl mt-3 active:scale-95"
                  >
                    <CheckCircle2 className="w-4 h-4 stroke-[3]" /> {sending ? 'Enviando…' : tableOrigin ? 'Enviar Pedido' : 'Concluir e Enviar Pedido'}
                  </button>

                  {tableOrigin && (
                    <div className="pt-2 border-t border-neutral-800">
                      <button
                        type="button"
                        onClick={handleRequestBill}
                        disabled={isRequestingBill}
                        className={`w-full py-3 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-2 cursor-pointer border ${
                          isBillRequested
                            ? 'bg-amber-400 text-black border-yellow-300 ring-2 ring-yellow-300 animate-pulse'
                            : 'bg-gradient-to-r from-amber-600 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 text-black border-amber-400/80 active:scale-95'
                        }`}
                      >
                        <Bell className={`w-4 h-4 ${isBillRequested ? 'animate-bounce stroke-[3]' : 'stroke-[2.5]'}`} />
                        <span>{isBillRequested ? '🚨 Conta Já Solicitada!' : '🔔 Encerrar e Pedir a Conta'}</span>
                      </button>
                    </div>
                  )}
                </form>
              </div>
            )}
          
            </div>
          </div>


        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <div className="fixed bottom-0 left-0 right-0 bg-[#121212] border-t border-[#222] z-40 lg:hidden flex justify-around items-center p-3 pb-safe">
        <button 
          onClick={() => setActiveTab('menu')}
          className={`flex flex-col items-center gap-1 flex-1 ${activeTab === 'menu' ? 'text-[#fbbf24]' : 'text-neutral-500'}`}
        >
          <Home className="w-5 h-5" />
          <span className="text-[10px] font-bold uppercase tracking-wider">Início</span>
        </button>
        {tableOrigin ? (
          <button
            type="button"
            onClick={handleRequestBill}
            disabled={isRequestingBill}
            className={`flex flex-col items-center gap-1 flex-1 ${
              isBillRequested ? 'text-yellow-300 animate-pulse font-black' : 'text-amber-400'
            }`}
          >
            <Bell className={`w-5 h-5 ${isBillRequested ? 'animate-bounce stroke-[2.5]' : ''}`} />
            <span className="text-[10px] font-bold uppercase tracking-wider">
              {isBillRequested ? 'Conta Pedida' : 'Pedir Conta'}
            </span>
          </button>
        ) : (
          <button 
            onClick={() => setActiveTab('orders')}
            className={`flex flex-col items-center gap-1 flex-1 ${activeTab === 'orders' ? 'text-[#fbbf24]' : 'text-neutral-500'} relative`}
          >
            <FileText className="w-5 h-5" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Pedidos</span>
            {myOrderIds.length > 0 && (
              <span className="absolute top-0 right-[25%] bg-[#dc2626] text-white text-[8px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                {myOrderIds.length}
              </span>
            )}
          </button>
        )}
        <button 
          onClick={() => {
            setActiveTab('menu');
            setIsCartModalOpen(true);
          }}
          className={`flex flex-col items-center gap-1 flex-1 text-neutral-500 relative`}
        >
          <ShoppingBag className="w-5 h-5" />
          <span className="text-[10px] font-bold uppercase tracking-wider">Carrinho</span>
          {cart.length > 0 && (
            <span className="absolute top-0 right-[25%] bg-[#dc2626] text-white text-[8px] font-black w-4 h-4 rounded-full flex items-center justify-center">
              {cart.reduce((a, c) => a + c.quantity, 0)}
            </span>
          )}
        </button>
      </div>

      {/* Add padding to body to account for bottom nav */}
      <div className="mobile-nav-space lg:hidden"></div>

      
      {/* Desktop Floating Cart Button */}
      <div className="fixed bottom-8 right-8 z-40 hidden lg:flex">
        <button 
          onClick={() => setIsCartModalOpen(true)}
          className="bg-[#dc2626] hover:bg-red-500 text-white p-4 rounded-full shadow-[0_0_30px_rgba(220,38,38,0.3)] transition-all relative"
        >
          <ShoppingBag className="w-7 h-7" />
          {cart.length > 0 && (
            <span className="absolute -top-2 -right-2 bg-white text-[#dc2626] text-[10px] font-black w-6 h-6 rounded-full flex items-center justify-center shadow-lg border-2 border-[#121212]">
              {cart.reduce((a, c) => a + c.quantity, 0)}
            </span>
          )}
        </button>
      </div>

      {/* Confirmation Modal */}
      {lastSubmittedOrder && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 z-50 no-print">
          <div className="bg-[#121212] border border-[#333] w-full max-w-md rounded-3xl p-8 shadow-2xl space-y-5 text-center">
            <div className="inline-flex p-4 bg-[#fbbf24]/10 text-[#fbbf24] rounded-2xl border border-[#fbbf24]/20">
              <CheckCircle2 className="w-12 h-12" />
            </div>

            {tableOrigin ? (
              <>
                <div className="space-y-1.5">
                  <h3 className="text-2xl font-black text-white uppercase italic tracking-tight">
                    Pedido Enviado ao Balcão!
                  </h3>
                  <p className="text-lg sm:text-xl font-black text-[#fbbf24] tracking-tight uppercase italic">
                    {lastSubmittedOrder.clientName ? `${lastSubmittedOrder.clientName}, seu pedido foi enviado!` : 'Seu pedido foi enviado!'}
                  </p>
                  <p className="text-xs text-neutral-300 font-medium pt-1">
                    Os itens foram encaminhados diretamente ao balcão para a {tableOrigin}.
                  </p>
                </div>

                <div className="bg-[#1a1a1a] p-4 rounded-2xl border border-amber-500/30 text-left text-xs space-y-2 text-neutral-300">
                  <p className="flex items-center gap-2">
                    <span className="text-amber-400 font-bold">🍽️ Atendimento:</span> {lastSubmittedOrder.origin}
                  </p>
                  <p className="flex items-center gap-2">
                    <span className="text-amber-400 font-bold">👤 Cliente:</span> {lastSubmittedOrder.clientName}
                  </p>
                  <p className="text-[11px] text-neutral-400 pt-1 border-t border-neutral-800">
                    A comanda e o fechamento da conta são gerenciados no balcão. Você pode continuar pedindo normalmente e pedir a conta quando desejar!
                  </p>
                </div>

                <div className="space-y-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setLastSubmittedOrder(null)}
                    className="w-full bg-[#dc2626] hover:bg-red-700 text-white py-3.5 rounded-xl text-xs sm:text-sm font-black uppercase tracking-widest transition-all active:scale-95 shadow-xl flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4 stroke-[3]" /> Continuar no Cardápio / Mais Itens
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLastSubmittedOrder(null);
                      handleRequestBill();
                    }}
                    className="w-full bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 text-black py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all border border-amber-400 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Bell className="w-4 h-4 stroke-[2.5]" /> Encerrar e Pedir a Conta
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <h3 className="text-2xl font-black text-white uppercase italic tracking-tight">
                    Pedido Recebido com Sucesso!
                  </h3>
                  <p className="text-lg sm:text-xl font-black text-[#fbbf24] tracking-tight uppercase italic">
                    {lastSubmittedOrder.clientName ? `${lastSubmittedOrder.clientName}, recebemos seu pedido!` : 'Recebemos seu pedido!'}
                  </p>
                  {lastSubmittedOrder.protocol && (
                    <div className="pt-0.5">
                      <span className="text-[11px] font-mono text-neutral-300 bg-neutral-900 border border-neutral-800 px-3 py-1 rounded-full inline-block">
                        Código de Acompanhamento: <strong className="text-amber-400">{lastSubmittedOrder.protocol}</strong>
                      </span>
                    </div>
                  )}
                  <p className="text-xs text-neutral-400 font-medium pt-1">
                    Após o aceite, confira sua via e o Pix em Meus Pedidos.
                  </p>
                </div>

                <div className="bg-[#1a1a1a] p-4 rounded-2xl border border-[#262626] text-left text-xs space-y-1.5 text-neutral-300">
                  <p>
                    <strong>Cliente:</strong> {lastSubmittedOrder.clientName}
                  </p>
                  <p>
                    <strong>Origem:</strong> {lastSubmittedOrder.origin}
                  </p>
                  <p>
                    <strong>Forma de Pagamento:</strong> {lastSubmittedOrder.paymentMethod}
                  </p>
                  <p>
                    <strong>Total:</strong>{' '}
                    <span className="text-[#fbbf24] font-black text-sm">
                      {formatCurrency(lastSubmittedOrder.total)}
                    </span>
                  </p>
                </div>
                
                <div className="space-y-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLastSubmittedOrder(null);
                      setActiveTab('orders');
                    }}
                    className="w-full bg-[#dc2626] hover:bg-red-700 text-white py-3.5 rounded-xl text-xs sm:text-sm font-black uppercase tracking-widest transition-all active:scale-95 shadow-xl flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Package className="w-4 h-4" /> Acompanhar Meu Pedido em Tempo Real
                  </button>

                  <button
                    type="button"
                    onClick={() => setLastSubmittedOrder(null)}
                    className="w-full bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white py-3 rounded-xl text-xs font-bold uppercase tracking-widest transition-all border border-neutral-800 cursor-pointer"
                  >
                    Fazer Outro Pedido
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
            {/* Addon Modal */}
      {/* Addon / Combo Customization Modal */}
      {selectedProductForAddon && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 z-50 no-print animate-in fade-in duration-200">
          <div className="bg-[#121212] border border-[#333] w-full max-w-lg rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] flex flex-col animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex justify-between items-start border-b border-[#222] pb-3 shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  {isComboProduct(selectedProductForAddon) ? (
                    <span className="bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] font-black uppercase px-2 py-0.5 rounded-full flex items-center gap-1">
                      🍟 Combo Completo
                    </span>
                  ) : (
                    <span className="bg-red-500/20 text-red-400 border border-red-500/30 text-[10px] font-black uppercase px-2 py-0.5 rounded-full">
                      Personalizar Produto
                    </span>
                  )}
                  <span className="text-xs font-black text-[#fbbf24]">
                    {formatCurrency(selectedProductForAddon.price)}
                  </span>
                </div>
                <h3 className="text-base font-black uppercase text-white tracking-tight mt-1">
                  {selectedProductForAddon.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProductForAddon(null)}
                className="text-neutral-500 hover:text-white p-1 rounded-lg transition"
              >
                <XCircle className="w-6 h-6" />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="space-y-4 overflow-y-auto pr-1 flex-1">
              {/* Se for Combo: Seção de Batata Frita Automática + Escolha da Bebida */}
              {isComboProduct(selectedProductForAddon) && (
                <div className="space-y-3.5">
                  {/* 1. Batata Frita (Inclusa automaticamente) */}
                  <div className="bg-neutral-900/90 border border-amber-500/30 rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-sm">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-xl shrink-0">
                        🍟
                      </div>
                      <div>
                        <h4 className="text-xs font-black uppercase text-white tracking-tight flex items-center gap-1.5">
                          Batata Frita Crocante
                        </h4>
                        <p className="text-[11px] text-amber-400 font-bold">
                          ✓ Inclusa automaticamente no Combo
                        </p>
                      </div>
                    </div>
                    <span className="bg-emerald-950/80 border border-emerald-800/80 text-emerald-400 text-[10px] font-black uppercase px-2.5 py-1 rounded-full shrink-0">
                      Grátis
                    </span>
                  </div>

                  {/* 2. Escolha da Bebida Inclusa */}
                  <div className="bg-neutral-900/80 border border-neutral-800 rounded-2xl p-3.5 space-y-3">
                    <div className="flex justify-between items-center">
                      <h4 className="text-xs font-black uppercase text-white tracking-wider flex items-center gap-1.5">
                        <span>🥤</span> Bebida Inclusa no Combo
                      </h4>
                      <span className="text-[10px] font-bold text-neutral-400 uppercase">
                        Escolha 1 opção
                      </span>
                    </div>

                    {/* Switch: Refrigerante 100ml vs Suco do Cardápio */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setComboDrinkType('refrigerante');
                          if (!comboSelectedDrink.toLowerCase().includes('refrigerante') && !comboSelectedDrink.toLowerCase().includes('coca') && !comboSelectedDrink.toLowerCase().includes('guaraná')) {
                            setComboSelectedDrink(availableRefrigerantes[0] || 'Refrigerante Coca-Cola 100ml');
                          }
                        }}
                        className={`p-2.5 rounded-xl border text-left transition flex items-center gap-2 cursor-pointer ${
                          comboDrinkType === 'refrigerante'
                            ? 'bg-red-950/60 border-red-500 text-white shadow-md'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                        }`}
                      >
                        <span className="text-lg">🥤</span>
                        <div className="min-w-0">
                          <p className="text-xs font-black uppercase leading-tight">Refrigerante</p>
                          <p className="text-[10px] font-bold text-amber-400">100ml Incluso</p>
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
                        className={`p-2.5 rounded-xl border text-left transition flex items-center gap-2 cursor-pointer ${
                          comboDrinkType === 'suco'
                            ? 'bg-amber-950/60 border-amber-500 text-white shadow-md'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                        }`}
                      >
                        <span className="text-lg">🧃</span>
                        <div className="min-w-0">
                          <p className="text-xs font-black uppercase leading-tight">Suco Natural</p>
                          <p className="text-[10px] font-bold text-emerald-400">Do Cardápio</p>
                        </div>
                      </button>
                    </div>

                    {/* Lista de Sabores conforme a escolha */}
                    {comboDrinkType === 'refrigerante' ? (
                      <div className="space-y-1.5 pt-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                          Selecione o Refrigerante 100ml:
                        </p>
                        <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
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
                                <span className="flex items-center gap-2 truncate">
                                  <span>🥤</span> {soda}
                                </span>
                                <span className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                  isSelected ? 'border-red-500 bg-red-600 text-white text-[9px]' : 'border-neutral-700'
                                }`}>
                                  {isSelected && '✓'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5 pt-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                          Selecione o Suco disponível no cardápio:
                        </p>
                        <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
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
                                <span className="flex items-center gap-2 truncate">
                                  <span>🧃</span> {suco}
                                </span>
                                <span className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                  isSelected ? 'border-amber-500 bg-amber-600 text-white text-[9px]' : 'border-neutral-700'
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
              )}

              {/* 3. Adicionais Opcionais (se houver) */}
              {selectedProductForAddon.addons && selectedProductForAddon.addons.length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-xs text-neutral-400 font-bold uppercase tracking-wider">
                    Adicionais Opcionais do Hambúrguer:
                  </p>
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {selectedProductForAddon.addons.map((addon) => {
                      const qty = selectedAddons[addon.name] || 0;
                      return (
                        <div key={addon.id} className="flex justify-between items-center bg-[#1a1a1a] p-3 rounded-xl border border-[#262626]">
                          <div className="space-y-0.5">
                            <h4 className="text-xs font-bold text-white">{addon.name}</h4>
                            <p className="text-[11px] font-black text-[#fbbf24]">+{formatCurrency(addon.price)}</p>
                          </div>
                          <div className="flex items-center bg-[#121212] rounded-lg border border-[#333] px-1 py-0.5">
                            <button
                              type="button"
                              onClick={() => setSelectedAddons(prev => ({ ...prev, [addon.name]: Math.max(0, qty - 1) }))}
                              className="text-neutral-400 hover:text-white px-1.5 py-0.5 text-xs font-bold"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="text-xs font-extrabold px-1.5 text-white w-4 text-center">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => setSelectedAddons(prev => ({ ...prev, [addon.name]: qty + 1 }))}
                              className="text-neutral-400 hover:text-white px-1.5 py-0.5 text-xs font-bold"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer com Quantidade e Botão de Confirmação */}
            <div className="border-t border-[#222] pt-3 shrink-0 space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-[11px] font-bold uppercase text-neutral-400">
                  Quantidade
                </span>
                <div className="flex items-center bg-[#1a1a1a] rounded-xl border border-[#333] px-1 py-1">
                  <button
                    type="button"
                    onClick={() => setAddonModalQty(Math.max(1, addonModalQty - 1))}
                    className="text-neutral-400 hover:text-white px-2 py-1"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-extrabold px-3 text-white">
                    {addonModalQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAddonModalQty(addonModalQty + 1)}
                    className="text-neutral-400 hover:text-white px-2 py-1"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleConfirmAddonModal}
                className="w-full bg-[#dc2626] hover:bg-red-500 text-white py-3.5 rounded-xl text-xs sm:text-sm font-black uppercase tracking-widest transition-all shadow-lg shadow-red-900/20 active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
              >
                {isComboProduct(selectedProductForAddon)
                  ? `Adicionar Combo ao Pedido • ${formatCurrency(
                      (selectedProductForAddon.price +
                        Object.entries(selectedAddons).reduce((acc: number, [name, qty]) => {
                          const add = selectedProductForAddon.addons?.find(a => a.name === name);
                          return acc + (add ? add.price * Number(qty) : 0);
                        }, 0)) * addonModalQty
                    )}`
                  : `Confirmar Pedido • ${formatCurrency(
                      (selectedProductForAddon.price +
                        Object.entries(selectedAddons).reduce((acc: number, [name, qty]) => {
                          const add = selectedProductForAddon.addons?.find(a => a.name === name);
                          return acc + (add ? add.price * Number(qty) : 0);
                        }, 0)) * addonModalQty
                    )}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Store Closed Overlay Alert Modal */}
      {isClosedModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 z-50 no-print">
          <div className="bg-[#121212] border-2 border-red-600/80 w-full max-w-md rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5 text-center relative overflow-hidden">
            {/* Top Light Accent Bar */}
            <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-red-600 via-amber-500 to-red-600 animate-pulse" />

            <div className="w-16 h-16 bg-red-950/80 border border-red-800 rounded-2xl flex items-center justify-center mx-auto text-red-500 shadow-inner">
              <Store className="w-8 h-8 animate-bounce" />
            </div>

            <div className="space-y-2">
              <span className="inline-block bg-red-950 border border-red-800 text-red-400 font-black text-[10px] px-3.5 py-1 rounded-full uppercase tracking-widest">
                🔴 PEDIDOS ONLINE INDISPONÍVEIS NO MOMENTO
              </span>
              <h3 className="text-2xl font-black text-white italic uppercase tracking-tight">
                PEDIDOS ONLINE PAUSADOS
              </h3>
            </div>

            <div className="bg-neutral-950 p-4 rounded-2xl border border-neutral-800 text-xs text-neutral-300 leading-relaxed space-y-3 text-left">
              <p className="font-semibold text-neutral-200">
                No momento, a loja não está recebendo novos pedidos pelo cardápio.
              </p>
              <p className="text-neutral-300">
                🛵 Se você precisa fazer um pedido agora ou diretamente no local, entre em contato com nossa equipe pelo <strong className="text-emerald-400">WhatsApp oficial</strong> ou visite o balcão!
              </p>
              <p className="text-amber-400 font-bold text-[11px] pt-1">
                ✨ Você pode continuar navegando e conhecendo nosso cardápio de hambúrgueres e acompanhamentos artesanais!
              </p>
            </div>

            <div className="space-y-2.5 pt-2">
              <a
                href="https://wa.me/5591985868931?text=Ol%C3%A1,%20gostaria%20de%20fazer%20um%20pedido"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase py-3.5 rounded-xl transition-all shadow-lg shadow-emerald-900/40 flex items-center justify-center gap-2 active:scale-95"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
                </svg>
                Fazer Pedido pelo WhatsApp
              </a>
              <button
                type="button"
                onClick={() => setIsClosedModalOpen(false)}
                className="w-full bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold text-xs uppercase py-3 rounded-xl transition-all"
              >
                Entendido / Voltar ao Cardápio
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
