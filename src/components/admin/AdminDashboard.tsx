import { Owner } from './Owner'
import { Inventory } from './Inventory'
import SalesReport from './SalesReport'
import {movements} from '../../lib/sales'
import {day} from '../../lib/operations'
import {supabase} from '../../lib/supabase'
import CashHandoffs from '../CashHandoffs'
import {DrinkEditor} from '../ComboDrinks'
import {uniqueDrinks,isComboProduct,drinksFor} from '../../lib/comboDrinks'
import {publicOrigin} from '../../lib/publicOrigin'
import { TableCodes } from './TableCodes';
import React, { useState, useEffect, useMemo } from 'react';
import { Category, Order, PaymentMethod, Product, Table, PixConfig, Entregador } from '../../types';
import {
  ShieldAlert,
  TrendingUp,
  ShoppingBag,
  DollarSign,
  Plus,
  Trash2,
  Edit,
  Printer,
  Search,
  CheckCircle2,
  X,
  Upload,
  Settings,
  Armchair,
  Layers,
  FileText,
  XCircle,
  Eye,
  Archive,
  RotateCcw,
  Sparkles,
  Calendar,
  Zap,
  AlertCircle,
  Phone,
  MessageSquare,
  Copy,
  ExternalLink,
  Link2,
} from 'lucide-react';
import {
  formatCurrency,
  generateFitaDeCaixaHtml,
  generateAcertoMensalHtml,
  padOrderId,
} from '../../lib/printer';
import { PrintReceiptModal } from '../PrintReceiptModal';
import { CaixaAdminPanel } from './CaixaAdminPanel';
import { UserManagement } from './UserManagement';
import { ViewOrderModal } from './ViewOrderModal';
import { EntregasReport } from './EntregasReport';
import { PrinterConfigPanel } from './PrinterConfigPanel';

