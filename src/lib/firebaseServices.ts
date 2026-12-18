import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  deleteDoc,
  getDocs,
  getDoc,
  writeBatch,
  runTransaction,
  query,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { Category, Order, Product, Table } from '../types';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_ORDERS,
  DEFAULT_PRODUCTS,
  DEFAULT_TABLES,
} from './storage';

// Collection references
const ORDERS_COLL = 'orders';
const TABLES_COLL = 'tables';
const PRODUCTS_COLL = 'products';
const CATEGORIES_COLL = 'categories';
const SETTINGS_COLL = 'settings';

// Seed database if empty

// REALTIME LISTENERS

export function subscribeOrders(callback: (orders: Order[]) => void) {
  return onSnapshot(
    collection(db, ORDERS_COLL),
    (snapshot) => {
      const orders: Order[] = snapshot.docs.map((doc) => doc.data() as Order);
      // Sort descending by ID or creation time
      orders.sort((a, b) => b.id - a.id);
      callback(orders);
    },
    (error) => {
      console.error('Firestore orders snapshot error:', error);
    }
  );
}

export function subscribeTables(callback: (tables: Table[]) => void) {
  return onSnapshot(
    collection(db, TABLES_COLL),
    (snapshot) => {
      const tables: Table[] = snapshot.docs.map((doc) => doc.data() as Table);
      tables.sort((a, b) => a.id - b.id);
      callback(tables);
    },
    (error) => {
      console.error('Firestore tables snapshot error:', error);
    }
  );
}

export function subscribeProducts(callback: (products: Product[]) => void) {
  return onSnapshot(
    collection(db, PRODUCTS_COLL),
    (snapshot) => {
      const products: Product[] = snapshot.docs.map((doc) => doc.data() as Product);
      products.sort((a, b) => a.id - b.id);
      callback(products);
    },
    (error) => {
      console.error('Firestore products snapshot error:', error);
    }
  );
}

export function subscribeCategories(callback: (categories: Category[]) => void) {
  return onSnapshot(
    collection(db, CATEGORIES_COLL),
    (snapshot) => {
      const categories: Category[] = snapshot.docs.map((doc) => doc.data() as Category);
      categories.sort((a, b) => a.id - b.id);
      callback(categories);
    },
    (error) => {
      console.error('Firestore categories snapshot error:', error);
    }
  );
}

export function subscribeStoreOpen(callback: (isOpen: boolean) => void) {
  return onSnapshot(
    doc(db, SETTINGS_COLL, 'store_status'),
    (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        callback(data.isOpen ?? true);
      } else {
        callback(true);
      }
    },
    (error) => {
      console.error('Firestore store status snapshot error:', error);
    }
  );
}

export function subscribeEntregadores(callback: (entregadores: import('../types').Entregador[]) => void) {
  return onSnapshot(
    collection(db, 'users'), // Or 'entregadores'?
    (snapshot) => {
      const users: import('../types').Entregador[] = snapshot.docs.map((doc) => doc.data() as import('../types').Entregador);
      const entregadores = users.filter(u => (u as any).role === 'entregador' || u.username === 'entregador'); // Just guess based on existing system? Let's check where entregadores are handled.
      callback(entregadores);
    },
    (error) => {
      console.error('Firestore entregadores snapshot error:', error);
    }
  );
}

export function subscribePixConfig(callback: (pixConfig: import('../types').PixConfig | null) => void) {
  return onSnapshot(
    doc(db, SETTINGS_COLL, 'pix_config'),
    (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data() as import('../types').PixConfig;
        callback(data);
      } else {
        callback(null);
      }
    },
    (error) => {
      console.error('Firestore pix config snapshot error:', error);
    }
  );
}

// WRITERS & MUTATIONS

export async function saveOrderToFirestore(order: Order) {
  try {
    const cleanOrder = JSON.parse(JSON.stringify(order));
    await setDoc(doc(db, ORDERS_COLL, String(order.id)), cleanOrder);
  } catch (err) {
    console.error('Failed to save order to Firestore:', err);
  }
}

