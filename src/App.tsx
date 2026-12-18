import { watchMenu } from './lib/supabaseServices';
import { supabase } from './lib/supabase';
import React, { useState, useEffect, useRef } from 'react';
import { Category, Order, OrderStatus, Product, Table, TableSubComanda, User, PixConfig, Entregador } from './types';
import { issueReceipt } from './lib/orderAcceptance';
import {
  loadCategories,
  loadOrders,
  loadProducts,
  loadTables,
  loadUser,
  loadStoreOpen,
  loadCaixa,
  saveCategories,
  saveOrders,
  saveProducts,
  saveTables,
  saveUser,
  saveStoreOpen,
  saveCaixa,
} from './lib/storage';
import {
  subscribeOrders,
  subscribeTables,
  subscribeProducts,
  subscribeCategories,
  subscribeStoreOpen,
  subscribePixConfig,

  subscribeSystemUsers,
  saveSystemUserToDb,
  deleteSystemUserFromDb,
  saveOrderToDb,
  addOrderSecurely,
  saveAllOrdersToDb,
  saveAllTablesToDb,
  deleteTableFromDb,
  saveProductToDb,
  deleteProductFromDb,
  saveCategoryToDb,
  deleteCategoryFromDb,
  saveStoreOpenToDb,
  savePixConfigToDb,
  saveEntregadorToDb,
  deleteEntregadorFromDb,
  subscribeCaixa,
  saveCaixaToDb,
  subscribePrinterConfig,
} from './lib/dbServices';
import { Header } from './components/Header';
import { StaffLoginPage } from './components/StaffLoginPage';
import { AlertBanner } from './components/AlertBanner';
import { ClientMenu } from './components/client/ClientMenu';
import {
  playNewOrderChime,
  playOrderReadyChime,
  playCancelOrderChime,
  playBillRequestedChime,
  triggerSystemNotification,
  unlockAudioContext,
  requestNotificationPermission,
} from './lib/audioAlert';
import { Instagram } from 'lucide-react';

const BalcaoDashboard = React.lazy(() => import('./components/balcao/BalcaoDashboard').then(m => ({default:m.BalcaoDashboard})));
const TableManagement = React.lazy(() => import('./components/tables/TableManagement').then(m => ({default:m.TableManagement})));
const AdminDashboard = React.lazy(() => import('./components/admin/AdminDashboard').then(m => ({default:m.AdminDashboard})));
const EntregadorDashboard = React.lazy(() => import('./components/entregador/EntregadorDashboard').then(m => ({default:m.EntregadorDashboard})));
const EntregasPanel = React.lazy(() => import('./components/entregas/EntregasPanel').then(m => ({default:m.EntregasPanel})));
const PrinterConfigPanel = React.lazy(() => import('./components/admin/PrinterConfigPanel').then(m => ({default:m.PrinterConfigPanel})));

function getDefaultViewForUser(user: User | null): string {
  if (user?.role === 'entregador') return 'entregador-dashboard';
  if (user?.role === 'master') return 'admin-dashboard';
  if (user?.role === 'balcao') return 'balcao-dashboard';
  return 'balcao-dashboard';
}