interface AdminDashboardProps {
  products: Product[];
  categories: Category[];
  orders: Order[];
  tables: Table[];
  pixConfig: PixConfig | null;
  onSavePixConfig: (config: PixConfig) => void;
  onSaveProduct: (product: Product) => void;
  onDeleteProduct: (productId: number) => void;
  onSaveCategory: (category: Category) => void;
  onDeleteCategory: (categoryId: number) => void;
  onUpdateTablesCount: (newCount: number) => void;
  isStoreOpen?: boolean;
  onToggleStoreOpen?: () => void;
  onUpdateOrders?: (orders: Order | Order[]) => void;
  entregadores?: Entregador[];
  onSaveEntregador?: (e: Entregador) => void;
  onDeleteEntregador?: (id: string) => void;
  systemUsers?: import('../../types').SystemUser[];
  onSaveUser?: (user: import('../../types').SystemUser) => void;
  onDeleteUser?: (id: string) => void;
  caixa?: import("../../types").CaixaRecord | null;
  currentUser?: import("../../types").User | null;
  onUpdateCaixa?: (caixa: import("../../types").CaixaRecord) => Promise<boolean>;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  products,
  categories,
  orders,
  tables,
  pixConfig,
  onSavePixConfig,
  onSaveProduct,
  onDeleteProduct,
  onSaveCategory,
  onDeleteCategory,
  onUpdateTablesCount,
  isStoreOpen = true,
  onToggleStoreOpen,
  onUpdateOrders,
  entregadores,
  onSaveEntregador,
  onDeleteEntregador,
  systemUsers,
  onSaveUser,
  onDeleteUser,
  caixa,
  currentUser,
  onUpdateCaixa,
}) => {
  const [activeTab, setActiveTab] = useState<
    'owner' | 'inventory' | 'dashboard' | 'products' | 'categories' | 'entregadores' | 'fita' | 'acerto' | 'entregasReport' | 'settings' | 'users' | 'caixa' | 'qr'
  >(() => {
    return (localStorage.getItem('adminActiveTab') as any) || 'dashboard';
  });

  useEffect(() => {
    localStorage.setItem('adminActiveTab', activeTab);
  }, [activeTab]);

  const [copiedLinkType, setCopiedLinkType] = useState<'menu' | 'panel' | null>(null);

  const handleCopyAccessLink = async (type: 'menu' | 'panel') => {
    const base = publicOrigin;
    const url = type === 'menu' ? `${base}/cardapio/` : `${base}/painel/`;
    try { await navigator.clipboard.writeText(url); }
    catch { window.prompt('Copie o link', url); return; }
    setCopiedLinkType(type);
    setTimeout(() => setCopiedLinkType(null), 2500);
  };

  const [checkingWhatsApp,checking]=useState(false)
  const [whatsAppStatus,report]=useState('')
  async function checkWhatsApp(){
    if(checkingWhatsApp||!supabase)return
    checking(true)
    report('')
    try{
      const {data,error}=await supabase.functions.invoke('order-copy',{body:{action:'check-whatsapp'}})
      if(error||!data?.message)throw Error()
      report(data.message)
    }catch{report('Verificação indisponível. Confira a conexão e o acesso do administrador.')}
    finally{checking(false)}
  }
  // Month selector for Acerto de Contas
  const [acertoMonth, setAcertoMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  // Product Modal State
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Partial<Product>>({
    id: 0,
    name: '',
    category: categories[0]?.name || '🍔 Hambúrguer',
    description: '',
    price: 0,
    image: '',
    status: 'Disponível',
    highlight: 'Não',
  });

  // Category Modal State
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Partial<Category>>({
    id: 0,
    name: '',
  });

  // Entregador Modal State
  const [entregadorModalOpen, setEntregadorModalOpen] = useState(false);
  const [editingEntregador, setEditingEntregador] = useState<Partial<Entregador>>({
    id: '',
    name: '',
    phone: '',
    username: '',
    password: '',
  });

  // Fita Filters
  const [fitaSearch, setFitaSearch] = useState('');
  const [fitaPaymentFilter, setFitaPaymentFilter] = useState<string>('todos');

  // Print modal state
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printHtml, setPrintHtml] = useState('');
  const [printOrderObj, setPrintOrderObj] = useState<Order | undefined>(undefined);
  const [printTitle, setPrintTitle] = useState('');

  const [estornarModalOpen, setEstornarModalOpen] = useState(false);
  const [orderToEstornar, setOrderToEstornar] = useState<Order | null>(null);
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [estornarReason, setEstornarReason] = useState('');

  const [zerarModalOpen, setZerarModalOpen] = useState(false);
  const [zerarPassword, setZerarPassword] = useState('');
  const [zerarScope, setZerarScope] = useState<'total' | 'meses'>('total');
  const [selectedMonthsToZerar, setSelectedMonthsToZerar] = useState<string[]>([]);
  const [fitaViewMode, setFitaViewMode] = useState<'ativas' | 'arquivadas'>('ativas');

  // Helper para extrair ano-mês com suporte a formatos BR e ISO
  const extractOrderMonthKey = (dateTimeStr?: string): string | null => {
    if (!dateTimeStr) return null;
    const brMatch = dateTimeStr.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (brMatch) {
      return `${brMatch[3]}-${brMatch[2].padStart(2, '0')}`;
    }
    const isoMatch = dateTimeStr.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}`;
    }
    return null;
  };

  // Meses disponíveis com registros ativos na fita de caixa
  const availableMonthsForZerar = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number; total: number }>();
    orders.forEach((o) => {
      if (o.status === 'Arquivado' || !o.dateTime) return;
      const isEligible = o.status === 'Finalizado' || o.status === 'Cancelado' || o.isRefunded;
      if (!isEligible) return;

      const key = extractOrderMonthKey(o.dateTime);
      if (key) {
        const [yearNum, monthNum] = key.split('-');
        const dateObj = new Date(parseInt(yearNum, 10), parseInt(monthNum, 10) - 1, 1);
        const monthName = dateObj.toLocaleDateString('pt-BR', { month: 'long' });
        const capitalized = monthName.charAt(0).toUpperCase() + monthName.slice(1);
        const label = `${capitalized} de ${yearNum} (${monthNum}/${yearNum})`;

        const current = map.get(key) || { key, label, count: 0, total: 0 };
        current.count += 1;
        if (o.status === 'Finalizado' && !o.isRefunded) {
          current.total += o.total;
        }
        map.set(key, current);
      }
    });
    return Array.from(map.values()).sort((a, b) => b.key.localeCompare(a.key));
  }, [orders]);

  const handleOpenZerarModal = (defaultScope: 'total' | 'meses' = 'total') => {
    setZerarScope(defaultScope);
    if (availableMonthsForZerar.length > 0) {
      setSelectedMonthsToZerar([availableMonthsForZerar[0].key]);
    } else {
      setSelectedMonthsToZerar([acertoMonth]);
    }
    setZerarModalOpen(true);
  };

  const ordersToZerar = useMemo(() => {
    return orders.filter((o) => {
      if (o.status === 'Arquivado' || !o.dateTime) return false;
      const isEligible = o.status === 'Finalizado' || o.status === 'Cancelado' || o.isRefunded;
      if (!isEligible) return false;

      if (zerarScope === 'total') {
        return true;
      }

      // 'meses'
      const key = extractOrderMonthKey(o.dateTime);
      if (key) {
        return selectedMonthsToZerar.includes(key);
      }
      return false;
    });
  }, [orders, zerarScope, selectedMonthsToZerar]);

  const ordersToZerarRevenue = useMemo(() => {
    return ordersToZerar
      .filter((o) => o.status === 'Finalizado' && !o.isRefunded)
      .reduce((acc, o) => acc + o.total, 0);
  }, [ordersToZerar]);

  // Metrics Calculations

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

  const handleZerarMes = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (ordersToZerar.length === 0) {
      alert('Não há vendas ativas na fita para zerar no período selecionado.');
      return;
    }

    if (onUpdateOrders) {
      const updated = ordersToZerar.map(o => ({ ...o, status: 'Arquivado' as const }));
      onUpdateOrders(updated);
      setZerarModalOpen(false);
      setZerarPassword('');
      alert(`✅ Fita de caixa zerada com sucesso!\n${updated.length} vendas foram arquivadas e a fita iniciou zerada (R$ 0,00) para o novo período.`);
    }
  };

  // Restaurar pedido individual arquivado
  const handleRestaurarPedido = (order: Order) => {
    if (onUpdateOrders) {
      onUpdateOrders({
        ...order,
        status: 'Finalizado',
      });
    }
  };

  const [today,setToday]=useState(()=>day(Date.now()))
  useEffect(()=>{
    const refresh=()=>setToday(day(Date.now()))
    const timer=setInterval(refresh,15000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[])
  const sales=useMemo(()=>movements(orders),[orders])
  const finishedOrders=sales.filter(r=>r.date===today&&r.kind==='Venda').map(r=>r.o)
  const totalRevenue = finishedOrders.reduce((acc, o) => acc + o.total, 0);
  const averageTicket =
    finishedOrders.length > 0 ? totalRevenue / finishedOrders.length : 0;

  // Origin breakdown
  const originBreakdown = {
    delivery: finishedOrders.filter((o) => o.origin === 'Delivery').length,
    pickup: finishedOrders.filter(
      (o) => o.origin === 'Retirada no Balcão' || o.origin === 'Balcão'
    ).length,
    tables: finishedOrders.filter((o) => o.origin.startsWith('Mesa')).length,
  };

  // Payment method breakdown
  const paymentBreakdown = finishedOrders.reduce((acc, o) => {
    acc[o.paymentMethod] = (acc[o.paymentMethod] || 0) + o.total;
    return acc;
  }, {} as Record<PaymentMethod, number>);

  // Cash flow drawer (Dinheiro)
  const cashOrders = finishedOrders.filter((o) => o.paymentMethod === 'Dinheiro');
  const cashReceivedTotal = cashOrders.reduce(
    (acc, o) => acc + (o.amountReceived || o.total),
    0
  );
  const cashChangeGivenTotal = cashOrders.reduce(
    (acc, o) => acc + (o.changeGiven || 0),
    0
  );

  // Vendas ativas na fita de caixa (não arquivadas)
  const activeFitaOrders = useMemo(() => {
    return orders.filter(
      (o) => o.status !== 'Arquivado' && (o.status === 'Finalizado' || o.status === 'Cancelado' || o.isRefunded)
    );
  }, [orders]);

  // Vendas arquivadas da fita (fechamentos anteriores)
  const archivedFitaOrders = useMemo(() => {
    return orders.filter((o) => o.status === 'Arquivado');
  }, [orders]);

  // Totais consolidados da fita ativa
  const fitaActiveTotals = useMemo(() => {
    let totalLiquido = 0;
    let totalDinheiro = 0;
    let totalPix = 0;
    let totalCartao = 0;
    let count = 0;

    activeFitaOrders.forEach((o) => {
      if (o.status === 'Finalizado' && !o.isRefunded) {
        totalLiquido += o.total;
        count += 1;
        if (o.paymentMethod === 'Dinheiro') totalDinheiro += o.total;
        else if (o.paymentMethod === 'PIX') totalPix += o.total;
        else totalCartao += o.total;
      }
    });

    return { totalLiquido, totalDinheiro, totalPix, totalCartao, count };
  }, [activeFitaOrders]);

  // Pedidos a exibir de acordo com a aba selecionada (Ativas ou Arquivadas)
  const displayedFitaOrders = fitaViewMode === 'ativas' ? activeFitaOrders : archivedFitaOrders;

  const filteredFitaOrders = useMemo(() => {
    return displayedFitaOrders.filter((o) => {
      const matchSearch =
        o.clientName.toLowerCase().includes(fitaSearch.toLowerCase()) ||
        String(o.id).includes(fitaSearch) ||
        o.origin.toLowerCase().includes(fitaSearch.toLowerCase()) ||
        (o.obs && o.obs.toLowerCase().includes(fitaSearch.toLowerCase()));

      const matchPayment =
        fitaPaymentFilter === 'todos' || o.paymentMethod === fitaPaymentFilter;

      return matchSearch && matchPayment;
    });
  }, [displayedFitaOrders, fitaSearch, fitaPaymentFilter]);

  // Handle Product Save
  const handleOpenProductModal = (prod?: Product) => {
    if (prod) {
      setEditingProduct({...JSON.parse(JSON.stringify(prod)),comboDrinkOptions:prod.comboDrinkOptions?.length ? prod.comboDrinkOptions : undefined});
    } else {
      setEditingProduct({
        id: 0, comboDrinkOptions: [],
        name: '',
        category: categories[0]?.name || '🍔 Hambúrguer',
        description: '',
        price: 0,
        image:
          'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop&q=80',
        status: 'Disponível',
        highlight: 'Não',
      });
    }
    setProductModalOpen(true);
  };

  const [processingImage,processImage]=useState(false)
  const handleProductImageFileUpload = async (e:React.ChangeEvent<HTMLInputElement>)=>{
    const file=e.target.files?.[0]
    if(!file)return
    processImage(true)
    const url=URL.createObjectURL(file)
    try{
      const img=new Image()
      img.src=url
      await img.decode()
      const scale=Math.min(1,800/Math.max(img.width,img.height))
      const canvas=document.createElement('canvas')
      canvas.width=Math.max(1,Math.round(img.width*scale))
      canvas.height=Math.max(1,Math.round(img.height*scale))
      canvas.getContext('2d')!.drawImage(img,0,0,canvas.width,canvas.height)
      const image=canvas.toDataURL('image/webp',0.82)
      if(image.length>400000)throw Error()
      setEditingProduct(prev=>({...prev,image}))
    }catch{alert('Escolha uma foto menor em JPG, PNG ou WebP.')}
    finally{URL.revokeObjectURL(url);processImage(false)}
  }

  const [savingProduct,setSavingProduct]=useState(false)
  const handleSaveProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct.name || !editingProduct.price) {
      alert('Preencha os campos obrigatórios de nome e preço.');
      return;
    }

    const combo=isComboProduct(editingProduct)
    const names=editingProduct.comboDrinkOptions ?? drinksFor(editingProduct,products)
    const clean=uniqueDrinks(names)
    if(combo && (!clean.length || clean.length!==names.length)) {
      alert('Inclua pelo menos uma bebida e confira se há nomes repetidos ou em branco.')
      return
    }
    if(savingProduct||processingImage) return
    setSavingProduct(true)
    try {
      await onSaveProduct({...editingProduct,comboDrinkOptions:combo ? clean : []} as Product)
      setProductModalOpen(false)
    } catch {
      alert('Não foi possível salvar o produto. Confira a conexão e tente novamente.')
    } finally {setSavingProduct(false)}
  };

  // Delete Product Modal
  const [deleteProductModal, setDeleteProductModal] = useState<{
    isOpen: boolean;
    id: number | null;
    name: string;
  }>({ isOpen: false, id: null, name: '' });

  const handleDeleteProductClick = (id: number, name: string) => {
    setDeleteProductModal({ isOpen: true, id, name });
  };

  const confirmDeleteProduct = () => {
    if (deleteProductModal.id !== null) {
      onDeleteProduct(deleteProductModal.id);
    }
    setDeleteProductModal({ isOpen: false, id: null, name: '' });
  };

  // Handle Category Save
  const handleOpenCategoryModal = (cat?: Category) => {
    if (cat) {
      setEditingCategory({
        id: cat.id,
        name: cat.name,
        subcategories: cat.subcategories || [],
        addons: cat.addons || [],
      });
    } else {
      setEditingCategory({
        id: 0,
        name: '',
        subcategories: [],
        addons: [],
      });
    }
    setCategoryModalOpen(true);
  };

  const handleSaveCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = (editingCategory.name || '').trim();
    if (!cleanName) {
      alert('Por favor, informe o nome da categoria.');
      return;
    }

    const cleanCategory: Category = {
      id: editingCategory.id || 0,
      name: cleanName,
      subcategories: (editingCategory.subcategories || []).map(s => s.trim()).filter(Boolean),
      addons: editingCategory.addons || [],
    };

    onSaveCategory(cleanCategory);
    setCategoryModalOpen(false);
  };

  // Delete Category Modal
  const [deleteCategoryModal, setDeleteCategoryModal] = useState<{
    isOpen: boolean;
    id: number | null;
    name: string;
  }>({ isOpen: false, id: null, name: '' });

  const handleDeleteCategoryClick = (id: number, name: string) => {
    setDeleteCategoryModal({ isOpen: true, id, name });
  };

  const confirmDeleteCategory = () => {
    if (deleteCategoryModal.id !== null) {
      onDeleteCategory(deleteCategoryModal.id);
    }
    setDeleteCategoryModal({ isOpen: false, id: null, name: '' });
  };

  // Handle Entregador Save
  const handleOpenEntregadorModal = (e?: Entregador) => {
    if (e) {
      setEditingEntregador({ ...e });
    } else {
      setEditingEntregador({ id: '', name: '', phone: '', username: '', password: '' });
    }
    setEntregadorModalOpen(true);
  };

  const handleSaveEntregadorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingEntregador.name && editingEntregador.username && editingEntregador.password) {
      const id = editingEntregador.id || Date.now().toString();
      onSaveEntregador({ ...editingEntregador, id } as Entregador);
      setEntregadorModalOpen(false);
    }
  };

  // Delete Entregador Modal
  const [deleteEntregadorModal, setDeleteEntregadorModal] = useState<{
    isOpen: boolean;
    id: string | null;
    name: string;
  }>({ isOpen: false, id: null, name: '' });

  const handleDeleteEntregadorClick = (id: string, name: string) => {
    setDeleteEntregadorModal({ isOpen: true, id, name });
  };

  const confirmDeleteEntregador = () => {
    if (deleteEntregadorModal.id !== null) {
      onDeleteEntregador(deleteEntregadorModal.id);
    }
    setDeleteEntregadorModal({ isOpen: false, id: null, name: '' });
  };

  // Print Fita Tape
  const handlePrintFita = () => {
    const html = generateFitaDeCaixaHtml(filteredFitaOrders);
    setPrintHtml(html);
    setPrintOrderObj(undefined);
    setPrintTitle('Relatório / Fita de Caixa');
    setPrintModalOpen(true);
  };

  // Print Acerto de Contas Mensal
  const handlePrintAcerto = () => {
    const [yearStr, monthStr] = acertoMonth.split('-');
    const dateObj = new Date(Number(yearStr), Number(monthStr) - 1, 1);
    const monthLabel = dateObj.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

    const monthOrders = orders.filter((o) => {
                if (o.status === 'Arquivado') return false;
      if (!o.dateTime) return true;
      const parts = o.dateTime.split('/');
      if (parts.length >= 3) {
        const orderMonth = parts[1];
        const orderYear = parts[2].split(' ')[0];
        return orderMonth === monthStr && orderYear === yearStr;
      }
      return true;
    });

    const html = generateAcertoMensalHtml(monthLabel, monthOrders);
    setPrintHtml(html);
    setPrintOrderObj(undefined); setPrintTitle(`Relatório de Acerto de Contas Mensal (${monthLabel})`);
    setPrintModalOpen(true);
  };

  const handleRefundOrder = (orderId: number) => {
    if (window.confirm(`Tem certeza que deseja ESTORNAR o pedido #${orderId}? O valor será removido do saldo do caixa.`)) {
      if (onUpdateOrders) {
        const target = orders.find(o => o.id === orderId);
        if (target) onUpdateOrders({ ...target, isRefunded: true });
      }
    }
  };

  const ADMIN_TABS = [
    ...(currentUser?.role==='master' ? [{id:'owner' as const,label:'Central',sublabel:'Proprietário',icon:'📈',activeBg:'bg-emerald-700 border-emerald-400 text-white'}] : []),
    ...(currentUser?.role==='master' ? [{id:'inventory' as const,label:'Estoque',sublabel:'Fichas técnicas',icon:'📦',activeBg:'bg-emerald-700 border-emerald-400 text-white'}] : []),
    {
      id: 'dashboard' as const,
      label: 'Resumo',
      sublabel: 'Faturamento',
      icon: '📊',
      activeBg: 'bg-gradient-to-br from-blue-600 to-blue-700 text-white border-blue-400 shadow-[0_0_20px_rgba(37,99,235,0.5)] ring-2 ring-blue-400/50',
    },
    {
      id: 'products' as const,
      label: 'Produtos',
      sublabel: 'Cardápio',
      icon: '🍔',
      activeBg: 'bg-gradient-to-br from-amber-600 to-amber-700 text-white border-amber-400 shadow-[0_0_20px_rgba(217,119,6,0.5)] ring-2 ring-amber-400/50',
    },
    {
      id: 'categories' as const,
      label: 'Categorias',
      sublabel: 'Grupos',
      icon: '🏷️',
      activeBg: 'bg-gradient-to-br from-emerald-600 to-emerald-700 text-white border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.5)] ring-2 ring-emerald-400/50',
    },
    {
      id: 'qr' as const, label: 'QR Codes', sublabel: 'Mesas', icon: '▦',
      activeBg: 'bg-amber-400 text-black border-amber-300',
    },
    {
      id: 'users' as const,
      label: 'Acessos',
      sublabel: 'Senhas',
      icon: '🔐',
      activeBg: 'bg-gradient-to-br from-purple-600 to-purple-700 text-white border-purple-400 shadow-[0_0_20px_rgba(147,51,234,0.5)] ring-2 ring-purple-400/50',
    },
    {
      id: 'caixa' as const,
      label: 'Caixa',
      sublabel: 'Saldo & Dia',
      icon: '💵',
      activeBg: 'bg-gradient-to-br from-yellow-500 to-amber-500 text-neutral-950 border-yellow-300 shadow-[0_0_20px_rgba(234,179,8,0.5)] ring-2 ring-yellow-300/60 font-black',
    },
    {
      id: 'fita' as const,
      label: 'Fita Caixa',
      sublabel: 'Extrato',
      icon: '💰',
      activeBg: 'bg-gradient-to-br from-teal-600 to-teal-700 text-white border-teal-400 shadow-[0_0_20px_rgba(13,148,136,0.5)] ring-2 ring-teal-400/50',
    },
    {
      id: 'acerto' as const,
      label: 'Acertos',
      sublabel: 'Mensal',
      icon: '📑',
      activeBg: 'bg-gradient-to-br from-indigo-600 to-indigo-700 text-white border-indigo-400 shadow-[0_0_20px_rgba(79,70,229,0.5)] ring-2 ring-indigo-400/50',
    },
    {
      id: 'entregasReport' as const,
      label: 'Entregas',
      sublabel: 'Taxas & Rotas',
      icon: '🛵',
      activeBg: 'bg-gradient-to-br from-sky-600 to-sky-700 text-white border-sky-400 shadow-[0_0_20px_rgba(2,132,199,0.5)] ring-2 ring-sky-400/50',
    },
    {
      id: 'settings' as const,
      label: 'Configuração',
      sublabel: 'PIX & Mesas',
      icon: '⚙️',
      activeBg: 'bg-gradient-to-br from-rose-600 to-rose-700 text-white border-rose-400 shadow-[0_0_20px_rgba(225,29,72,0.5)] ring-2 ring-rose-400/50',
    },
  ];

  const currentTabObj = ADMIN_TABS.find((t) => t.id === activeTab) || ADMIN_TABS[0];

  return (
    <div className="w-full max-w-full overflow-x-hidden space-y-5 sm:space-y-6">
      {/* Top Admin Header & Prominent Navigation Panel */}
      <div className="bg-[#121212] border border-[#262626] p-4 sm:p-6 lg:p-7 rounded-3xl shadow-2xl space-y-4 sm:space-y-5 w-full max-w-full overflow-hidden">
        {/* Title & Status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#222]">
          <div>
            <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white italic flex items-center gap-2.5">
              <ShieldAlert className="w-6 h-6 text-[#fbbf24]" /> Painel do Administrador Principal
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Toque nos menus abaixo para gerenciar todas as operações da hamburgueria.
            </p>
          </div>

          {/* Active section pill */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-neutral-900 border border-neutral-800 text-xs text-neutral-300 w-fit self-start sm:self-auto shadow-inner">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>Aba Ativa: <strong className="text-white uppercase font-black">{currentTabObj.label}</strong></span>
          </div>
        </div>

        {/* Large, Organized, High-Impact Navigation Grid */}
        <div className="grid grid-cols-3 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-2 sm:gap-3 w-full max-w-full">
          {ADMIN_TABS.map((t) => {
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`relative group flex flex-col items-center justify-center py-3.5 px-2 sm:py-4 sm:px-3 rounded-2xl transition-all duration-200 cursor-pointer border select-none text-center min-h-[82px] sm:min-h-[96px] active:scale-95 ${
                  isActive
                    ? `${t.activeBg} scale-[1.03] z-10`
                    : 'bg-[#181818] border-[#292929] text-neutral-300 hover:text-white hover:bg-[#222] hover:border-neutral-500 shadow-md shadow-black/40'
                }`}
              >
                {/* Visual Active Dot */}
                {isActive && (
                  <span className="absolute top-2 right-2 flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
                  </span>
                )}

                {/* Big Icon / Emoji */}
                <span className="text-2xl sm:text-3xl mb-1 filter drop-shadow transition-transform group-hover:scale-110">
                  {t.icon}
                </span>

                {/* Title */}
                <span
                  className={`text-[11px] sm:text-xs font-black uppercase tracking-tight leading-tight ${
                    isActive ? (t.id === 'caixa' ? 'text-neutral-950 font-black' : 'text-white') : 'text-neutral-200'
                  }`}
                >
                  {t.label}
                </span>

                {/* Subtitle / Description */}
                <span
                  className={`text-[9px] sm:text-[10px] mt-0.5 leading-none transition-opacity ${
                    isActive
                      ? t.id === 'caixa' ? 'text-neutral-800 font-bold' : 'text-white/80 font-medium'
                      : 'text-neutral-500 font-medium group-hover:text-neutral-400'
                  }`}
                >
                  {t.sublabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === 'owner' && currentUser?.role === 'master' && <Owner all={sales} orders={orders} today={today} drivers={entregadores}/>}
      {activeTab === 'inventory' && currentUser?.role === 'master' && <Inventory products={products}/>}
      {activeTab === 'qr' && currentUser?.role === 'master' && <TableCodes tables={tables} />}
            {/* TAB: USERS */}
      {activeTab === 'caixa' && (
        <>
        {caixa?.isOpen && currentUser && onUpdateCaixa && <CashHandoffs shift={caixa} orders={orders} drivers={entregadores} operator={currentUser} save={onUpdateCaixa}/>}
        <CaixaAdminPanel 
          caixa={caixa || null} 
          orders={orders} 
          currentUser={currentUser || null} 
          onUpdateCaixa={onUpdateCaixa} 
        /></>
      )}

      {activeTab === 'users' && (
        <UserManagement
          users={systemUsers || []}
          onSaveUser={onSaveUser!}
          onDeleteUser={onDeleteUser!}
        />
      )}

      {/* TAB 1: RESUMO FINANCIAL METRICS */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-[#121212] border border-[#222] p-6 rounded-2xl shadow-xl space-y-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-neutral-500 block">
                Faturamento Hoje
              </span>
              <span className="text-3xl font-black text-[#fbbf24] tracking-tighter italic block">
                {formatCurrency(totalRevenue)}
              </span>
              <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider">
                ↑ Em tempo real
              </span>
            </div>

            <div className="bg-[#121212] border border-[#222] p-6 rounded-2xl shadow-xl space-y-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-neutral-500 block">
                Pedidos Finalizados
              </span>
              <span className="text-3xl font-black text-white tracking-tighter block">
                {finishedOrders.length}
              </span>
              <span className="text-[10px] text-neutral-500 font-bold">
                Ticket Médio: {formatCurrency(averageTicket)}
              </span>
            </div>

            <div className="bg-[#121212] border border-[#222] p-6 rounded-2xl shadow-xl space-y-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-neutral-500 block">
                Mesas Ocupadas
              </span>
              <span className="text-3xl font-black text-[#dc2626] tracking-tighter italic block">
                {tables.filter((t) => t.status === 'occupied').length}
                <span className="text-neutral-700 text-xl font-normal"> / {tables.length}</span>
              </span>
              <span className="text-[10px] text-neutral-500 font-bold">
                Capacidade: {Math.round((tables.filter((t) => t.status === 'occupied').length / (tables.length || 1)) * 100)}%
              </span>
            </div>

            <div className="bg-[#121212] border border-[#222] p-6 rounded-2xl shadow-xl space-y-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-neutral-500 block">
                Divisão por Origem
              </span>
              <div className="text-xs space-y-1.5 text-neutral-300 pt-1">
                <div className="flex justify-between">
                  <span>🚚 Delivery:</span>
                  <span className="font-black text-white">{originBreakdown.delivery}</span>
                </div>
                <div className="flex justify-between">
                  <span>🏪 Balcão:</span>
                  <span className="font-black text-white">{originBreakdown.pickup}</span>
                </div>
                <div className="flex justify-between">
                  <span>🍽️ Mesas:</span>
                  <span className="font-black text-white">{originBreakdown.tables}</span>
                </div>
              </div>
            </div>
          </div>

          <SalesReport all={sales} today={today}/>
          {/* Payment Methods Breakdown & Cash Flow Drawer */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-neutral-900 border border-neutral-800 p-5 rounded-2xl shadow-lg space-y-3">
              <h3 className="text-xs font-black uppercase text-white flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-400" /> Faturamento por Forma de Pagamento
              </h3>

              <div className="space-y-2 text-xs">
                {(['PIX', 'Cartão de Crédito', 'Cartão de Débito', 'Dinheiro'] as PaymentMethod[]).map((method) => (
                  <div
                    key={method}
                    className="flex justify-between items-center bg-neutral-950 p-2.5 rounded-xl border border-neutral-800"
                  >
                    <span className="font-bold text-neutral-300">{method}</span>
                    <span className="font-black text-amber-400">
                      {formatCurrency(paymentBreakdown[method] || 0)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-neutral-900 border border-neutral-800 p-5 rounded-2xl shadow-lg space-y-3 flex flex-col justify-between">
              <div>
                <h3 className="text-xs font-black uppercase text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-amber-400" /> Fluxo Físico do Caixa em Espécie (Dinheiro)
                </h3>
                <p className="text-xs text-neutral-400 mt-1">
                  Monitoramento dos valores brutos recebidos em dinheiro vivo e trocos devidos aos clientes.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="bg-neutral-950 p-3 rounded-xl border border-neutral-800">
                  <span className="text-[10px] uppercase font-bold text-neutral-400 block">
                    Total Recebido em Espécie
                  </span>
                  <span className="text-lg font-black text-emerald-400">
                    {formatCurrency(cashReceivedTotal)}
                  </span>
                </div>

                <div className="bg-neutral-950 p-3 rounded-xl border border-neutral-800">
                  <span className="text-[10px] uppercase font-bold text-neutral-400 block">
                    Total de Troco Devolvido
                  </span>
                  <span className="text-lg font-black text-amber-400">
                    {formatCurrency(cashChangeGivenTotal)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PRODUTOS CRUD */}
      {activeTab === 'products' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center bg-neutral-900 p-4 rounded-2xl border border-neutral-800 shadow-lg">
            <h3 className="text-xs font-black uppercase text-white">
              Cadastro e Gestão de Produtos
            </h3>
            <button
              onClick={() => handleOpenProductModal()}
              className="bg-red-600 hover:bg-red-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow"
            >
              <Plus className="w-4 h-4" /> Cadastrar Novo Produto
            </button>
          </div>

          <div className="overflow-x-auto bg-neutral-900 rounded-2xl border border-neutral-800 shadow-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-neutral-800 text-neutral-400 font-bold uppercase bg-neutral-950">
                  <th className="p-3">Imagem</th>
                  <th className="p-3">Nome</th>
                  <th className="p-3">Categoria</th>
                  <th className="p-3">Preço</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Destaque</th>
                  <th className="p-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80">
                {products.map((prod) => (
                  <tr key={prod.id} className="hover:bg-neutral-950/60 transition">
                    <td className="p-3">
                      <img
                        src={prod.image}
                        alt={prod.name}
                        className="w-10 h-10 object-cover rounded-lg bg-neutral-800"
                        referrerPolicy="no-referrer"
                      />
                    </td>
                    <td className="p-3 font-bold text-white">{prod.name}</td>
                    <td className="p-3 text-neutral-400">{prod.category}</td>
                    <td className="p-3 text-amber-400 font-bold">
                      {formatCurrency(prod.price)}
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          prod.status === 'Disponível'
                            ? 'bg-emerald-950 text-emerald-400 border-emerald-800'
                            : 'bg-red-950 text-red-400 border-red-800'
                        }`}
                      >
                        {prod.status}
                      </span>
                    </td>
                    <td className="p-3">
                      <span
                        className={
                          prod.highlight === 'Sim'
                            ? 'text-amber-400 font-bold'
                            : 'text-neutral-500'
                        }
                      >
                        {prod.highlight}
                      </span>
                    </td>
                    <td className="p-3 text-right space-x-1.5">
                      <button
                        onClick={() => handleOpenProductModal(prod)}
                        className="text-neutral-300 hover:text-white px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 rounded-lg transition"
                      >
                        <Edit className="w-3.5 h-3.5 inline" /> Editar
                      </button>
                      <button
                        onClick={() => handleDeleteProductClick(prod.id, prod.name)}
                        className="text-red-400 hover:text-red-300 px-2.5 py-1 bg-red-950/50 hover:bg-red-950 rounded-lg transition border border-red-900/50"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" /> Excluir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CATEGORIAS E SUB-CATEGORIAS */}
      {activeTab === 'categories' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-[#141414] p-5 sm:p-6 rounded-3xl border border-[#262626] shadow-xl">
            <div>
              <h3 className="text-lg sm:text-xl font-black uppercase text-white italic tracking-tight flex items-center gap-2.5">
                🏷️ Gestão de Categorias e Sub-categorias
              </h3>
              <p className="text-xs text-neutral-400 mt-1">
                Cadastre e configure grupos, sub-categorias e adicionais para organizar o cardápio.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleOpenCategoryModal()}
              className="w-full sm:w-auto bg-red-600 hover:bg-red-500 text-white px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-2 shadow-lg shadow-red-950/40 cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4" /> Cadastrar Categoria
            </button>
          </div>

          {/* Large, High-Visibility Category Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {categories.map((cat) => {
              const count = products.filter((p) => p.category === cat.name).length;
              return (
                <div
                  key={cat.id}
                  className="bg-[#141414] border border-[#262626] hover:border-neutral-700 rounded-3xl p-5 sm:p-6 shadow-xl flex flex-col justify-between gap-4 transition-all duration-200"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-lg sm:text-xl font-black text-white leading-tight">
                        {cat.name}
                      </h4>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-neutral-300 shrink-0">
                        {count} {count === 1 ? 'item' : 'itens'}
                      </span>
                    </div>

                    {/* Sub-categorias Tags */}
                    {cat.subcategories && cat.subcategories.length > 0 && (
                      <div className="pt-2 border-t border-neutral-800/80 space-y-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-400 block">
                          Sub-categorias:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {cat.subcategories.map((sub, idx) => (
                            <span
                              key={idx}
                              className="text-xs font-bold px-3 py-1 bg-neutral-900 border border-neutral-800 text-emerald-400 rounded-xl"
                            >
                              {sub}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Adicionais Tags */}
                    {cat.addons && cat.addons.length > 0 && (
                      <div className="pt-2 border-t border-neutral-800/80 space-y-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-400 block">
                          Adicionais / Opcionais:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {cat.addons.map((add) => (
                            <span
                              key={add.id}
                              className="text-xs font-bold px-2.5 py-1 bg-amber-950/40 border border-amber-800/40 text-amber-300 rounded-xl"
                            >
                              + {add.name} ({formatCurrency(add.price)})
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 pt-3 border-t border-neutral-800/80">
                    <button
                      type="button"
                      onClick={() => handleOpenCategoryModal(cat)}
                      className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs py-2.5 px-3 rounded-xl transition flex items-center justify-center gap-1.5 border border-neutral-700 cursor-pointer"
                    >
                      <Edit className="w-3.5 h-3.5 text-amber-400" /> Editar Sub-categorias
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategoryClick(cat.id, cat.name)}
                      className="bg-red-950/40 hover:bg-red-900 text-red-400 hover:text-white font-bold text-xs py-2.5 px-3 rounded-xl transition flex items-center justify-center gap-1.5 border border-red-900/50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Excluir
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {categories.length === 0 && (
            <div className="p-12 text-center text-neutral-500 bg-[#141414] border border-[#262626] rounded-3xl">
              Nenhuma categoria cadastrada. Clique no botão acima para adicionar.
            </div>
          )}
        </div>
      )}

      {/* TAB: ENTREGADORES */}
      {activeTab === 'entregadores' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center bg-neutral-900 border border-neutral-800 p-6 rounded-2xl shadow-xl">
            <div>
              <h3 className="text-xl font-black uppercase text-white flex items-center gap-2">
                🛵 Motoboys / Entregadores
              </h3>
              <p className="text-xs text-neutral-400 mt-1">
                Gerencie os entregadores e seus acessos.
              </p>
            </div>
            <button
              onClick={() => handleOpenEntregadorModal()}
              className="bg-[#dc2626] hover:bg-red-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2"
            >
              <Plus className="w-4 h-4" /> Novo Entregador
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {entregadores.map((e) => (
              <div
                key={e.id}
                className="bg-neutral-900 border border-neutral-800 p-4 rounded-2xl flex flex-col items-center text-center hover:border-red-900/50 transition-colors shadow-lg relative group"
              >
                <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => handleOpenEntregadorModal(e)}
                    className="p-1.5 bg-neutral-800 text-amber-400 rounded-lg hover:bg-neutral-700 transition"
                    title="Editar Entregador"
                  >
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDeleteEntregadorClick(e.id, e.name)}
                    className="p-1.5 bg-neutral-800 text-red-400 rounded-lg hover:bg-neutral-700 transition"
                    title="Excluir Entregador"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="w-16 h-16 bg-neutral-800 rounded-full flex items-center justify-center mb-3 text-3xl">
                  🛵
                </div>
                <h4 className="font-bold text-white text-sm mb-1">{e.name}</h4>
                <p className="text-[10px] text-neutral-400 font-mono bg-neutral-950 px-2 py-0.5 rounded">
                  Login: {e.username}
                </p>
                <div className="mt-2 pt-2 border-t border-neutral-800 w-full flex items-center justify-center gap-1.5 text-xs font-mono text-emerald-400">
                  <Phone className="w-3 h-3 text-emerald-400" />
                  <span>{e.phone || 'Sem telefone'}</span>
                  {e.phone && (
                    <a
                      href={`https://wa.me/55${e.phone.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1 bg-emerald-950/80 hover:bg-emerald-800 text-emerald-400 hover:text-white rounded ml-1 transition"
                      title="Conversar no WhatsApp"
                    >
                      <MessageSquare className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: FITA DE CAIXA */}
      {activeTab === 'fita' && (
        <div className="space-y-4">
          {/* Subtab Switcher (Fita Ativa vs Arquivo de Fitas Zeradas) */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-neutral-900/90 p-3 rounded-2xl border border-neutral-800">
            <div className="flex gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setFitaViewMode('ativas')}
                className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-2 cursor-pointer ${
                  fitaViewMode === 'ativas'
                    ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20'
                    : 'bg-neutral-800 text-neutral-400 hover:text-white'
                }`}
              >
                <FileText className="w-4 h-4" /> Fita Atual / Ativa
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
                  fitaViewMode === 'ativas' ? 'bg-black/20 text-black' : 'bg-neutral-900 text-amber-400'
                }`}>
                  {fitaActiveTotals.count}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setFitaViewMode('arquivadas')}
                className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-2 cursor-pointer ${
                  fitaViewMode === 'arquivadas'
                    ? 'bg-neutral-700 text-white shadow-lg'
                    : 'bg-neutral-800 text-neutral-400 hover:text-white'
                }`}
              >
                <Archive className="w-4 h-4 text-neutral-400" /> Fitas Zeradas / Arquivo
                <span className="text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold bg-neutral-900 text-neutral-300">
                  {archivedFitaOrders.length}
                </span>
              </button>
            </div>

            {/* Quick Status Pill */}
            <div className="flex items-center gap-2 self-end sm:self-auto text-xs">
              {fitaActiveTotals.count > 0 ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-950/60 border border-emerald-800/80 text-emerald-400 rounded-full font-bold text-[11px]">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  Fita Ativa ({formatCurrency(fitaActiveTotals.totalLiquido)})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-neutral-800 border border-neutral-700 text-neutral-400 rounded-full font-bold text-[11px]">
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  Fita Zerada (R$ 0,00)
                </span>
              )}
            </div>
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-neutral-900 p-4 rounded-2xl border border-neutral-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block mb-1">
                Faturamento Líquido (Fita)
              </span>
              <div className="text-xl sm:text-2xl font-black text-amber-400 font-mono">
                {formatCurrency(fitaActiveTotals.totalLiquido)}
              </div>
              <span className="text-[10px] text-neutral-500 mt-1 block">
                {fitaActiveTotals.count} {fitaActiveTotals.count === 1 ? 'venda registrada' : 'vendas registradas'}
              </span>
            </div>

            <div className="bg-neutral-900 p-4 rounded-2xl border border-neutral-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block mb-1">
                Dinheiro em Caixa
              </span>
              <div className="text-xl sm:text-2xl font-black text-emerald-400 font-mono">
                {formatCurrency(fitaActiveTotals.totalDinheiro)}
              </div>
              <span className="text-[10px] text-neutral-500 mt-1 block">
                Em espécie (fita ativa)
              </span>
            </div>

            <div className="bg-neutral-900 p-4 rounded-2xl border border-neutral-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block mb-1">
                PIX & Cartões
              </span>
              <div className="text-xl sm:text-2xl font-black text-sky-400 font-mono">
                {formatCurrency(fitaActiveTotals.totalPix + fitaActiveTotals.totalCartao)}
              </div>
              <span className="text-[10px] text-neutral-500 mt-1 block">
                PIX: {formatCurrency(fitaActiveTotals.totalPix)} | Cartão: {formatCurrency(fitaActiveTotals.totalCartao)}
              </span>
            </div>

            <div className="bg-neutral-900 p-4 rounded-2xl border border-red-950/80 flex flex-col justify-between">
              <div className="flex justify-between items-start">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                  Ação de Fechamento
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-red-950/60 border border-red-800/60 text-red-400 font-bold">
                  Final do Mês
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleOpenZerarModal('total')}
                className="w-full mt-2 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white px-3 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-1.5 shadow-lg shadow-red-950/50 cursor-pointer active:scale-95"
              >
                <Trash2 className="w-4 h-4 text-white" /> Zerar Fita de Caixa
              </button>
            </div>
          </div>

          {/* Main Content Box with Toolbar and Table */}
          <div className="bg-neutral-900 p-4 rounded-2xl border border-neutral-800 space-y-4 shadow-lg">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
              <div>
                <h3 className="text-xs font-black uppercase text-white flex items-center gap-2">
                  {fitaViewMode === 'ativas' ? (
                    <>
                      <FileText className="w-4 h-4 text-amber-400" />
                      Fita Detalhada de Caixa / Vendas do Período
                    </>
                  ) : (
                    <>
                      <Archive className="w-4 h-4 text-neutral-400" />
                      Histórico de Fitas Zeradas e Vendas Arquivadas
                    </>
                  )}
                </h3>
                <p className="text-xs text-neutral-400">
                  {fitaViewMode === 'ativas'
                    ? 'Transações ativas registradas neste ciclo de caixa. Ao zerar no fim do mês, as vendas são arquivadas.'
                    : 'Vendas arquivadas de fechamentos passados. Você pode consultar ou restaurar se necessário.'}
                </p>
              </div>

              <div className="flex gap-2 flex-wrap w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handlePrintFita}
                  className="flex-1 sm:flex-none bg-neutral-800 hover:bg-neutral-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border border-neutral-700 cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-amber-400" /> Exportar / Imprimir Fita
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenZerarModal('total')}
                  className="flex-1 sm:flex-none bg-red-600 hover:bg-red-500 text-white px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-1.5 shadow-lg shadow-red-950/40 cursor-pointer active:scale-95"
                  title="Zerar fita de caixa no final do mês"
                >
                  <Trash2 className="w-4 h-4 text-white" /> Zerar Fita (Final do Mês)
                </button>
              </div>
            </div>

            {/* Filter Controls */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={fitaSearch}
                  onChange={(e) => setFitaSearch(e.target.value)}
                  placeholder="Buscar por cliente, pedido # ou origem..."
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                />
              </div>

              <select
                value={fitaPaymentFilter}
                onChange={(e) => setFitaPaymentFilter(e.target.value)}
                className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none"
              >
                <option value="todos">Todos os Métodos de Pagamento</option>
                <option value="PIX">⚡ PIX</option>
                <option value="Cartão de Crédito">💳 Cartão de Crédito</option>
                <option value="Cartão de Débito">💳 Cartão de Débito</option>
                <option value="Dinheiro">💵 Dinheiro (Espécie)</option>
              </select>

              <div className="flex items-center justify-end text-xs text-neutral-400">
                Mostrando <strong className="text-white mx-1">{filteredFitaOrders.length}</strong> de {displayedFitaOrders.length} registros
              </div>
            </div>
          </div>

          {/* Empty State Banner if Fita is Zerada and viewing active orders */}
          {fitaViewMode === 'ativas' && activeFitaOrders.length === 0 && (
            <div className="bg-gradient-to-b from-neutral-900 to-neutral-950 border border-neutral-800 p-8 rounded-3xl text-center space-y-3 shadow-xl">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                <Sparkles className="w-7 h-7" />
              </div>
              <h4 className="text-base font-black uppercase text-white tracking-wide">
                Fita de Caixa Zerada (R$ 0,00)
              </h4>
              <p className="text-xs text-neutral-400 max-w-md mx-auto leading-relaxed">
                A fita de caixa está limpa e pronta para registrar as novas vendas. Todas as vendas anteriores estão guardadas com segurança no Histórico de Fitas Zeradas.
              </p>
              {archivedFitaOrders.length > 0 && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setFitaViewMode('arquivadas')}
                    className="inline-flex items-center gap-2 bg-neutral-800 hover:bg-neutral-700 text-amber-400 border border-neutral-700 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer"
                  >
                    <Archive className="w-4 h-4" /> Consultar {archivedFitaOrders.length} vendas arquivadas
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Orders Table */}
          {(fitaViewMode === 'arquivadas' || activeFitaOrders.length > 0) && (
            <div className="overflow-x-auto bg-neutral-900 rounded-2xl border border-neutral-800 shadow-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-800 text-neutral-400 font-bold uppercase bg-neutral-950">
                    <th className="p-3">Nº</th>
                    <th className="p-3">Data/Hora</th>
                    <th className="p-3">Origem</th>
                    <th className="p-3">Cliente</th>
                    <th className="p-3">Forma de Pagamento</th>
                    <th className="p-3 text-right">Valor Líquido</th>
                    <th className="p-3 text-center">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/80">
                  {filteredFitaOrders.map((o) => {
                    const isCanceled = o.status === 'Cancelado';
                    const isArchived = o.status === 'Arquivado';
                    return (
                      <tr key={o.id} className={`hover:bg-neutral-950/60 transition ${isCanceled ? 'bg-red-950/10' : ''}`}>
                        <td className="p-3">
                          <div className="font-mono font-bold">#{padOrderId(o.id)}</div>
                          {o.protocol && <div className="text-[10px] text-neutral-500 font-mono mt-0.5">{o.protocol}</div>}
                          {isArchived ? (
                            <span className="text-[9px] text-neutral-400 bg-neutral-800 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider mt-0.5 inline-block">
                              Arquivado
                            </span>
                          ) : (
                            o.paid && <div className="text-[9px] text-emerald-500 font-bold uppercase tracking-wider mt-0.5">Pago</div>
                          )}
                        </td>
                        <td className="p-3 text-neutral-400">{o.dateTime}</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 bg-neutral-800 text-neutral-200 rounded text-[10px]">
                            {o.origin}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="font-bold text-white">{o.clientName}</div>
                          {isCanceled && (
                            <div className="text-[10px] text-red-400 font-semibold mt-0.5">
                              ⚠️ {o.obs || 'Cancelado pelo operador'}
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-neutral-300">
                          {isCanceled ? (
                            <span className="px-2 py-0.5 bg-red-950 text-red-400 border border-red-800 rounded font-bold text-[10px]">
                              CANCELADO
                            </span>
                          ) : (
                            o.paymentMethod
                          )}
                        </td>
                        <td className="p-3 text-right font-bold">
                          {isCanceled ? (
                            <div>
                              <span className="line-through text-neutral-500 text-[11px] block">{formatCurrency(o.total)}</span>
                              <span className="text-red-400 text-xs font-black">R$ 0,00</span>
                            </div>
                          ) : (
                            <span className="text-amber-400">{formatCurrency(o.total)}</span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          {isArchived ? (
                            <button
                              type="button"
                              onClick={() => handleRestaurarPedido(o)}
                              title="Restaurar venda para a fita ativa"
                              className="bg-neutral-800 hover:bg-neutral-700 text-amber-400 font-bold px-2 py-1 rounded text-[10px] uppercase transition inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" /> Restaurar
                            </button>
                          ) : (
                            !isCanceled && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOrderToEstornar(o);
                                  setEstornarModalOpen(true);
                                }}
                                className="bg-red-900/40 hover:bg-red-800/60 text-red-400 font-bold px-2 py-1 rounded text-[10px] uppercase transition cursor-pointer"
                              >
                                Estornar/Cancelar
                              </button>
                            )
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {filteredFitaOrders.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-neutral-500">
                        Nenhuma venda registrada com esses filtros.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: ACERTO DE CONTAS MENSAL */}
      {activeTab === 'entregasReport' && (
        <EntregasReport 
          orders={orders} 
          entregadores={entregadores || []} 
          onUpdateOrders={onUpdateOrders!} 
        />
      )}

      {activeTab === 'acerto' && (
        <div className="space-y-6">
          <div className="bg-neutral-900 border border-neutral-800 p-6 rounded-2xl shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-neutral-800 pb-4">
              <div>
                <h3 className="text-sm font-black uppercase text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-amber-400" /> Acerto de Contas e Fechamento Mensal
                </h3>
                <p className="text-xs text-neutral-400 mt-1">
                  Relatório oficial de conciliação financeira do estabelecimento. Exclusivo para o Administrador Master.
                </p>
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto">
                <div>
                  <label className="text-[10px] font-bold text-neutral-400 uppercase block mb-1">
                    Selecione o Mês / Ano:
                  </label>
                  <input
                    type="month"
                    value={acertoMonth}
                    onChange={(e) => setAcertoMonth(e.target.value)}
                    className="bg-neutral-950 border border-neutral-800 text-white text-xs rounded-xl px-3 py-2 font-bold focus:outline-none focus:border-amber-500"
                  />
                </div>

                <button
                  onClick={handlePrintAcerto}
                  className="mt-4 sm:mt-0 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-black font-black text-xs uppercase px-5 py-2.5 rounded-xl shadow-lg flex items-center gap-2 transition"
                >
                  <Printer className="w-4 h-4" /> Imprimir / Exportar PDF
                </button>
                <button
                  onClick={() => handleOpenZerarModal()}
                  className="mt-4 sm:mt-0 bg-red-600 hover:bg-red-700 text-white font-black text-xs uppercase px-5 py-2.5 rounded-xl shadow-lg flex items-center gap-2 transition"
                >
                  <Trash2 className="w-4 h-4" /> Zerar Mês (Acerto)
                </button>

              </div>
            </div>

            {/* Calculations for selected month */}
            {(() => {
              const [yearStr, monthStr] = acertoMonth.split('-');
              const monthOrders = orders.filter((o) => {
                if (o.status === 'Arquivado') return false;
                if (!o.dateTime) return true;
                const parts = o.dateTime.split('/');
                if (parts.length >= 3) {
                  const orderMonth = parts[1];
                  const orderYear = parts[2].split(' ')[0];
                  return orderMonth === monthStr && orderYear === yearStr;
                }
                return true;
              });

              const finishedMonth = monthOrders.filter((o) => o.status === 'Finalizado');
              const canceledMonth = monthOrders.filter((o) => o.status === 'Cancelado');
              const monthRevenue = finishedMonth.reduce((acc, o) => acc + o.total, 0);

              const pTotals: Record<string, number> = {
                PIX: 0,
                'Cartão de Crédito': 0,
                'Cartão de Débito': 0,
                Dinheiro: 0,
              };
              finishedMonth.forEach((o) => {
                pTotals[o.paymentMethod] = (pTotals[o.paymentMethod] || 0) + o.total;
              });

              return (
                <div className="space-y-6 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800">
                      <span className="text-[10px] font-bold text-neutral-400 uppercase block">Faturamento Líquido</span>
                      <span className="text-2xl font-black text-emerald-400 block mt-1">{formatCurrency(monthRevenue)}</span>
                      <span className="text-[10px] text-neutral-500 font-semibold">{finishedMonth.length} pedidos pagos</span>
                    </div>

                    <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800">
                      <span className="text-[10px] font-bold text-neutral-400 uppercase block">Total PIX</span>
                      <span className="text-xl font-black text-amber-400 block mt-1">{formatCurrency(pTotals['PIX'])}</span>
                    </div>

                    <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800">
                      <span className="text-[10px] font-bold text-neutral-400 uppercase block">Total Cartões</span>
                      <span className="text-xl font-black text-blue-400 block mt-1">
                        {formatCurrency(pTotals['Cartão de Crédito'] + pTotals['Cartão de Débito'])}
                      </span>
                    </div>

                    <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800">
                      <span className="text-[10px] font-bold text-neutral-400 uppercase block">Total Dinheiro</span>
                      <span className="text-xl font-black text-emerald-300 block mt-1">{formatCurrency(pTotals['Dinheiro'])}</span>
                    </div>
                  </div>

                  {/* Canceled Orders Audit Log */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase text-red-400 flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4" /> Auditoria de Pedidos Cancelados no Mês ({canceledMonth.length})
                    </h4>
                    {canceledMonth.length === 0 ? (
                      <p className="text-xs text-neutral-500 italic bg-neutral-950 p-4 rounded-xl border border-neutral-800">
                        Nenhum pedido cancelado registrado no período selecionado.
                      </p>
                    ) : (
                      <div className="overflow-x-auto bg-neutral-950 rounded-xl border border-neutral-800">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-neutral-800 text-neutral-400 font-bold uppercase bg-neutral-900/50">
                              <th className="p-3">Nº</th>
                              <th className="p-3">Data/Hora</th>
                              <th className="p-3">Cliente</th>
                              <th className="p-3">Motivo da Observação</th>
                              <th className="p-3 text-right">Valor Desconsiderado</th>
                              <th className="p-3 text-center">Ações</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-800/60">
                            {canceledMonth.map((co) => (
                              <tr key={co.id} className="hover:bg-neutral-900/40">
                                <td className="p-3 font-mono font-bold">#{padOrderId(co.id)}</td>
                                <td className="p-3 text-neutral-400">{co.dateTime}</td>
                                <td className="p-3 font-bold text-white">{co.clientName}</td>
                                <td className="p-3 text-red-400 font-semibold">{co.obs || 'Sem motivo informado'}</td>
                                <td className="p-3 text-right font-bold text-neutral-500 line-through">
                                  {formatCurrency(co.total)}
                                </td>
                                <td className="p-3 text-center">
                                  <button
                                    onClick={() => setViewingOrder(co)}
                                    className="bg-neutral-800 hover:bg-neutral-700 text-sky-400 font-bold px-2 py-1.5 rounded text-[10px] uppercase transition flex items-center justify-center gap-1 mx-auto"
                                  >
                                    <Eye className="w-3.5 h-3.5" /> Ver
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* TAB 6: CONFIGURAÇÕES & MESAS */}
      {activeTab === 'settings' && (
        <div className="bg-neutral-900 border border-neutral-800 p-6 rounded-2xl shadow-lg space-y-6">
          <h3 className="text-sm font-black uppercase text-white border-b border-neutral-800 pb-3 flex items-center gap-2">
            <Settings className="w-5 h-5 text-red-500" /> Parametrizações do Estabelecimento
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section className="space-y-3 bg-neutral-950 p-4 rounded-xl border border-neutral-800">
              <h4 className="font-bold text-white">WhatsApp Business</h4>
              <p className="text-sm text-neutral-300">Sem a API da Meta, o Balcão precisa tocar em Enviar no WhatsApp. Verifique a conexão sem enviar mensagens.</p>
              <button disabled={checkingWhatsApp} onClick={checkWhatsApp} className="rounded-lg bg-emerald-400 px-4 py-2 font-bold text-black">{checkingWhatsApp?'Verificando…':'Verificar conexão'}</button>
              <p role="status" className="text-sm text-amber-300">{whatsAppStatus}</p>
            </section>
            {/* Store Status Control Box */}
            <div className="space-y-3 bg-neutral-950 p-4 rounded-xl border border-neutral-800">
              <h4 className="text-xs font-bold text-white uppercase flex items-center gap-2">
                <Settings className="w-4 h-4 text-red-500" /> Status do Recebimento de Pedidos Online
              </h4>
              <p className="text-xs text-neutral-400">
                Alterne o status da loja. Quando definido como <strong className="text-red-400">Pedidos Encerrados</strong>, qualquer clique em produtos do cardápio digital exibirá o alerta automático de expediente finalizado.
              </p>
              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={onToggleStoreOpen}
                  className={`px-4 sm:px-5 py-3 rounded-2xl font-bold text-xs sm:text-sm tracking-wide transition-all flex items-center justify-center gap-3 shadow-lg w-full sm:w-auto cursor-pointer ${
                    isStoreOpen
                      ? 'bg-[#10b981] hover:bg-[#059669] text-white shadow-emerald-900/20'
                      : 'bg-neutral-800 hover:bg-neutral-700 text-white shadow-black/20'
                  }`}
                >
                  <div className={`w-8 h-4 rounded-full p-0.5 flex transition-colors ${isStoreOpen ? 'bg-[#059669]' : 'bg-neutral-600'}`}>
                    <div className={`w-3 h-3 rounded-full bg-white transform transition-transform ${isStoreOpen ? 'translate-x-4' : 'translate-x-0'}`} />
                  </div>
                  <span>{isStoreOpen ? 'LOJA ABERTA (RECEBENDO PEDIDOS)' : 'PEDIDOS ENCERRADOS'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenZerarModal('total')}
                  className="bg-red-600 hover:bg-red-700 text-white font-black text-xs uppercase px-5 py-3 rounded-2xl shadow-lg flex items-center justify-center gap-2 transition w-full sm:w-auto cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" /> Zerar Mês (Acerto)
                </button>
              </div>
            </div>

            <div className="space-y-3 bg-neutral-950 p-4 rounded-xl border border-neutral-800">
              <h4 className="text-xs font-bold text-white uppercase flex items-center gap-2">
                <Armchair className="w-4 h-4 text-amber-400" /> Número Total de Mesas Cadastradas
              </h4>
              <p className="text-xs text-neutral-400">
                Ajuste a quantidade de mesas físicas disponíveis no salão do restaurante.
              </p>
              <div className="flex items-center gap-3 pt-2">
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={tables.length}
                  onChange={(e) =>
                    onUpdateTablesCount(Math.max(1, Number(e.target.value)))
                  }
                  className="w-24 bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none text-center font-bold text-sm"
                />
                <span className="text-xs text-neutral-400">Mesas no Salão</span>
              </div>
            </div>

            <div className="space-y-2 bg-neutral-950 p-4 rounded-xl border border-neutral-800 md:col-span-2">
              <h4 className="text-sm font-bold text-white">Pix Copia e Cola</h4>
              <p className="text-xs text-neutral-300">O aceite gera um Pix com o total da comanda, incluindo adicionais e entrega. Confira o valor recebido na conta antes de marcar como pago.</p>
              <p className="text-xs text-neutral-400">{pixConfig?.nome} {pixConfig?.chave} · A via fica em Meus Pedidos. O envio pelo WhatsApp exige autorização do cliente e configuração da conta Business no servidor.</p>
            </div>

            {/* Links de Acesso Separados */}
            <div className="space-y-3 bg-neutral-950 p-4 rounded-xl border border-neutral-800 text-xs">
              <h4 className="text-xs font-bold text-white uppercase flex items-center gap-2">
                <Link2 className="w-4 h-4 text-amber-400" /> Links de Acesso Separados
              </h4>
              <p className="text-[11px] text-neutral-400">
                Envie apenas o link do cardápio para os clientes. Utilize o link do painel exclusivamente para login e gestão da equipe.
              </p>
              <div className="space-y-2.5 pt-1">
                <div className="bg-neutral-900 border border-neutral-800 p-2.5 rounded-lg flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase text-emerald-400 block">
                      Cardápio Público (Clientes)
                    </span>
                    <span className="text-[11px] font-mono text-neutral-300 truncate block">
                      {typeof window !== 'undefined' ? `${publicOrigin}/cardapio/` : '/cardapio/'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyAccessLink('menu')}
                      className="bg-neutral-800 hover:bg-neutral-700 text-white px-2.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition"
                    >
                      <Copy className="w-3 h-3" />
                      {copiedLinkType === 'menu' ? 'Copiado!' : 'Copiar'}
                    </button>
                    <a
                      href="/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-neutral-800 hover:bg-neutral-700 text-amber-400 p-1.5 rounded-lg transition"
                      title="Abrir Cardápio em nova aba"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                <div className="bg-neutral-900 border border-neutral-800 p-2.5 rounded-lg flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase text-red-400 block">
                      Painel de Gestão & Login (Equipe)
                    </span>
                    <span className="text-[11px] font-mono text-neutral-300 truncate block">
                      {typeof window !== 'undefined' ? `${publicOrigin}/painel/` : '/painel/'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyAccessLink('panel')}
                    className="bg-neutral-800 hover:bg-neutral-700 text-white px-2.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedLinkType === 'panel' ? 'Copiado!' : 'Copiar'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Painel Completo de Configuração & Pareamento de Impressoras */}
          <div className="pt-4 border-t border-neutral-800">
            <PrinterConfigPanel />
          </div>
        </div>
      )}


      {viewingOrder && (
        <ViewOrderModal order={viewingOrder} onClose={() => setViewingOrder(null)} />
      )}
      {/* Product Add/Edit Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 no-print">
          <div className="bg-neutral-900 border border-neutral-800 w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
              <h3 className="text-sm font-black uppercase text-white">
                {editingProduct.id ? 'Editar Produto' : 'Cadastrar Novo Produto'}
              </h3>
              <button
                onClick={() => setProductModalOpen(false)}
                className="text-neutral-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProductSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
                  Nome do Produto *
                </label>
                <input
                  type="text"
                  value={editingProduct.name || ''}
                  onChange={(e) =>
                    setEditingProduct((prev) => ({
                      ...prev,
                      name: e.target.value,
                    }))
                  }
                  required
                  placeholder="Ex: Me Gusta Bacon Duplo"
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-red-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
                    Categoria *
                  </label>
                  <select
                    value={editingProduct.category}
                    onChange={(e) =>
                      setEditingProduct((prev) => ({
                        ...prev,
                        category: e.target.value,
                      }))
                    }
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-white focus:outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
                    Preço (R$) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingProduct.price || ''}
                    onChange={(e) =>
                      setEditingProduct((prev) => ({
                        ...prev,
                        price: parseFloat(e.target.value) || 0,
                      }))
                    }
                    required
                    placeholder="28.50"
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Configuração Especial de Combo (Batata + Bebida) */}
              <div className="bg-[#161616] border border-neutral-800 p-4 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black uppercase text-white flex items-center gap-2 cursor-pointer select-none">
                    <span className="text-base">🍟</span>
                    <span>Configuração de Combo (Batata + Bebida)</span>
                  </label>
                  <input
                    type="checkbox"
                    checked={isComboProduct(editingProduct)}
                    onChange={(e) =>
                      setEditingProduct((prev) => ({
                        ...prev,
                        isCombo: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
                  />
                </div>

                {isComboProduct(editingProduct) && (
                  <div className="bg-amber-950/30 border border-amber-500/50 p-3.5 rounded-xl space-y-2.5 text-xs animate-in fade-in duration-200">
                    <div className="flex items-center gap-2 text-emerald-400 font-bold">
                      <span className="text-base shrink-0">✓</span>
                      <span>Item <strong>Batata Frita</strong>: Incluso automaticamente no pedido do combo</span>
                    </div>

                    <DrinkEditor product={editingProduct} products={products}
                      onChange={comboDrinkOptions=>setEditingProduct(prev=>({...prev,comboDrinkOptions}))}/>
                  </div>
                )}
              </div>

              {/* Sub-categoria se a categoria possuir sub-categorias */}
              {(() => {
                const currentCat = categories.find((c) => c.name === editingProduct.category);
                if (currentCat?.subcategories && currentCat.subcategories.length > 0) {
                  return (
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-emerald-400 mb-1">
                        Sub-categoria (Opcional)
                      </label>
                      <select
                        value={editingProduct.subcategory || ''}
                        onChange={(e) =>
                          setEditingProduct((prev) => ({
                            ...prev,
                            subcategory: e.target.value,
                          }))
                        }
                        className="w-full bg-neutral-950 border border-emerald-900/50 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500 text-sm font-medium"
                      >
                        <option value="">Sem sub-categoria específica</option>
                        {currentCat.subcategories.map((sub, sIdx) => (
                          <option key={sIdx} value={sub}>
                            {sub}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }
                return null;
              })()}

              <div>
                <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
                  Descrição do Produto
                </label>
                <textarea
                  value={editingProduct.description || ''}
                  onChange={(e) =>
                    setEditingProduct((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  rows={2}
                  placeholder="Ingredientes e detalhes do prato..."
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-1.5 text-white focus:outline-none"
                />
              </div>

              {/* Image Input: URL or File Upload */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold uppercase text-neutral-400">
                  Imagem do Produto
                </label>
                <input
                  type="text"
                  value={editingProduct.image || ''}
                  onChange={(e) =>
                    setEditingProduct((prev) => ({
                      ...prev,
                      image: e.target.value,
                    }))
                  }
                  placeholder="Cole a URL da imagem..."
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-1.5 text-white focus:outline-none mb-1"
                />

                <div className="flex items-center gap-2">
                  <label className="bg-neutral-800 hover:bg-neutral-700 text-neutral-200 px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition flex items-center gap-1 border border-neutral-700">
                    <Upload className="w-3.5 h-3.5" /> Enviar Arquivo Local
                    <input
                      type="file"
                      accept="image/*" disabled={processingImage}
                      onChange={handleProductImageFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
                    Status no Cardápio
                  </label>
                  <select
                    value={editingProduct.status}
                    onChange={(e) =>
                      setEditingProduct((prev) => ({
                        ...prev,
                        status: e.target.value as 'Disponível' | 'Indisponível',
                      }))
                    }
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-white focus:outline-none"
                  >
                    <option value="Disponível">🟢 Disponível</option>
                    <option value="Indisponível">🔴 Indisponível</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
                    Destaque
                  </label>
                  <select
                    value={editingProduct.highlight}
                    onChange={(e) =>
                      setEditingProduct((prev) => ({
                        ...prev,
                        highlight: e.target.value as 'Sim' | 'Não',
                      }))
                    }
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-white focus:outline-none"
                  >
                    <option value="Sim">⭐ Sim</option>
                    <option value="Não">Não</option>
                  </select>
                </div>
              </div>

              {/* Adicionais Section */}
              <div className="pt-2 border-t border-neutral-800">
                <div className="flex justify-between items-center mb-2">
                  <label className="block text-[10px] font-bold uppercase text-neutral-400">
                    Adicionais do Produto
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProduct(prev => ({
                        ...prev,
                        addons: [...(prev.addons || []), { id: Date.now().toString(), name: '', price: 0 }]
                      }));
                    }}
                    className="text-[10px] bg-neutral-800 hover:bg-neutral-700 text-white px-2 py-1 rounded flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Novo
                  </button>
                </div>
                
                {editingProduct.addons && editingProduct.addons.length > 0 ? (
                  <div className="space-y-2 max-h-32 overflow-y-auto pr-1">
                    {editingProduct.addons.map((addon, index) => (
                      <div key={addon.id} className="flex gap-2 items-center bg-neutral-950 p-2 rounded-lg border border-neutral-800">
                        <input
                          type="text"
                          placeholder="Ex: Bacon"
                          value={addon.name}
                          onChange={(e) => {
                            const newAddons = [...(editingProduct.addons || [])];
                            newAddons[index].name = e.target.value;
                            setEditingProduct(prev => ({ ...prev, addons: newAddons }));
                          }}
                          className="flex-grow bg-transparent text-xs text-white focus:outline-none"
                        />
                        <span className="text-neutral-500 text-xs">R$</span>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="0.00"
                          value={addon.price || ''}
                          onChange={(e) => {
                            const newAddons = [...(editingProduct.addons || [])];
                            newAddons[index].price = parseFloat(e.target.value) || 0;
                            setEditingProduct(prev => ({ ...prev, addons: newAddons }));
                          }}
                          className="w-16 bg-transparent text-xs text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const newAddons = editingProduct.addons?.filter((_, i) => i !== index);
                            setEditingProduct(prev => ({ ...prev, addons: newAddons }));
                          }}
                          className="text-red-500 hover:text-red-400 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[10px] text-neutral-500 italic text-center py-2 bg-neutral-950/50 rounded-lg">
                    Nenhum adicional cadastrado.
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="w-1/2 bg-neutral-800 text-neutral-300 py-2.5 rounded-lg font-bold hover:bg-neutral-700 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit" disabled={savingProduct||processingImage}
                  className="w-1/2 bg-red-600 hover:bg-red-700 text-white py-2.5 rounded-lg font-bold transition"
                >
                  {savingProduct?'Salvando…':'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Category Add/Edit Modal */}
      {categoryModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 z-50 no-print">
          <div className="bg-[#141414] border border-[#2b2b2b] w-full max-w-xl rounded-3xl p-6 sm:p-7 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-neutral-800 pb-4">
              <div>
                <h3 className="text-base sm:text-lg font-black uppercase tracking-tight text-white italic">
                  {editingCategory.id ? 'Editar Categoria & Sub-categorias' : 'Cadastrar Nova Categoria'}
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Defina o nome da categoria, suas sub-divisões e opcionais.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCategoryModalOpen(false)}
                className="text-neutral-400 hover:text-white p-2 rounded-xl bg-neutral-900 border border-neutral-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCategorySubmit} className="space-y-6">
              {/* Category Name */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-neutral-300 mb-2">
                  Nome da Categoria Principal *
                </label>
                <input
                  type="text"
                  value={editingCategory.name || ''}
                  onChange={(e) =>
                    setEditingCategory((prev) => ({
                      ...prev,
                      name: e.target.value,
                    }))
                  }
                  required
                  placeholder="Ex: 🍔 Hambúrgueres Artesanais"
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-2xl px-4 py-3.5 text-white font-bold text-base focus:outline-none focus:border-red-500 shadow-inner"
                />
              </div>

              {/* Sub-categorias Section (LARGE & PROMINENT) */}
              <div className="bg-neutral-950/70 p-4 sm:p-5 rounded-2xl border border-neutral-800/80 space-y-3">
                <div className="flex justify-between items-center">
                  <div>
                    <label className="block text-xs font-black uppercase tracking-wider text-emerald-400">
                      Sub-categorias / Variações
                    </label>
                    <p className="text-[11px] text-neutral-400">
                      Ex: Artesanal, Smash, Tradicional, Porções, Latas, 1L, etc.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCategory((prev) => ({
                        ...prev,
                        subcategories: [...(prev.subcategories || []), ''],
                      }));
                    }}
                    className="text-xs font-bold bg-emerald-950/80 hover:bg-emerald-900 text-emerald-400 border border-emerald-800/60 px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Adicionar Sub-categoria
                  </button>
                </div>

                {editingCategory.subcategories && editingCategory.subcategories.length > 0 ? (
                  <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                    {editingCategory.subcategories.map((sub, index) => (
                      <div
                        key={index}
                        className="flex gap-2 items-center bg-[#181818] p-2.5 sm:p-3 rounded-xl border border-neutral-800"
                      >
                        <input
                          type="text"
                          placeholder="Nome da sub-categoria (Ex: Smash Burger)"
                          value={sub}
                          onChange={(e) => {
                            const newSubs = [...(editingCategory.subcategories || [])];
                            newSubs[index] = e.target.value;
                            setEditingCategory((prev) => ({ ...prev, subcategories: newSubs }));
                          }}
                          className="flex-grow bg-transparent text-sm font-bold text-white focus:outline-none px-2"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const newSubs = editingCategory.subcategories?.filter((_, i) => i !== index);
                            setEditingCategory((prev) => ({ ...prev, subcategories: newSubs }));
                          }}
                          className="text-red-400 hover:text-red-300 p-2 hover:bg-red-950/50 rounded-xl transition cursor-pointer"
                          title="Remover sub-categoria"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-neutral-500 italic text-center py-4 bg-neutral-900/50 rounded-xl border border-dashed border-neutral-800">
                    Nenhuma sub-categoria configurada para este grupo. Clique em "+ Adicionar Sub-categoria" para incluir.
                  </div>
                )}
              </div>

              {/* Adicionais / Opcionais Section (LARGE & PROMINENT) */}
              <div className="bg-neutral-950/70 p-4 sm:p-5 rounded-2xl border border-neutral-800/80 space-y-3">
                <div className="flex justify-between items-center">
                  <div>
                    <label className="block text-xs font-black uppercase tracking-wider text-amber-400">
                      Adicionais e Opcionais do Grupo
                    </label>
                    <p className="text-[11px] text-neutral-400">
                      Itens extras cobrados que o cliente pode adicionar ao pedido.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCategory((prev) => ({
                        ...prev,
                        addons: [
                          ...(prev.addons || []),
                          { id: Date.now().toString(), name: '', price: 0 },
                        ],
                      }));
                    }}
                    className="text-xs font-bold bg-amber-950/80 hover:bg-amber-900 text-amber-400 border border-amber-800/60 px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Adicionar Opcional
                  </button>
                </div>

                {editingCategory.addons && editingCategory.addons.length > 0 ? (
                  <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                    {editingCategory.addons.map((addon, index) => (
                      <div
                        key={addon.id}
                        className="flex gap-2 items-center bg-[#181818] p-2.5 sm:p-3 rounded-xl border border-neutral-800"
                      >
                        <input
                          type="text"
                          placeholder="Ex: Bacon Crocante, Queijo Cheddar..."
                          value={addon.name}
                          onChange={(e) => {
                            const newAddons = [...(editingCategory.addons || [])];
                            newAddons[index].name = e.target.value;
                            setEditingCategory((prev) => ({ ...prev, addons: newAddons }));
                          }}
                          className="flex-grow bg-transparent text-sm font-bold text-white focus:outline-none px-2"
                        />
                        <span className="text-neutral-500 font-bold text-xs">R$</span>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="0.00"
                          value={addon.price || ''}
                          onChange={(e) => {
                            const newAddons = [...(editingCategory.addons || [])];
                            newAddons[index].price = parseFloat(e.target.value) || 0;
                            setEditingCategory((prev) => ({ ...prev, addons: newAddons }));
                          }}
                          className="w-24 bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-1.5 text-sm font-mono font-bold text-amber-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const newAddons = editingCategory.addons?.filter((_, i) => i !== index);
                            setEditingCategory((prev) => ({ ...prev, addons: newAddons }));
                          }}
                          className="text-red-400 hover:text-red-300 p-2 hover:bg-red-950/50 rounded-xl transition cursor-pointer"
                          title="Remover opcional"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-neutral-500 italic text-center py-4 bg-neutral-900/50 rounded-xl border border-dashed border-neutral-800">
                    Nenhum opcional cadastrado. Clique em "+ Adicionar Opcional" para incluir.
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3 pt-2 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(false)}
                  className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold py-3.5 rounded-xl uppercase text-xs transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-red-600 hover:bg-red-500 text-white font-black py-3.5 rounded-xl uppercase text-xs shadow-lg shadow-red-950/50 transition cursor-pointer"
                >
                  Salvar Categoria
                </button>
              </div>
            </form>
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

      {/* Delete Product Custom Modal */}
      {deleteProductModal.isOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 no-print">
          <div className="bg-neutral-900 border border-neutral-800 w-full max-w-sm rounded-2xl p-6 shadow-2xl space-y-4">
            <h3 className="text-sm font-black uppercase text-red-500 flex items-center gap-2">
              <Trash2 className="w-5 h-5" /> Excluir Produto
            </h3>
            <p className="text-xs text-neutral-300">
              Tem certeza de que deseja excluir o produto <strong className="text-white">"{deleteProductModal.name}"</strong>?
            </p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteProductModal({ isOpen: false, id: null, name: '' })}
                className="w-1/2 bg-neutral-800 text-neutral-300 py-2 rounded-xl text-xs font-bold hover:bg-neutral-700 transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDeleteProduct}
                className="w-1/2 bg-red-600 hover:bg-red-700 text-white py-2 rounded-xl text-xs font-black uppercase transition"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Category Custom Modal */}
      {deleteCategoryModal.isOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 no-print">
          <div className="bg-neutral-900 border border-neutral-800 w-full max-w-sm rounded-2xl p-6 shadow-2xl space-y-4">
            <h3 className="text-sm font-black uppercase text-red-500 flex items-center gap-2">
              <Trash2 className="w-5 h-5" /> Excluir Categoria
            </h3>
            <p className="text-xs text-neutral-300">
              Tem certeza de que deseja excluir a categoria <strong className="text-white">"{deleteCategoryModal.name}"</strong>?
            </p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteCategoryModal({ isOpen: false, id: null, name: '' })}
                className="w-1/2 bg-neutral-800 text-neutral-300 py-2 rounded-xl text-xs font-bold hover:bg-neutral-700 transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDeleteCategory}
                className="w-1/2 bg-red-600 hover:bg-red-700 text-white py-2 rounded-xl text-xs font-black uppercase transition"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Entregador Form Modal */}
      {entregadorModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#121212] border border-[#222] w-full max-w-sm rounded-3xl p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-black uppercase text-white tracking-tight italic">
                {editingEntregador.id ? 'Editar Entregador' : 'Novo Entregador'}
              </h3>
              <button
                onClick={() => setEntregadorModalOpen(false)}
                className="text-neutral-500 hover:text-white transition"
              >
                <XCircle className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleSaveEntregadorSubmit} className="space-y-4">
              <div>
                <label className="text-[10px] font-bold text-neutral-400 uppercase block mb-1">
                  Nome Completo
                </label>
                <input
                  required
                  type="text"
                  value={editingEntregador.name || ''}
                  onChange={(e) =>
                    setEditingEntregador({ ...editingEntregador, name: e.target.value })
                  }
                  className="w-full bg-[#1a1a1a] border border-[#333] rounded-xl px-4 py-3 text-sm text-white font-medium focus:outline-none focus:border-[#fbbf24] transition-colors"
                  placeholder="Ex: Carlos Silva"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-neutral-400 uppercase block mb-1">
                  Telefone (WhatsApp)
                </label>
                <input
                  required
                  type="text"
                  value={editingEntregador.phone || ''}
                  onChange={(e) =>
                    setEditingEntregador({ ...editingEntregador, phone: e.target.value })
                  }
                  className="w-full bg-[#1a1a1a] border border-[#333] rounded-xl px-4 py-3 text-sm text-white font-medium focus:outline-none focus:border-[#fbbf24] transition-colors"
                  placeholder="Ex: 11999999999"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-neutral-400 uppercase block mb-1">
                  Usuário (Login)
                </label>
                <input
                  required
                  type="text"
                  value={editingEntregador.username || ''}
                  onChange={(e) =>
                    setEditingEntregador({ ...editingEntregador, username: e.target.value.toLowerCase().replace(/\s/g, '') })
                  }
                  className="w-full bg-[#1a1a1a] border border-[#333] rounded-xl px-4 py-3 text-sm text-white font-medium focus:outline-none focus:border-[#fbbf24] transition-colors"
                  placeholder="Ex: carlos.silva"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-neutral-400 uppercase block mb-1">
                  Senha
                </label>
                <input
                  required
                  type="text"
                  value={editingEntregador.password || ''}
                  onChange={(e) =>
                    setEditingEntregador({ ...editingEntregador, password: e.target.value })
                  }
                  className="w-full bg-[#1a1a1a] border border-[#333] rounded-xl px-4 py-3 text-sm text-white font-medium focus:outline-none focus:border-[#fbbf24] transition-colors"
                  placeholder="Digite uma senha"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full bg-[#fbbf24] hover:bg-[#f59e0b] text-neutral-900 py-3 rounded-xl font-black uppercase tracking-wider text-sm transition-all"
                >
                  Salvar Entregador
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Entregador Modal */}
      {deleteEntregadorModal.isOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-neutral-900 border border-red-900/30 w-full max-w-sm rounded-2xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-black text-red-500 uppercase tracking-tight flex items-center gap-2">
              <ShieldAlert className="w-5 h-5" /> Confirmar Exclusão
            </h3>
            <p className="text-xs text-neutral-300">
              Tem certeza de que deseja excluir o entregador <strong className="text-white">"{deleteEntregadorModal.name}"</strong>?
            </p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteEntregadorModal({ isOpen: false, id: null, name: '' })}
                className="w-1/2 bg-neutral-800 text-neutral-300 py-2 rounded-xl text-xs font-bold hover:bg-neutral-700 transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDeleteEntregador}
                className="w-1/2 bg-red-600 hover:bg-red-700 text-white py-2 rounded-xl text-xs font-black uppercase transition"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}


      {/* Modal Estornar */}
      {estornarModalOpen && orderToEstornar && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#121212] border border-[#333] rounded-3xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="bg-red-950/30 p-6 border-b border-red-900/30 flex justify-between items-center">
              <div>
                <h3 className="text-lg font-black text-white uppercase italic tracking-tight flex items-center gap-2">
                  <XCircle className="w-5 h-5 text-red-500" /> Estornar / Cancelar Baixa
                </h3>
                <p className="text-xs text-neutral-400 mt-1">Pedido #{padOrderId(orderToEstornar.id)}</p>
              </div>
              <button onClick={() => setEstornarModalOpen(false)} className="text-neutral-500 hover:text-white transition">
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <form onSubmit={handleEstornar} className="p-6 space-y-5">
              <div>
                <label className="block text-xs font-bold text-neutral-400 mb-2 uppercase">Motivo do Estorno / Observação</label>
                <textarea
                  value={estornarReason}
                  onChange={e => setEstornarReason(e.target.value)}
                  className="w-full bg-black border border-neutral-800 rounded-xl p-3 text-white focus:border-red-500 focus:outline-none min-h-[100px] text-sm"
                  placeholder="Descreva por que esta venda está sendo cancelada/estornada..."
                  required
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setEstornarModalOpen(false)} className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white font-bold py-3 rounded-xl uppercase text-xs transition">
                  Cancelar
                </button>
                <button type="submit" className="flex-1 bg-red-600 hover:bg-red-500 text-white font-bold py-3 rounded-xl uppercase text-xs shadow-lg shadow-red-900/20 transition flex items-center justify-center gap-2">
                  <CheckCircle2 className="w-4 h-4" /> Confirmar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Zerar Fita de Caixa */}
      {zerarModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-[#121212] border border-red-900/50 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="bg-red-950/40 p-5 sm:p-6 border-b border-red-900/40 flex justify-between items-center">
              <div>
                <h3 className="text-lg font-black text-white uppercase italic tracking-tight flex items-center gap-2">
                  <Trash2 className="w-5 h-5 text-red-500" /> Zerar Fita de Caixa
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">Fechamento e arquivamento para reiniciar a fita</p>
              </div>
              <button
                type="button"
                onClick={() => setZerarModalOpen(false)}
                className="text-neutral-500 hover:text-white p-1.5 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleZerarMes} className="p-5 sm:p-6 space-y-4">
              {/* Scope Selection */}
              <div>
                <label className="block text-xs font-bold text-neutral-300 uppercase tracking-wider mb-2">
                  Opção de Zeramento
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setZerarScope('total')}
                    className={`py-3 px-3 rounded-xl text-xs font-bold border transition cursor-pointer flex flex-col items-center justify-center gap-1 ${
                      zerarScope === 'total'
                        ? 'bg-red-600 text-white border-red-500 shadow-md shadow-red-950/50'
                        : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                    }`}
                  >
                    <span className="font-black">⚡ Zerar Fita Total</span>
                    <span className="text-[10px] opacity-80 font-normal">Todo o acumulado</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setZerarScope('meses')}
                    className={`py-3 px-3 rounded-xl text-xs font-bold border transition cursor-pointer flex flex-col items-center justify-center gap-1 ${
                      zerarScope === 'meses'
                        ? 'bg-red-600 text-white border-red-500 shadow-md shadow-red-950/50'
                        : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                    }`}
                  >
                    <span className="font-black">📅 Selecionar Meses</span>
                    <span className="text-[10px] opacity-80 font-normal">Meses específicos</span>
                  </button>
                </div>
              </div>

              {zerarScope === 'meses' && (
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-bold text-neutral-400 uppercase">
                      Escolha os meses para arquivar/zerar:
                    </label>
                    {availableMonthsForZerar.length > 0 && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedMonthsToZerar(availableMonthsForZerar.map(m => m.key))}
                          className="text-[10px] text-amber-400 hover:underline font-bold"
                        >
                          Marcar Todos
                        </button>
                        <span className="text-neutral-600 text-[10px]">•</span>
                        <button
                          type="button"
                          onClick={() => setSelectedMonthsToZerar([])}
                          className="text-[10px] text-neutral-400 hover:underline font-bold"
                        >
                          Desmarcar
                        </button>
                      </div>
                    )}
                  </div>

                  {availableMonthsForZerar.length > 0 ? (
                    <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 border border-neutral-800/80 rounded-xl p-2 bg-neutral-950">
                      {availableMonthsForZerar.map((item) => {
                        const isSelected = selectedMonthsToZerar.includes(item.key);
                        return (
                          <div
                            key={item.key}
                            onClick={() => {
                              setSelectedMonthsToZerar((prev) =>
                                isSelected ? prev.filter((k) => k !== item.key) : [...prev, item.key]
                              );
                            }}
                            className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer transition text-xs ${
                              isSelected
                                ? 'bg-red-950/40 border-red-800/80 text-white'
                                : 'bg-neutral-900 border-neutral-800/60 text-neutral-400 hover:border-neutral-700'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => {}} // Handled by parent div onClick
                                className="w-4 h-4 text-red-600 rounded bg-neutral-950 border-neutral-700 pointer-events-none"
                              />
                              <span className="font-bold">{item.label}</span>
                            </div>
                            <div className="text-right">
                              <span className="text-amber-400 font-mono font-bold block">{formatCurrency(item.total)}</span>
                              <span className="text-[10px] text-neutral-500 font-mono">{item.count} {item.count === 1 ? 'pedido' : 'pedidos'}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-xl text-xs text-neutral-400 text-center">
                      Nenhum mês histórico registrado na fita. Você pode escolher um mês manualmente abaixo:
                    </div>
                  )}

                  {/* Manual fallback input */}
                  <div className="pt-1">
                    <label className="block text-[10px] font-bold text-neutral-500 uppercase mb-1">
                      Ou adicionar outro mês manualmente:
                    </label>
                    <input
                      type="month"
                      value={acertoMonth}
                      onChange={(e) => {
                        setAcertoMonth(e.target.value);
                        if (!selectedMonthsToZerar.includes(e.target.value)) {
                          setSelectedMonthsToZerar((prev) => [...prev, e.target.value]);
                        }
                      }}
                      className="w-full bg-neutral-950 border border-neutral-800 rounded-xl p-2.5 text-white text-xs focus:border-red-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Statistics Preview */}
              <div className="bg-neutral-900/90 border border-neutral-800 p-4 rounded-2xl text-xs space-y-2">
                <span className="text-[10px] font-bold uppercase text-neutral-400 tracking-wider block border-b border-neutral-800 pb-1">
                  Resumo dos Registros a Arquivar / Zerar
                </span>
                <div className="flex justify-between items-center text-neutral-300">
                  <span>Total de Vendas na Fita:</span>
                  <strong className="text-white font-mono text-sm">
                    {ordersToZerar.length} {ordersToZerar.length === 1 ? 'pedido' : 'pedidos'}
                  </strong>
                </div>
                <div className="flex justify-between items-center text-neutral-300">
                  <span>Faturamento a ser Zerado:</span>
                  <strong className="text-amber-400 font-mono text-sm">{formatCurrency(ordersToZerarRevenue)}</strong>
                </div>
              </div>

              <div className="bg-amber-500/10 border border-amber-500/20 p-3 rounded-xl text-amber-400 text-xs font-medium leading-relaxed">
                ⚠️ Ao confirmar, essas vendas serão arquivadas e a fita de caixa iniciará limpa (R$ 0,00) para o novo período.
              </div>

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setZerarModalOpen(false)}
                  className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white font-bold py-3.5 rounded-xl uppercase text-xs transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={ordersToZerar.length === 0}
                  className="flex-1 bg-red-600 hover:bg-red-500 text-white font-black py-3.5 rounded-xl uppercase text-xs shadow-lg shadow-red-950/40 transition flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> Confirmar e Zerar ({ordersToZerar.length})
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