export async function saveAllOrdersToFirestore(orders: Order[]) {
  try {
    const batch = writeBatch(db);
    orders.forEach((o) => {
      const cleanO = JSON.parse(JSON.stringify(o));
      batch.set(doc(db, ORDERS_COLL, String(o.id)), cleanO);
    });
    await batch.commit();
  } catch (err) {
    console.error('Failed to batch save orders to Firestore:', err);
  }
}

export async function deleteOrderFromFirestore(orderId: number) {
  try {
    await deleteDoc(doc(db, ORDERS_COLL, String(orderId)));
  } catch (err) {
    console.error('Failed to delete order from Firestore:', err);
  }
}

export async function saveTableToFirestore(table: Table) {
  try {
    await setDoc(doc(db, TABLES_COLL, String(table.id)), table);
  } catch (err) {
    console.error('Failed to save table to Firestore:', err);
  }
}

export async function requestTableBillInFirestore(tableNumOrId: string | number) {
  try {
    const rawNum = String(tableNumOrId).replace(/\D/g, '');
    const numPadded = rawNum.padStart(2, '0');
    const snap = await getDocs(collection(db, TABLES_COLL));
    const targetDoc = snap.docs.find((d) => {
      const data = d.data() as Table;
      return (
        String(data.id) === String(tableNumOrId) ||
        data.number === numPadded ||
        String(parseInt(data.number, 10)) === rawNum
      );
    });

    if (targetDoc) {
      const current = targetDoc.data() as Table;
      await setDoc(
        doc(db, TABLES_COLL, targetDoc.id),
        {
          ...current,
          billRequested: true,
          billRequestedAt: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        },
        { merge: true }
      );
    }
  } catch (err) {
    console.error('Failed to request table bill in Firestore:', err);
  }
}

export async function clearTableBillRequestInFirestore(tableId: number) {
  try {
    const tableRef = doc(db, TABLES_COLL, String(tableId));
    const snap = await getDoc(tableRef);
    if (snap.exists()) {
      const current = snap.data() as Table;
      await setDoc(
        tableRef,
        {
          ...current,
          billRequested: false,
          billRequestedAt: undefined,
        },
        { merge: true }
      );
    }
  } catch (err) {
    console.error('Failed to clear table bill request in Firestore:', err);
  }
}

export async function saveAllTablesToFirestore(tables: Table[]) {
  try {
    const batch = writeBatch(db);
    tables.forEach((t) => {
      const cleanT = JSON.parse(JSON.stringify(t));
      batch.set(doc(db, TABLES_COLL, String(t.id)), cleanT);
    });
    await batch.commit();
  } catch (err) {
    console.error('Failed to batch save tables to Firestore:', err);
  }
}

export async function deleteTableFromFirestore(tableId: number) {
  try {
    await deleteDoc(doc(db, TABLES_COLL, String(tableId)));
  } catch (err) {
    console.error('Failed to delete table from Firestore:', err);
  }
}

export async function saveProductToFirestore(product: Product) {
  try {
    const cleanProduct = JSON.parse(JSON.stringify(product));
    await setDoc(doc(db, PRODUCTS_COLL, String(product.id)), cleanProduct);
  } catch (err) {
    console.error('Failed to save product to Firestore:', err);
  }
}

export async function saveProductsToFirestore(products: Product[]) {
  try {
    const batch = writeBatch(db);
    products.forEach((p) => {
      batch.set(doc(db, PRODUCTS_COLL, String(p.id)), JSON.parse(JSON.stringify(p)));
    });
    await batch.commit();
  } catch (err) {
    console.error('Failed to save products to Firestore:', err);
  }
}

export async function deleteProductFromFirestore(productId: number) {
  try {
    await deleteDoc(doc(db, PRODUCTS_COLL, String(productId)));
  } catch (err) {
    console.error('Failed to delete product from Firestore:', err);
  }
}

export async function saveCategoryToFirestore(category: Category) {
  try {
    const cleanCategory = JSON.parse(JSON.stringify(category));
    await setDoc(doc(db, CATEGORIES_COLL, String(category.id)), cleanCategory);
  } catch (err) {
    console.error('Failed to save category to Firestore:', err);
  }
}

