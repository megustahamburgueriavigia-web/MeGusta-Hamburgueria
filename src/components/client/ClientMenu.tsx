import {addCartItem,customerNote,noteLimit,cleanNote} from '../../lib/itemNotes'
import {DrinkPicker} from '../ComboDrinks'
import {isDrink,drinksFor,isComboProduct,outdatedCombo} from '../../lib/comboDrinks'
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
import {TableService} from './TableService'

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
  const qr = new URLSearchParams(location.search).get('table')
  const tableOrigin = qr && /^[0-9]{1,4}$/.test(qr) ? 'Mesa '+qr : null
  const cartKey=tableOrigin?'clientCart:'+tableOrigin:'clientCart'
  const requestedOrder = React.useRef<number|null>(null)
  const [activeOrdersCount,setActiveOrdersCount] = useState(0)
  const [trackingRevision,setTrackingRevision] = useState(0)
  function navigate(tab:'menu'|'orders'){
    requestedOrder.current=null
    setLastSubmittedOrder(null)
    setIsCartModalOpen(false)
    setActiveTab(tab)
    if(tab==='menu'){setSearchTerm('');setSelectedCategory('todas')}
    requestAnimationFrame(()=>document.getElementById(tab==='menu'?'cardapio-itens-anchor':'order-tracker')?.scrollIntoView({block:'start'}))
  }
  const [activeTab, setActiveTab] = useState<'menu' | 'orders'>('menu');
  const strip = React.useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({left:false, right:false});
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const update = () => {
      const left = el.scrollLeft > 1;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setEdges(old => old.left === left && old.right === right ? old : {left,right});
    };
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.shiftKey || event.deltaX || !event.deltaY ||
          !window.matchMedia('(pointer: fine)').matches) return;
      const before = el.scrollLeft;
      el.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientWidth : 1);
      if (el.scrollLeft !== before) event.preventDefault();
    };
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener('scroll', update);
    el.addEventListener('wheel', wheel, {passive:false});
    update();
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', update);
      el.removeEventListener('wheel', wheel);
    };
  }, [activeTab, categories, products]);
  const [selectedCategory, setSelectedCategory] = useState<string>('todas');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [myOrderIds, setMyOrderIds] = useState<number[]>(() => loadMyOrderIds());
  
  useEffect(() => {
    localStorage.setItem('myOrderIds', JSON.stringify(myOrderIds));
  }, [myOrderIds]);

  useEffect(() => {
    const handleOpenOrders = () => {if(!tableOrigin) navigate('orders')};
    const handleOpenMenu = () => navigate('menu');
    window.addEventListener('megusta:open-my-orders', handleOpenOrders);
    window.addEventListener('megusta:open-menu', handleOpenMenu);
    return () => {
      window.removeEventListener('megusta:open-my-orders', handleOpenOrders);
      window.removeEventListener('megusta:open-menu', handleOpenMenu);
    };
  }, []);
  
  const [cart, setCart] = useState<OrderItem[]>(() => { try { const saved = localStorage.getItem(cartKey); return saved ? JSON.parse(saved) : []; } catch { return []; } });
  const [checkoutType, setCheckoutType] = useState<'delivery' | 'pickup'>(() => tableOrigin?'pickup':localStorage.getItem('checkoutType')==='pickup'?'pickup':'delivery');
  const [isEditingAddress, setIsEditingAddress] = useState(!localStorage.getItem('clientAddress'));
  const [isClosedModalOpen, setIsClosedModalOpen] = useState(false);
  const [isCartModalOpen, setIsCartModalOpen] = useState(false);


  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    const trackId = params.get('track');
    if (trackId && !tableOrigin) {
      const orderId = Number(trackId)
      if (Number.isSafeInteger(orderId) && orderId>3) {
        const key=new URLSearchParams(location.hash.slice(1)).get('pedido')
        if(key && /^[0-9a-f-]{36}$/i.test(key)) localStorage.setItem('mg:track:'+orderId,key)
        setMyOrderIds(prev=>[orderId,...prev.filter(id=>id!==orderId)].slice(0,30))
        requestedOrder.current=orderId
        setTrackingRevision(v=>v+1)

        // Optional: Clean up URL without reloading
        const url = new URL(window.location.href);
        url.searchParams.delete('track');
        if(key) url.hash=''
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
  const {sending,send}=useOrderSubmission(onAddOrder);
  const [phone, setPhone] = useState(() => localStorage.getItem('clientPhone') || '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(() => (localStorage.getItem('clientPaymentMethod') as PaymentMethod) || 'PIX');
  const [changeFor, setChangeFor] = useState<string>('');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Confirmation state
  const [lastSubmittedOrder, setLastSubmittedOrder] = useState<Order | null>(null);

  const [revision,setRevision]=useState(0)
  const [billPending,setBillPending]=useState(false)
  // Persist cart and form data
  useEffect(() => {
    localStorage.setItem(cartKey, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if(tableOrigin) return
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
  const [comboSelectedDrink, setComboSelectedDrink] = useState('');


  const drinkOptions = drinksFor(products.find(p=>p.id===selectedProductForAddon?.id) ?? null, products)
  const drinkValid = !isComboProduct(selectedProductForAddon) || drinkOptions.includes(comboSelectedDrink)
  const comboDrinkType = /suco/i.test(comboSelectedDrink) ? 'suco' : 'refrigerante'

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

  const acceptsNotes = (id:number) => {
    const product=products.find(p=>p.id===id)
    return product && !isDrink(product)
  }

  const handleAddToCart = (product: Product) => {
    if (isClosed) {
      setIsClosedModalOpen(true);
      return;
    }
    if (product.status === 'Indisponível') return;

    if (isDrink(product) && !product.addons?.length) {
      setCart(prev=>addCartItem(prev,{id:product.id,name:product.name,price:product.price,quantity:1}))
      return
    }
    setSelectedProductForAddon(product)
    setSelectedAddons({})
    setAddonModalQty(1)
    setItemNote('')
    const choices=drinksFor(product,products)
    setComboSelectedDrink(choices.length===1 ? choices[0] : '')
  }

  const [itemNote,setItemNote]=useState('')

  const handleConfirmAddonModal = () => {
    if (!drinkValid) return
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

    setCart(prev=>addCartItem(prev,{
      id:selectedProductForAddon.id,
      name:selectedProductForAddon.name,
      price:selectedProductForAddon.price,
      quantity:addonModalQty,
      addons:addonsToAdd,
      comboDetails,
      notes:acceptsNotes(selectedProductForAddon.id) ? itemNote : undefined
    }))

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

    const stale=outdatedCombo(cart,products)
    if(stale) {
      alert('As opções de '+stale.name+' mudaram. Remova esse item e escolha a bebida novamente.')
      return
    }
    if (cart.length === 0) {
      setCheckoutError('Seu carrinho está vazio. Adicione produtos antes de finalizar.');
      return;
    }

    if (!tableOrigin && !clientName.trim()) {
      setCheckoutError('Por favor, informe seu nome para o pedido.');
      return;
    }

    if (!tableOrigin && !phone.trim()) {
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
      clientName: tableOrigin || clientName.trim(),
      items: cart.map(item=>({...item,notes:acceptsNotes(item.id) ? cleanNote(customerNote(item)) || undefined : undefined})),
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
          phone: cleanClientPhone, whatsappConsent: !tableOrigin && !!cleanClientPhone,
          deliveryFee: checkoutType === 'delivery' ? deliveryFee : 0,
      },
    };

    if (sending) return;
    const finalOrder = await send(newOrder);
    if (finalOrder) {
      if(tableOrigin) setRevision(v=>v+1)
      else {
        setActiveTab('orders')
        setLastSubmittedOrder(finalOrder)
        if(finalOrder.id>3){
          saveMyOrderId(finalOrder.id)
          setMyOrderIds(prev=>prev.includes(finalOrder.id)?prev:[finalOrder.id,...prev])
        }
      }
    } else {
      setCheckoutError(tableOrigin?'Envio sem confirmação. Confira os pedidos da mesa antes de repetir.':'Envio sem confirmação. Confira Meus Pedidos ou consulte o balcão antes de repetir.');
      return;
    }

    // Reset Form & Cart
    setCart([]);
    if (!tableOrigin) {
      setClientName('');
      setAddress('');
      setHouseNumber('');
      setNeighborhood('');
      setReference('');
      setPhone('');
      setChangeFor('');
    }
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



  return (
    <div className="space-y-6 w-full max-w-full overflow-x-hidden">
      {tableOrigin ? <div id="mesa-ativa">
        <TableService number={tableOrigin.slice(5)} revision={revision} hasCart={cart.length>0} onBill={setBillPending}/>
      </div> : <>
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
                onClick={() => navigate('orders')}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 transition cursor-pointer"
              >
                <span>📦 Acompanhar ({activeOrdersCount})</span>
              </button>
            )}
          </div>
          <h2 className="text-3xl sm:text-5xl font-black text-white tracking-tight uppercase italic leading-none">
            SABOR ARTESANAL & <span className="text-[#fbbf24]">SUCULÊNCIA</span>
          </h2>
          <p className="text-xs sm:text-sm text-neutral-400 font-medium">
            Escolha seus hambúrgueres e acompanhamentos artesanais. Entregamos direto na sua casa ou preparamos para rápida retirada no balcão!
          </p>
        </div>
      </div>
      <div id="order-tracker" className="scroll-mt-24" hidden={activeTab !== 'orders'}>
        <ClientOrders
          key={trackingRevision}
          myOrderIds={myOrderIds}
          onOpenOrders={ids=>{
            setActiveOrdersCount(ids.length)
            const target=requestedOrder.current
            if(target && myOrderIds.includes(target)){
              requestedOrder.current=null
              if(ids.includes(target)) navigate('orders')
            }
          }}
          onGoToMenu={() => navigate('menu')}
          onAddTrackedOrderId={(newId) => {
            setMyOrderIds((prev) => (prev.includes(newId) ? prev : [newId, ...prev]));
          }}
          onRemoveTrackedOrderId={(deliveredId) => {
            localStorage.removeItem('mg:track:'+deliveredId)
            setLastSubmittedOrder(prev=>prev?.id===deliveredId ? null : prev);
            setMyOrderIds((prev) => prev.filter((id) => id !== deliveredId));
          }}
        />
      </div></>}
      {activeTab === 'menu' && (
        <>
        <div id="cardapio-itens-anchor" className="scroll-mt-24 w-full max-w-5xl mx-auto space-y-6">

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
                {(edges.left || edges.right) && (
                  <div className="hidden sm:flex gap-2">
                    {([-1,1] as const).map(direction => (
                      <button type="button" key={direction}
                        aria-label={direction < 0 ? 'Categorias anteriores' : 'Próximas categorias'}
                        disabled={direction < 0 ? !edges.left : !edges.right}
                        className="rounded-full w-10 h-10 bg-neutral-900 border border-neutral-700 text-amber-400 hover:bg-neutral-800 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                        onClick={() => {
                          const el = strip.current;
                          if (el) el.scrollBy({left: direction * el.clientWidth * .8, behavior:'instant'});
                        }}>
                        {direction < 0 ? '←' : '→'}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Large, Prominent Category Buttons with Horizontal Scroll */}
              <div ref={strip} role="region" aria-label="Categorias do cardápio" tabIndex={0} className="menu-strip flex gap-2.5 overflow-x-auto pb-3 pt-1 snap-x snap-mandatory sm:snap-none -mx-1 px-1">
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
            {filteredProducts.map((product, index) => (
              <div
                key={product.id}
                onClick={() => {
                  if (isClosed) {
                    setIsClosedModalOpen(true);
                  } else if (product.addons && product.addons.length > 0) {
                    handleAddToCart(product);
                  }
                }}
                className={`bg-[#121212] border border-[#222] rounded-3xl overflow-hidden flex flex-col justify-between hover:border-[#333] transition-all shadow-xl group cursor-pointer ${
                  isClosed ? 'hover:border-red-600/50' : 'hover:border-white/20'
                }`}
              >
                <div className="p-5 flex gap-4">
                  {/* Product Image */}
                  <div className="w-24 h-24 sm:w-28 sm:h-28 bg-[#1a1a1a] rounded-2xl overflow-hidden flex-shrink-0 relative border border-[#222]">
                    <img loading={index < 4 ? "eager" : "lazy"} decoding="async"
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
{!tableOrigin && <button type="button" onClick={()=>navigate('orders')}
              className="mb-4 w-full rounded-xl border border-amber-400/40 p-3 text-sm font-bold text-amber-300">
              Acompanhar meus pedidos{activeOrdersCount ? ' ('+activeOrdersCount+')' : ''}
            </button>}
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
                        {acceptsNotes(item.id) && <details className="text-xs text-amber-300">
                          <summary className="cursor-pointer py-1 break-words">{customerNote(item) ? 'Obs: '+customerNote(item) : 'Adicionar observação'}</summary>
                          <textarea aria-label={'Observações de '+item.name} rows={3} maxLength={noteLimit}
                            className="w-full rounded-lg bg-neutral-950 text-white p-2 text-base border border-neutral-700"
                            value={customerNote(item)} onChange={e=>{
                              const notes=e.target.value
                              setCart(prev=>prev.map((row,i)=>i===index?{...row,notes}:row))
                            }}
                            onBlur={()=>setCart(prev=>prev.map((row,i)=>i===index?{...row,notes:cleanNote(customerNote(row))}:row))}/>
                        </details>}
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
                    <span>{tableOrigin?'Total deste pedido':'Total a pagar'}</span>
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
                        {billPending?'Mesa indisponível para novos pedidos.':'Estes itens serão adicionados à conta da mesa.'}
                      </p>
                      <label className="block mt-2 text-sm">WhatsApp com DDD<input type="tel" autoComplete="tel" pattern="[0-9]{10,13}" maxLength={13} className="block w-full rounded-lg p-2 mt-1 bg-neutral-950" value={phone} onChange={e=>setPhone(e.target.value.replace(/[^0-9]/g,''))}/></label>
                    </div>
                  </div>
                )}

                {/* Checkout Form */}
                <form onSubmit={handleSubmitOrder} className="space-y-3 pt-1">
                  {!tableOrigin && <>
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

                  </>}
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

                  {checkoutError && <p role="alert" className="text-sm text-red-300">{checkoutError}</p>}
                  <button
                    type="submit" disabled={sending || billPending}
                    className="w-full bg-white hover:bg-neutral-200 text-black py-3.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-xl mt-3 active:scale-95"
                  >
                    <CheckCircle2 className="w-4 h-4 stroke-[3]" /> {sending ? 'Enviando…' : tableOrigin ? 'Enviar Pedido' : 'Concluir e Enviar Pedido'}
                  </button>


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
          onClick={() => {setActiveTab('menu');window.scrollTo(0,0)}}
          className={`flex flex-col items-center gap-1 flex-1 ${activeTab === 'menu' ? 'text-[#fbbf24]' : 'text-neutral-500'}`}
        >
          <Home className="w-5 h-5" />
          <span className="text-[10px] font-bold uppercase tracking-wider">Início</span>
        </button>
        {tableOrigin ? (
          <button onClick={()=>document.getElementById('mesa-ativa')?.scrollIntoView({block:'center'})}
            className="flex flex-col items-center gap-1 flex-1 text-amber-400">
            <Bell size={20}/><span className="text-[10px] font-bold uppercase">{tableOrigin}</span>
          </button>
        ) : (
          <button 
            onClick={() => navigate('orders')}
            className={`flex flex-col items-center gap-1 flex-1 ${activeTab === 'orders' ? 'text-[#fbbf24]' : 'text-neutral-500'} relative`}
          >
            <FileText className="w-5 h-5" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Pedidos</span>
            {activeOrdersCount > 0 && (
              <span className="absolute top-0 right-[25%] bg-[#dc2626] text-white text-[8px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                {activeOrdersCount}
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
                      navigate('orders');
                    }}
                    className="w-full bg-[#dc2626] hover:bg-red-700 text-white py-3.5 rounded-xl text-xs sm:text-sm font-black uppercase tracking-widest transition-all active:scale-95 shadow-xl flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Package className="w-4 h-4" /> Acompanhar Meu Pedido em Tempo Real
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate('menu')}
                    className="w-full bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white py-3 rounded-xl text-xs font-bold uppercase tracking-widest transition-all border border-neutral-800 cursor-pointer"
                  >
                    Fazer Outro Pedido
                  </button>
                </div>
              </>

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

                  <DrinkPicker options={drinkOptions} value={comboSelectedDrink} select={setComboSelectedDrink} />
                </div>
              )}

              {/* 3. Adicionais Opcionais (se houver) */}
              {selectedProductForAddon.addons && selectedProductForAddon.addons.length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-xs text-neutral-400 font-bold uppercase tracking-wider">
                    Adicionais opcionais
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
              {acceptsNotes(selectedProductForAddon.id) && <label className="block text-sm text-white font-semibold">
                Observações do produto <span className="text-neutral-400 font-normal">(opcional)</span>
                <textarea rows={2} maxLength={noteLimit} value={itemNote}
                  onChange={e=>setItemNote(e.target.value)}
                  placeholder="Ex. Sem cebola, molho à parte"
                  className="mt-2 block w-full resize-none rounded-xl border border-neutral-700 bg-neutral-950 p-3 text-base font-normal text-white focus:border-amber-400 focus:outline-none"/>
                <span className="mt-1 flex justify-between gap-2 text-xs text-neutral-400 font-normal">
                  <span>{addonModalQty>1?'Vale para todas as unidades deste item.':''}</span>
                  <span>{itemNote.length}/{noteLimit}</span>
                </span>
              </label>}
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
                disabled={!drinkValid}
                onClick={handleConfirmAddonModal}
                className="disabled:opacity-50 disabled:cursor-not-allowed w-full bg-[#dc2626] hover:bg-red-500 text-white py-3.5 rounded-xl text-xs sm:text-sm font-black uppercase tracking-widest transition-all shadow-lg shadow-red-900/20 active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
              >
                {isComboProduct(selectedProductForAddon)
                  ? `Adicionar Combo ao Pedido • ${formatCurrency(
                      (selectedProductForAddon.price +
                        Object.entries(selectedAddons).reduce((acc: number, [name, qty]) => {
                          const add = selectedProductForAddon.addons?.find(a => a.name === name);
                          return acc + (add ? add.price * Number(qty) : 0);
                        }, 0)) * addonModalQty
                    )}`
                  : `Adicionar ao carrinho • ${formatCurrency(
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