export default function App() {
  // Route & Navigation State
  const isStaffRoute = location.pathname === '/painel/';
  const [currentUser, setCurrentUser] = useState<User | null>(() => isStaffRoute && !supabase ? loadUser() : null);
  const [currentView, setCurrentView] = useState<string>(() => {
    if (!isStaffRoute) return 'client-menu';
    const user = currentUser;
    const saved = localStorage.getItem('appCurrentView');
    if (saved && saved !== 'client-menu') return saved;
    return getDefaultViewForUser(user);
  });

  useEffect(() => {
    if (isStaffRoute) localStorage.setItem('appCurrentView', currentView);
  }, [currentView]);

  // Core Data States
  const [online,setOnline] = useState(navigator.onLine);
  const [freshMenu,setFreshMenu] = useState(true);
  useEffect(()=>{
    function update() { setOnline(navigator.onLine); }
    window.addEventListener('online',update);
    window.addEventListener('offline',update);
    return ()=>{
      window.removeEventListener('online',update);
      window.removeEventListener('offline',update);
    };
  },[]);
  const [products, setProducts] = useState<Product[]>(() => supabase ? [] : loadProducts());
  const [categories, setCategories] = useState<Category[]>(() => supabase ? [] : loadCategories());
  const [orders, setOrders] = useState<Order[]>(() => supabase ? [] : loadOrders());
  const [tables, setTables] = useState<Table[]>(() => supabase ? [] : loadTables());

  // Audio, Alert & Store Status State
  const [hasPendingAlert, setHasPendingAlert] = useState<boolean>(false);
  const [latestOrderId, setLatestOrderId] = useState<number | undefined>(undefined);
  const [ordersLive,setOrdersLive] = useState(false);
  const [storeReady,setStoreReady] = useState(false);
  const [changingStore,setChangingStore] = useState(false);
  const [isStoreOpen, setIsStoreOpen] = useState<boolean>(() => supabase ? false : loadStoreOpen());
  const [pixConfig, setPixConfig] = useState<PixConfig | null>(null);
  const [entregadores, setEntregadores] = useState<Entregador[]>([]);
  const [systemUsers, setSystemUsers] = useState<import('./types').SystemUser[]>([]);
  const [caixa, setCaixa] = useState<import('./types').CaixaRecord | null>(() => supabase ? null : loadCaixa());

  // Track previous order IDs to detect incoming new orders for chime audio alert
  const prevOrderIdsRef = useRef<Set<number>>(new Set());
  const prevOrderStatusesRef = useRef<Record<number, string>>({});
  const prevTablesBillReqRef = useRef<Set<number>>(new Set());
  const initialLoadRef = useRef(true);
  const currentUserRef = useRef<User | null>(currentUser);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  // Unlock Web Audio API & request Notification permission on user gesture
  useEffect(() => {
    const unlock = () => {
      unlockAudioContext();
      if (isStaffRoute) requestNotificationPermission();
    };
    window.addEventListener('click', unlock, { once: true });
    window.addEventListener('touchstart', unlock, { once: true });
    return () => {
      window.removeEventListener('click', unlock);
      window.removeEventListener('touchstart', unlock);
    };
  }, []);

  // Initialize Database (Supabase or fallback) and subscribe to realtime updates
  useEffect(() => {
    if (!isStaffRoute) return watchMenu(setFreshMenu,(products,categories,open)=>{
      setProducts(products);
      setCategories(categories);
      setIsStoreOpen(open);
    });
    if (!currentUser) return;

    const unsubscribeOrders = !isStaffRoute ? () => {} : subscribeOrders((firebaseOrders) => {
      setOrders(firebaseOrders);
      if (!supabase) saveOrders(firebaseOrders);

      // Check if a new order was added or if an order became Pronto
      const currentIds = new Set(firebaseOrders.map((o) => o.id));
      const currentStatuses: Record<number, string> = {};
      
      if (!initialLoadRef.current) {
        let hasNew = false;
        let newestId: number | undefined;
        let becamePronto = false;
        let becameCanceled = false;

        for (const o of firebaseOrders) {
          currentStatuses[o.id] = o.status;
          
          if (!prevOrderIdsRef.current.has(o.id)) {
            if (o.status !== 'Finalizado' && o.status !== 'Cancelado' && o.status !== 'Arquivado') {
                hasNew = true;
                newestId = o.id;
            }
          } else {
            const oldStatus = prevOrderStatusesRef.current[o.id];
            if (oldStatus !== 'Pronto' && o.status === 'Pronto') {
              becamePronto = true;
            }
            if (oldStatus !== 'Cancelado' && o.status === 'Cancelado') {
              becameCanceled = true;
            }
          }
        }

        // Only play audio alerts for specific roles
        const role = currentUserRef.current?.role;
        if (role) {
          if (hasNew) {
            if (role === 'balcao' || role === 'master') {
              playNewOrderChime();
              setHasPendingAlert(true);
              if (newestId) setLatestOrderId(newestId);
            }
          } else if (becameCanceled) {
            if (role === 'balcao' || role === 'master') {
              playCancelOrderChime();
            }
          } else if (becamePronto) {
            if (role === 'balcao' || role === 'master') {
              playOrderReadyChime();
            }
          }
        }
      } else {
        initialLoadRef.current = false;
        for (const o of firebaseOrders) {
          currentStatuses[o.id] = o.status;
        }
      }

      prevOrderIdsRef.current = currentIds;
      prevOrderStatusesRef.current = currentStatuses;
    }, setOrdersLive);

    const unsubscribeTables = !isStaffRoute ? () => {} : subscribeTables((firebaseTables) => {
      setTables(firebaseTables);
      if (!supabase) saveTables(firebaseTables);

      // Detect tables requesting bill
      const currentBillReqs = new Set(
        firebaseTables.filter((t) => t.billRequested).map((t) => t.number)
      );

      const role = currentUserRef.current?.role;
      if (role === 'balcao' || role === 'master') {
        for (const t of firebaseTables) {
          if (t.billRequested && !prevTablesBillReqRef.current.has(t.number)) {
            playBillRequestedChime(t.number);
            triggerSystemNotification(
              `🚨 MESA ${t.number} - PEDIU A CONTA!`,
              `${t.clientName ? t.clientName + ' na ' : ''}Mesa ${t.number} está solicitando a conta no balcão!`
            );
            setHasPendingAlert(true);
          }
        }
      }
      prevTablesBillReqRef.current = currentBillReqs;
    });

    const unsubscribeProducts = subscribeProducts((firebaseProducts) => {
      setProducts(firebaseProducts);
      if (!supabase) saveProducts(firebaseProducts);
    });

    const unsubscribeCategories = subscribeCategories((firebaseCategories) => {
      setCategories(firebaseCategories);
      if (!supabase) saveCategories(firebaseCategories);
    });

    const unsubscribeStoreOpen = subscribeStoreOpen((isOpen) => {
      setIsStoreOpen(isOpen);
      setStoreReady(true);
      if (!supabase) saveStoreOpen(isOpen);
    });

    const unsubscribePixConfig = !isStaffRoute ? () => {} : subscribePixConfig((config) => {
      setPixConfig(config);
    });

    const unsubscribeSystemUsers = isStaffRoute ? subscribeSystemUsers((data) => {
      setSystemUsers(data);
      setEntregadores(data.filter(u=>u.role==='entregador').map(u=>({...u,phone:u.phone||''})));
    }) : () => {};

    const unsubscribeCaixa = isStaffRoute ? subscribeCaixa((data) => {
      setCaixa(data);
      if (!supabase) saveCaixa(data);
    }) : () => {};

    const unsubscribePrinter = isStaffRoute ? subscribePrinterConfig((cfg) => {
      if (cfg) {
        if (cfg.encoding) localStorage.setItem('printer_encoding', cfg.encoding);
        if (cfg.paperWidth) localStorage.setItem('printer_paper_width', cfg.paperWidth);
        if (cfg.lineSpacing) localStorage.setItem('printer_line_spacing', cfg.lineSpacing);
        if (cfg.stripEmojis !== undefined) localStorage.setItem('printer_strip_emojis', cfg.stripEmojis ? 'true' : 'false');
        if (cfg.cutPaper !== undefined) localStorage.setItem('printer_cut_paper', cfg.cutPaper ? 'true' : 'false');
        if (cfg.extraFeedLines !== undefined) localStorage.setItem('printer_feed_lines', String(cfg.extraFeedLines));
        if (cfg.resetBeforePrint !== undefined) localStorage.setItem('printer_reset_before', cfg.resetBeforePrint ? 'true' : 'false');
      }
    }) : () => {};

    return () => {
      unsubscribeOrders();
      unsubscribeTables();
      unsubscribeProducts();
      unsubscribeCategories();
      unsubscribeStoreOpen();
      unsubscribePixConfig();
      unsubscribeSystemUsers();

      unsubscribeCaixa();
      unsubscribePrinter();
    };
  }, [currentUser]);

  // Sync Data to LocalStorage
  useEffect(() => {
    if (!supabase) saveProducts(products);
  }, [products]);

  useEffect(() => {
    if (!supabase) saveCategories(categories);
  }, [categories]);

  useEffect(() => {
    if (!supabase) saveOrders(orders);
  }, [orders]);

  useEffect(() => {
    if (!supabase) saveTables(tables);
  }, [tables]);

  useEffect(() => {
    if (isStaffRoute && !supabase) saveUser(currentUser);
  }, [currentUser]);

  useEffect(() => {
    if (!supabase) saveStoreOpen(isStoreOpen);
  }, [isStoreOpen]);


  // Auth Callbacks
  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);
    setCurrentView(getDefaultViewForUser(user));
  };

  const handleLogout = () => {
    if (supabase) {
      void supabase.auth.signOut({scope:'local'}).finally(() => location.reload());
    }
    setCurrentUser(null);
    setCurrentView('balcao-dashboard');
  };

  // Order Callbacks
  const handleAddOrder = async (newOrder: Order): Promise<Order | void> => {
    if (!navigator.onLine || !freshMenu) return;
    // Check if this is a table order
    const isTableOrder = newOrder.origin.startsWith('Mesa');
    const tableNumMatch = isTableOrder ? newOrder.origin.match(/\d+/) : null;
    const tableNumInt = tableNumMatch ? parseInt(tableNumMatch[0], 10) : null;
    const tableNumPadded = tableNumInt ? String(tableNumInt).padStart(2, '0') : '';

    let subComandaCode = newOrder.subComandaCode;

    if (isStaffRoute && isTableOrder && tableNumInt) {
      // Find table in state
      const targetTable = tables.find(
        (t) => parseInt(t.number, 10) === tableNumInt || t.id === tableNumInt
      );

      const nextSubIndex = (targetTable?.subComandas?.length || 0) + 1;
      if (!subComandaCode) {
        subComandaCode = `#${tableNumPadded || targetTable?.number || String(tableNumInt)}-${String(nextSubIndex).padStart(2, '0')}`;
        newOrder.subComandaCode = subComandaCode;
      }

      const now = new Date();
      const dateTimeStr =
        now.toLocaleDateString('pt-BR') +
        ' — ' +
        now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

      const subTotal = newOrder.items.reduce((acc, i) => {
        const addonsTotal = (i.addons || []).reduce((s, a) => s + (a.price * a.quantity), 0) * i.quantity;
        return acc + (i.price * i.quantity) + addonsTotal;
      }, 0);

      const newSubComanda: TableSubComanda = {
        code: subComandaCode,
        dateTime: dateTimeStr,
        items: JSON.parse(JSON.stringify(newOrder.items)),
        total: subTotal,
      };

      // Consolidate table items in tables collection
      let updatedTableItems = targetTable?.items ? [...targetTable.items] : [];
      newOrder.items.forEach((newItem) => {
        const matchIdx = updatedTableItems.findIndex(
          (ti) =>
            ti.id === newItem.id &&
            ti.notes === newItem.notes &&
            JSON.stringify(ti.addons || []) === JSON.stringify(newItem.addons || []) &&
            JSON.stringify(ti.comboDetails || null) === JSON.stringify(newItem.comboDetails || null)
        );
        if (matchIdx > -1) {
          updatedTableItems[matchIdx] = {
            ...updatedTableItems[matchIdx],
            quantity: updatedTableItems[matchIdx].quantity + newItem.quantity,
          };
        } else {
          updatedTableItems.push(JSON.parse(JSON.stringify(newItem)));
        }
      });

      const updatedTablesList = tables.map((t) => {
        if (parseInt(t.number, 10) === tableNumInt || t.id === tableNumInt) {
          return {
            ...t,
            status: 'occupied' as const,
            clientName: t.clientName || newOrder.clientName || `Cliente Mesa ${t.number}`,
            items: updatedTableItems,
            subComandas: [...(t.subComandas || []), newSubComanda],
            openedAt: t.openedAt || now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
          };
        }
        return t;
      });

      // Update tables in state & DB immediately
      setTables(updatedTablesList);
      saveAllTablesToDb(updatedTablesList);

      // Check if an ACTIVE order already exists for this table in orders!
      // Active order = same table, not Finalizado, not Cancelado, not Arquivado
      const existingActiveOrder = orders.find((o) => {
        if (o.status === 'Finalizado' || o.status === 'Cancelado' || o.status === 'Arquivado') return false;
        const match = o.origin.match(/\d+/);
        return match && parseInt(match[0], 10) === tableNumInt;
      });

      if (existingActiveOrder) {
        // Consolidate into existingActiveOrder so only ONE card appears on the panel!
        const mergedItems = [...existingActiveOrder.items];
        newOrder.items.forEach((newItem) => {
          const matchIdx = mergedItems.findIndex(
            (mi) =>
              mi.id === newItem.id &&
              mi.notes === newItem.notes &&
              JSON.stringify(mi.addons || []) === JSON.stringify(newItem.addons || []) &&
              JSON.stringify(mi.comboDetails || null) === JSON.stringify(newItem.comboDetails || null)
          );
          if (matchIdx > -1) {
            mergedItems[matchIdx] = {
              ...mergedItems[matchIdx],
              quantity: mergedItems[matchIdx].quantity + newItem.quantity,
            };
          } else {
            mergedItems.push(JSON.parse(JSON.stringify(newItem)));
          }
        });

        const grandTotal = mergedItems.reduce((acc, i) => {
          const addonsTotal = (i.addons || []).reduce((s, a) => s + (a.price * a.quantity), 0) * i.quantity;
          return acc + (i.price * i.quantity) + addonsTotal;
        }, 0);

        const newItemsSummary = newOrder.items.map((it) => `${it.quantity}x ${it.name}`).join(', ');
        const updatedConsolidatedOrder: Order = {
          ...existingActiveOrder,
          items: mergedItems,
          total: grandTotal,
          subComandaCode: subComandaCode,
          status: 'Novo', // Alerta o balcão sobre novos itens recebidos
          obs: existingActiveOrder.obs
            ? `${existingActiveOrder.obs} | [${subComandaCode}]: +${newItemsSummary}`
            : `[${subComandaCode}]: +${newItemsSummary}`,
        };

        setOrders((prev) =>
          prev.map((o) => (o.id === updatedConsolidatedOrder.id ? updatedConsolidatedOrder : o))
        );
        await saveOrderToDb(updatedConsolidatedOrder);

        if (currentUser?.role === 'balcao' || currentUser?.role === 'master') {
          playNewOrderChime();
          setHasPendingAlert(true);
          setLatestOrderId(updatedConsolidatedOrder.id);
        }

        return updatedConsolidatedOrder;
      }
    }

    // Standard flow (Delivery, Balcão, or First Table Order)
    const localMaxId = orders.length > 0 ? orders.reduce((max,o)=>Math.max(max,o.id),0) : 0;
    const finalOrder = await addOrderSecurely(newOrder, localMaxId);

    if (!finalOrder) {
      if (isStaffRoute) alert("Envio sem confirmação. Confira a esteira antes de reenviar.");
      return;
    }

    if (currentUser?.role === 'balcao' || currentUser?.role === 'master') {
      setHasPendingAlert(true);
      setLatestOrderId(finalOrder.id);
    }

    if (isStaffRoute && !finalOrder.replayed && finalOrder.status === 'Em Preparação') {
      void issueReceipt(finalOrder);
    }
    return finalOrder;
  };

  const handleUpdateOrderStatus = (orderId: number, nextStatus: OrderStatus) => {
    const orderToUpdate = orders.find(o => o.id === orderId);
    if (!orderToUpdate) return;

    const updatedOrder = { ...orderToUpdate, status: nextStatus };

    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? updatedOrder : o))
    );

    // If order was for a Table and becomes Finalizado or Cancelado, free the table!
    if (orderToUpdate.origin.startsWith('Mesa') && (nextStatus === 'Finalizado' || nextStatus === 'Cancelado')) {
      const match = orderToUpdate.origin.match(/\d+/);
      if (match) {
        const tableNum = parseInt(match[0], 10);
        setTables((prevTables) => {
          const newTables = prevTables.map((t) => {
            if (parseInt(t.number, 10) === tableNum || t.id === tableNum) {
              return {
                ...t,
                status: 'free' as const,
                clientName: '',
                items: [],
                subComandas: [],
                billRequested: false,
              };
            }
            return t;
          });
          saveAllTablesToDb(newTables);
          return newTables;
        });

        // Also finalize all other orders for this table in orders list & DB
        setOrders((prev) =>
          prev.map((o) => {
            const m = o.origin.match(/\d+/);
            if (m && parseInt(m[0], 10) === tableNum && o.status !== 'Finalizado' && o.status !== 'Cancelado') {
              const fin = { ...o, status: nextStatus };
              saveOrderToDb(fin);
              return fin;
            }
            return o;
          })
        );
      }
    }

    // Sound chime for 'Pronto' is handled globally by the snapshot listener for specific roles
    saveOrderToDb(updatedOrder);
  };

  const handleUpdateOrdersList = (changed: Order | Order[]) => {
    const changedArray = Array.isArray(changed) ? changed : [changed];
    setOrders((prev) => {
      const next = [...prev];
      changedArray.forEach(updatedOrder => {
        const idx = next.findIndex(o => o.id === updatedOrder.id);
        if (idx !== -1) next[idx] = updatedOrder;
        else next.push(updatedOrder);
      });
      return next;
    });

    // Free any tables whose orders became finalized or canceled
    changedArray.forEach((updatedOrder) => {
      if (
        updatedOrder.origin.startsWith('Mesa') &&
        (updatedOrder.status === 'Finalizado' || updatedOrder.status === 'Cancelado')
      ) {
        const match = updatedOrder.origin.match(/\d+/);
        if (match) {
          const tableNum = parseInt(match[0], 10);
          setTables((prevTables) => {
            const newTables = prevTables.map((t) => {
              if (parseInt(t.number, 10) === tableNum || t.id === tableNum) {
                return {
                  ...t,
                  status: 'free' as const,
                  clientName: '',
                  items: [],
                  subComandas: [],
                  billRequested: false,
                };
              }
              return t;
            });
            saveAllTablesToDb(newTables);
            return newTables;
          });
        }
      }
      saveOrderToDb(updatedOrder);
    });
  };

  // Table Callbacks
  const handleUpdateTables = (updatedTables: Table[]) => {
    setTables(updatedTables);
    saveAllTablesToDb(updatedTables);
  };

  const handleUpdateTablesCount = (newCount: number) => {
    let newTablesList: Table[] = [...tables];
    if (newCount > tables.length) {
      for (let i = tables.length + 1; i <= newCount; i++) {
        newTablesList.push({
          id: i,
          number: String(i).padStart(2, '0'),
          status: 'free',
          clientName: '',
          items: [],
          subComandas: [],
        });
      }
    } else if (newCount < tables.length) {
      const removedTables = newTablesList.slice(newCount);
      removedTables.forEach((t) => deleteTableFromDb(t.id));
      newTablesList = newTablesList.slice(0, newCount);
    }
    setTables(newTablesList);
    saveAllTablesToDb(newTablesList);
  };

  // CRUD Product Handlers
  const handleSaveProduct = async (product: Product) => {
    let updatedProducts: Product[] = [];
    let savedProduct = product;
    if (product.id) {
      updatedProducts = products.map((p) => (p.id === product.id ? product : p));
    } else {
      const nextId =
        products.length > 0 ? Math.max(...products.map((p) => p.id)) + 1 : 1;
      savedProduct = { ...product, id: nextId };
      updatedProducts = [...products, savedProduct];
    }
    setProducts(updatedProducts);
    if (!supabase) saveProducts(updatedProducts);
    await saveProductToDb(savedProduct);
  };

  const handleDeleteProduct = async (productId: number) => {
    const updatedProducts = products.filter((p) => p.id !== productId);
    setProducts(updatedProducts);
    if (!supabase) saveProducts(updatedProducts);
    await deleteProductFromDb(productId);
  };

  // CRUD Category Handlers
  const handleSaveCategory = async (category: Category) => {
    let updatedCategories: Category[] = [];
    const trimmedCat: Category = {
      ...category,
      name: category.name.trim(),
      subcategories: (category.subcategories || []).map((s) => s.trim()).filter(Boolean),
      addons: category.addons || [],
    };

    const exists = categories.some((c) => c.id === trimmedCat.id && trimmedCat.id > 0);
    let savedCat = trimmedCat;
    if (exists) {
      updatedCategories = categories.map((c) => (c.id === trimmedCat.id ? trimmedCat : c));
    } else {
      const nextId =
        categories.length > 0 ? Math.max(...categories.map((c) => c.id)) + 1 : 1;
      savedCat = { ...trimmedCat, id: nextId };
      updatedCategories = [...categories, savedCat];
    }
    setCategories(updatedCategories);
    if (!supabase) saveCategories(updatedCategories);
    await saveCategoryToDb(savedCat);
  };

  const handleDeleteCategory = async (categoryId: number) => {
    const updatedCategories = categories.filter((c) => c.id !== categoryId);
    setCategories(updatedCategories);
    if (!supabase) saveCategories(updatedCategories);
    await deleteCategoryFromDb(categoryId);
  };

  const handleSaveEntregador = (entregador: Entregador) => {
    const isNew = !entregadores.find((e) => e.id === entregador.id);
    const updatedEntregadores = isNew
      ? [...entregadores, entregador]
      : entregadores.map((e) => (e.id === entregador.id ? entregador : e));
    setEntregadores(updatedEntregadores);
    saveEntregadorToDb(entregador);
  };

  const handleDeleteEntregador = (entregadorId: string) => {
    const updatedEntregadores = entregadores.filter((e) => e.id !== entregadorId);
    setEntregadores(updatedEntregadores);
    deleteEntregadorFromDb(entregadorId);
  };

  const handleDeleteOrder = (orderId: number, reason?: string) => {
    const cancelReason = reason || 'Cancelado no painel';
    let targetOrder: Order | undefined;
    const updated = orders.map((o) => {
      if (o.id === orderId) {
        targetOrder = {
          ...o,
          status: 'Cancelado' as const,
          obs: o.obs ? `[CANCELADO]: ${cancelReason} | ${o.obs}` : `[CANCELADO]: ${cancelReason}`,
        };
        return targetOrder;
      }
      return o;
    });
    setOrders(updated);
    if (targetOrder) {
      saveOrderToDb(targetOrder);
    } else {
      saveAllOrdersToDb(updated);
    }
  };

  const handleUpdateCaixa = async (updatedCaixa: import('./types').CaixaRecord) => {
    await saveCaixaToDb(updatedCaixa);
  };

  const canToggle = storeReady && online && !changingStore &&
    (currentUser?.role === 'master' || currentUser?.role === 'balcao');
  const handleToggleStoreOpen = async () => {
    if (!canToggle) return;
    setChangingStore(true);
    try {
      setIsStoreOpen(await saveStoreOpenToDb(!isStoreOpen));
    } catch {
      alert('Não foi possível confirmar a alteração. Confira a conexão e o estado da loja.');
    } finally {
      setChangingStore(false);
    }
  };

  // Rota separada de Login & Gestão (/painel, /admin, /login)
  if (isStaffRoute && !currentUser) {
    return (
      <StaffLoginPage
        onLoginSuccess={handleLoginSuccess}
        systemUsers={systemUsers}
        isStoreOpen={isStoreOpen}
      />
    );
  }

  // Link Público Exclusivo do Cardápio (Clientes) vs Painel de Gestão (Equipe autenticada na rota /painel)
  const isStaffView = isStaffRoute && Boolean(currentUser);
  const activeStaffView =
    currentView === 'client-menu' ? getDefaultViewForUser(currentUser) : currentView;

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#0c0c0c] text-neutral-100 flex flex-col font-sans selection:bg-red-600 selection:text-white">
      {/* Header */}
      {(!online || !freshMenu) && <div role="status" className="bg-amber-200 px-4 py-2 text-center text-sm text-black">
        {online ? 'Não foi possível atualizar o cardápio. Tentando novamente…' : 'Sem conexão. Aguarde a internet voltar antes de enviar ou aceitar pedidos.'}
      </div>}
      <Header
        currentView={isStaffView ? activeStaffView : 'client-menu'}
        setCurrentView={setCurrentView}
        currentUser={isStaffView ? currentUser : null}
        onOpenLogin={() => {}}
        onLogout={handleLogout}
        hasPendingAlert={isStaffView ? hasPendingAlert : false}
        onAcknowledgeAlert={() => setHasPendingAlert(false)}
        isStoreOpen={isStoreOpen}
        onToggleStoreOpen={canToggle ? handleToggleStoreOpen : undefined}
      />

      {/* Alert Banner for New Digital Orders (only in staff panel) */}
      {isStaffView && (
        <AlertBanner
          hasPendingAlert={hasPendingAlert}
          onAcknowledge={() => setHasPendingAlert(false)}
          latestOrderId={latestOrderId}
        />
      )}

      {/* Main View Container */}
      <main className="flex-grow max-w-7xl w-full mx-auto px-3.5 py-4 sm:p-6 lg:p-8 overflow-x-hidden">
        <React.Suspense fallback={<p role="status">Carregando painel…</p>}>
        {!isStaffView && (
          <ClientMenu
            categories={categories}
            products={products}
            onAddOrder={handleAddOrder}
            isStoreOpen={isStoreOpen}
            pixConfig={pixConfig}
          />
        )}

        {isStaffView && activeStaffView === 'balcao-dashboard' && currentUser && (
          <BalcaoDashboard
            storeOpen={isStoreOpen}
            storeReady={storeReady}
            storeBusy={changingStore}
            ordersLive={online && ordersLive}
            onToggleStoreOpen={canToggle ? handleToggleStoreOpen : undefined}
            orders={orders}
            products={products}
            categories={categories}
            pixConfig={pixConfig}
            tables={tables}
            onUpdateTables={handleUpdateTables}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onAddManualOrder={handleAddOrder}
            onNavigateToTables={() => setCurrentView('tables')}
            onDeleteOrder={handleDeleteOrder}
            entregadores={entregadores}
            onUpdateOrders={handleUpdateOrdersList}
          />
        )}

        {isStaffView && activeStaffView === 'entregas' && currentUser && (
          <EntregasPanel
            orders={orders}
            entregadores={entregadores}
            onUpdateOrders={handleUpdateOrdersList}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onNavigateToBalcao={() => setCurrentView('balcao-dashboard')}
          />
        )}

        {isStaffView && activeStaffView === 'impressora' && currentUser && (
          <PrinterConfigPanel />
        )}

        {isStaffView && activeStaffView === 'tables' && currentUser && (
          <TableManagement
            tables={tables}
            products={products}
            categories={categories}
            orders={orders}
            pixConfig={pixConfig}
            onUpdateTables={handleUpdateTables}
            onAddOrderToHistory={handleAddOrder}
            onUpdateOrders={handleUpdateOrdersList}
            onDeleteOrder={handleDeleteOrder}
          />
        )}

        {isStaffView &&
          activeStaffView === 'admin-dashboard' &&
          currentUser &&
          currentUser.role === 'master' && (
            <AdminDashboard
              products={products}
              categories={categories}
              orders={orders}
              tables={tables}
              pixConfig={pixConfig}
              onSavePixConfig={(config) => savePixConfigToDb(config)}
              onSaveProduct={handleSaveProduct}
              onDeleteProduct={handleDeleteProduct}
              onSaveCategory={handleSaveCategory}
              onDeleteCategory={handleDeleteCategory}
              onUpdateTablesCount={handleUpdateTablesCount}
              isStoreOpen={isStoreOpen}
              onToggleStoreOpen={canToggle ? handleToggleStoreOpen : undefined}
              onUpdateOrders={handleUpdateOrdersList}
              entregadores={entregadores}
              onSaveEntregador={handleSaveEntregador}
              onDeleteEntregador={handleDeleteEntregador}
              systemUsers={systemUsers}
              onSaveUser={saveSystemUserToDb}
              onDeleteUser={deleteSystemUserFromDb}
              caixa={caixa}
              currentUser={currentUser}
              onUpdateCaixa={handleUpdateCaixa}
            />
          )}

        {isStaffView &&
          activeStaffView === 'entregador-dashboard' &&
          currentUser &&
          currentUser.role === 'entregador' && (
            <EntregadorDashboard
              user={currentUser}
              orders={orders}
              onUpdateOrders={handleUpdateOrdersList}
            />
          )}
        </React.Suspense>
      </main>

      {/* Footer (Apenas no Cardápio Público do Cliente) */}
      {!isStaffView && (
        <footer className="border-t border-[#222] bg-[#121212] pt-6 text-center text-xs text-neutral-500 no-print pb-28 sm:pb-8">
          <div className="max-w-7xl mx-auto px-4 space-y-3">
            <p className="font-black tracking-tight text-white italic text-sm">
              🍔 ME GUSTA <span className="text-[#fbbf24]">HAMBÚRGUERIA</span> • Vigia-PA
            </p>
            <p className="text-[11px] text-neutral-400">
              Tv. Florival Nogueira da Silva, 253 — Sol Nascente
            </p>

            {/* Social & Contact Links */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {/* WhatsApp Link */}
              <a
                href="https://wa.me/5591985868931"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-800/60 text-emerald-400 hover:text-emerald-300 px-3.5 py-1.5 rounded-full text-xs font-bold transition group shadow-sm"
                title="Abrir WhatsApp"
              >
                <svg
                  className="w-4 h-4 fill-current group-hover:scale-110 transition-transform text-emerald-400"
                  viewBox="0 0 24 24"
                >
                  <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
                </svg>
                <span>(91) 9 8586-8931</span>
              </a>

              {/* Instagram Link */}
              <a
                href="https://www.instagram.com/me.gustaburger?igsh=MXh5Z3Bua2l0eTB5MQ=="
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-pink-950/80 hover:bg-pink-900 border border-pink-800/60 text-pink-400 hover:text-pink-300 px-3.5 py-1.5 rounded-full text-xs font-bold transition group shadow-sm"
                title="Abrir Instagram @me.gustaburger"
              >
                <Instagram className="w-4 h-4 group-hover:scale-110 transition-transform text-pink-400" />
                <span>@me.gustaburger</span>
              </a>
            </div>

            <p className="text-[10px] font-bold text-neutral-500 tracking-wider pt-2">
              Desenvolvido por Cardoso'sSystem® • Suporte: (91) 98603-0228
            </p>
          </div>
        </footer>
      )}
    </div>
  );
}