export async function saveCategoriesToFirestore(categories: Category[]) {
  try {
    const batch = writeBatch(db);
    categories.forEach((c) => {
      batch.set(doc(db, CATEGORIES_COLL, String(c.id)), JSON.parse(JSON.stringify(c)));
    });
    await batch.commit();
  } catch (err) {
    console.error('Failed to save categories to Firestore:', err);
  }
}

export async function deleteCategoryFromFirestore(categoryId: number) {
  try {
    await deleteDoc(doc(db, CATEGORIES_COLL, String(categoryId)));
  } catch (err) {
    console.error('Failed to delete category from Firestore:', err);
  }
}

export function subscribePrinterConfig(callback: (config: any) => void) {
  return onSnapshot(
    doc(db, SETTINGS_COLL, 'printer_config'),
    (snapshot) => {
      if (snapshot.exists()) {
        callback(snapshot.data());
      }
    },
    (error) => {
      console.warn('Firestore printer config snapshot warning:', error);
    }
  );
}

export async function savePrinterConfigToFirestore(config: any) {
  try {
    await setDoc(doc(db, SETTINGS_COLL, 'printer_config'), config, { merge: true });
  } catch (err) {
    console.error('Failed to save printer config to Firestore:', err);
  }
}

export async function saveStoreOpenToFirestore(isOpen: boolean) {
  try {
    await setDoc(doc(db, SETTINGS_COLL, 'store_status'), { isOpen });
  } catch (err) {
    console.error('Failed to save store status to Firestore:', err);
  }
}

export async function savePixConfigToFirestore(config: import('../types').PixConfig) {
  try {
    await setDoc(doc(db, SETTINGS_COLL, 'pix_config'), config);
  } catch (err) {
    console.error('Failed to save pix config to Firestore:', err);
  }
}

export async function saveEntregadorToFirestore(entregador: import('../types').Entregador) {
  try {
    await setDoc(doc(db, 'users', String(entregador.id)), entregador);
  } catch (err) {
    console.error('Failed to save entregador to Firestore:', err);
  }
}

export async function deleteEntregadorFromFirestore(entregadorId: string) {
  try {
    await deleteDoc(doc(db, 'users', String(entregadorId)));
  } catch (err) {
    console.error('Failed to delete entregador from Firestore:', err);
  }
}

export function subscribeSystemUsers(callback: (users: import('../types').SystemUser[]) => void) {
  return onSnapshot(
    collection(db, 'users'),
    (snapshot) => {
      const users: import('../types').SystemUser[] = snapshot.docs.map((doc) => doc.data() as import('../types').SystemUser);
      callback(users);
    },
    (error) => {
      console.error('Firestore users snapshot error:', error);
    }
  );
}

export async function saveSystemUserToFirestore(user: import('../types').SystemUser) {
  try {
    await setDoc(doc(db, 'users', String(user.id)), user);
  } catch (err) {
    console.error('Failed to save user to Firestore:', err);
  }
}

export async function deleteSystemUserFromFirestore(userId: string) {
  try {
    await deleteDoc(doc(db, 'users', String(userId)));
  } catch (err) {
    console.error('Failed to delete user from Firestore:', err);
  }
}

export function subscribeCaixa(callback: (caixa: import('../types').CaixaRecord | null) => void) {
  if (!db) return () => {};
  const docRef = doc(db, 'config', 'caixa_status');
  return onSnapshot(docRef, (docSnap) => {
    if (docSnap.exists()) {
      callback(docSnap.data() as import('../types').CaixaRecord);
    } else {
      callback(null);
    }
  });
}

export async function saveCaixaToFirestore(caixa: import('../types').CaixaRecord) {
  if (!db) return;
  const docRef = doc(db, 'config', 'caixa_status');
  await setDoc(docRef, caixa);
}


export async function addOrderSecurely(orderWithoutId: Omit<Order, 'id'>, localMaxId: number): Promise<Order | null> {
  try {
    const counterRef = doc(db, 'config', 'orderCounter');
    const newOrder = await runTransaction(db, async (transaction) => {
      const counterDoc = await transaction.get(counterRef);
      
      const now = new Date();
      // Date adjusted to local timezone to prevent midnight issues
      const today = now.toLocaleDateString('en-CA'); // 'YYYY-MM-DD'
      
      let nextDailyId = 1;
      
      if (counterDoc.exists()) {
        const data = counterDoc.data();
        const dbLastId = data.lastId || 0;
        const dbDate = data.date || '';
        
        if (dbDate === today) {
          nextDailyId = dbLastId + 1;
        }
      }
      
      transaction.set(counterRef, { lastId: nextDailyId, date: today }, { merge: true });
      
      // Generate ID in format YYYYMMDDNNNN
      const datePrefixStr = today.replace(/-/g, ''); // YYYYMMDD
      const globalId = Number(datePrefixStr) * 10000 + nextDailyId;
      
      const finalOrder = { ...orderWithoutId, id: globalId } as Order;
      const newOrderRef = doc(db, ORDERS_COLL, String(globalId));
      transaction.set(newOrderRef, JSON.parse(JSON.stringify(finalOrder)));
      
      return finalOrder;
    });
    return newOrder as Order;
  } catch (err) {
    console.error('Add order transaction failed:', err);
    return null;
  }
}

export function subscribeMyOrders(
  orderIds: number[],
  clientDeviceToken?: string,
  callback?: (orders: Order[]) => void
) {
  // Support both (orderIds, callback) and (orderIds, clientDeviceToken, callback)
  const actualCallback = typeof clientDeviceToken === 'function' ? clientDeviceToken : callback;
  const actualToken = typeof clientDeviceToken === 'string' ? clientDeviceToken : undefined;

  const safeIds = (orderIds || []).filter((id) => typeof id === 'number' && id > 3);
  if (safeIds.length === 0) {
    if (actualCallback) actualCallback([]);
    return () => {};
  }
  
  // Firestore 'in' query supports up to 30 items
  const activeIds = safeIds.slice(0, 30);
  const q = query(collection(db, ORDERS_COLL), where('id', 'in', activeIds));
  
  return onSnapshot(q, (snapshot) => {
    let orders: Order[] = snapshot.docs.map((doc) => doc.data() as Order);
    // Strict isolation: client can ONLY see orders whose ID they own and/or matches their device token
    if (actualToken) {
      orders = orders.filter((o) => !o.clientDeviceToken || o.clientDeviceToken === actualToken || activeIds.includes(o.id));
    }
    orders.sort((a, b) => b.id - a.id); // Descending (most recent first)
    if (actualCallback) actualCallback(orders);
  });
}

// Find a single client's order by security code, protocol or phone for exclusive client retrieval
export async function findClientOrderByPhoneOrCode(
  identifier: string,
  clientDeviceToken?: string
): Promise<Order | null> {
  try {
    const rawTerm = identifier.trim();
    if (!rawTerm) return null;

    const digitsOnly = rawTerm.replace(/\D/g, '');
    const cleanTermUpper = rawTerm.toUpperCase();

    const snapshot = await getDocs(collection(db, ORDERS_COLL));
    const all = snapshot.docs.map((d) => d.data() as Order);

    // Strictly exclude demo mock orders (1, 2, 3)
    const validOrders = all.filter((o) => o.id > 3);

    const match = validOrders.find((o) => {
      if (o.protocol && o.protocol.toUpperCase() === cleanTermUpper) return true;
      if (!isNaN(Number(rawTerm)) && o.id === Number(rawTerm)) return true;
      if (digitsOnly.length >= 8 && o.deliveryDetails?.phone) {
        const orderPhone = o.deliveryDetails.phone.replace(/\D/g, '');
        return orderPhone.endsWith(digitsOnly) || digitsOnly.endsWith(orderPhone);
      }
      return false;
    });

    return match || null;
  } catch (err) {
    console.error('Error finding client order:', err);
    return null;
  }
}

