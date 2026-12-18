import { Category, Order, Product, Table, User } from '../types';

const KEYS = {
  CATEGORIES: 'megusta_categories',
  PRODUCTS: 'megusta_products',
  ORDERS: 'megusta_orders',
  TABLES: 'megusta_tables',
  SESSION: 'megusta_session',
  PENDING_ALERT: 'megusta_pending_alert',
  SETTINGS: 'megusta_settings',
  STORE_OPEN: 'megusta_store_open',
};

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 1, name: '🍔 Hambúrguer', subcategories: [] },
  { id: 2, name: '🍟 Combos', subcategories: [] },
  { id: 3, name: '🥤 Bebidas', subcategories: ['Suco de Acerola', 'Suco de Goiaba', 'Suco de Maracujá'] },
  { id: 4, name: '🍦 Sorvete', subcategories: [] },
  { id: 5, name: '🥟 Pastel', subcategories: ['Pastel de Carne', 'Pastel de Frango', 'Pastel Pizza'] },
];

export const DEFAULT_PRODUCTS: Product[] = [
  {
    id: 1,
    name: 'Me Gusta Bacon Duplo',
    category: '🍔 Hambúrguer',
    description: 'Dois hambúrgueres artesanais 150g, queijo cheddar fatiado, muito bacon crocante e molho especial da casa no pão brioche.',
    price: 32.00,
    image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop&q=80',
    status: 'Disponível',
    highlight: 'Sim',
  },
  {
    id: 2,
    name: 'Me Gusta Smash Artesanal',
    category: '🍔 Hambúrguer',
    description: 'Pátio duplo de 90g prensado na chapa com crostinha, queijo prato derretido, cebola caramelizada e picles no pão brioche.',
    price: 24.50,
    image: 'https://images.unsplash.com/photo-1550547660-d9450f859349?w=600&auto=format&fit=crop&q=80',
    status: 'Disponível',
    highlight: 'Sim',
  },
  {
    id: 3,
    name: 'X-Salada Especial',
    category: '🍔 Hambúrguer',
    description: 'Hambúrguer de fraldinha 160g, queijo mussarela, alface americana fresca, tomate maduro e maionese temperada artesanal.',
    price: 21.00,
    image: 'https://images.unsplash.com/photo-1586190848861-99aa4a171e90?w=600&auto=format&fit=crop&q=80',
    status: 'Disponível',
    highlight: 'Não',
  },
  {
    id: 4,
    name: 'Batata Rústica com Cheddar e Bacon',
    category: '🍟 Acompanhamentos',
    description: 'Porção de 300g de batatas rústicas fritas bem crocantes, cobertas com cheddar cremoso e crispy de bacon.',
    price: 18.00,
    image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=600&auto=format&fit=crop&q=80',
    status: 'Disponível',
    highlight: 'Sim',
  },
  {
    id: 5,
    name: 'Nuggets Crocantes (10 un)',
    category: '🍟 Acompanhamentos',
    description: 'Empanados de frango super crocantes por fora e suculentos por dentro, acompanha molho barbecue da casa.',
    price: 16.00,
    image: 'https://images.unsplash.com/photo-1562967914-608f82629710?w=600&auto=format&fit=crop&q=80',
    status: 'Disponível',
    highlight: 'Não',
  },
  {
    id: 6,
    name: 'Coca-Cola Lata 350ml',
    category: '🥤 Bebidas',
    description: 'Refrigerante lata super gelado.',
    price: 6.50,
    image: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=600&auto=format&fit=crop&q=80',
    status: 'Disponível',
    highlight: 'Não',
  },
  {
    id: 7,
    name: 'Suco Natural de Laranja 500ml',
    category: '🥤 Bebidas',
    description: 'Suco 100% natural espremido na hora.',
    price: 9.00,
    image: 'https://images.unsplash.com/photo-1613478223719-2ab802602423?w=600&auto=format&fit=crop&q=80',
    status: 'Disponível',
    highlight: 'Não',
  },
  {
    id: 8,
    name: 'Milkshake de Nutella 400ml',
    category: '🍦 Sorvete',
    description: 'Milkshake cremoso preparado com sorvete de baunilha e Nutella pura.',
    price: 17.50,
    image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=600&auto=format&fit=crop&q=80',
    status: 'Disponível',
    highlight: 'Sim',
  },
  {
    id: 9,
    name: 'Salgado de Frango com Catupiry',
    category: '🥟 Salgados',
    description: 'Salgado frito na hora com recheio bem temperado de frango e catupiry original.',
    price: 7.00,
    image: 'https://images.unsplash.com/photo-1541592106381-b31e9677c0e5?w=600&auto=format&fit=crop&q=80',
    status: 'Disponível',
    highlight: 'Não',
  },
];

export const DEFAULT_TABLES: Table[] = Array.from({ length: 8 }, (_, i) => {
  const num = String(i + 1).padStart(2, '0');
  return {
    id: i + 1,
    number: num,
    status: 'free',
    clientName: '',
    items: [],
    subComandas: [],
  };
});

export const DEFAULT_ORDERS: Order[] = [
  {
    id: 1,
    dateTime: '10/08/2026 — 18:20',
    origin: 'Delivery',
    clientName: 'Carlos Silva',
    items: [
      { id: 1, name: 'Me Gusta Bacon Duplo', price: 32.00, quantity: 1 },
      { id: 6, name: 'Coca-Cola Lata 350ml', price: 6.50, quantity: 1 },
    ],
    total: 38.50,
    status: 'Arquivado',
    paymentMethod: 'PIX',
    deliveryDetails: {
      address: 'Av. Barão do Rio Branco',
      number: '142',
      neighborhood: 'Centro',
      reference: 'Próximo à praça principal',
      phone: '91988887777',
    },
  },
  {
    id: 2,
    dateTime: '10/08/2026 — 18:45',
    origin: 'Retirada no Balcão',
    clientName: 'Ana Maria',
    items: [
      { id: 2, name: 'Me Gusta Smash Artesanal', price: 24.50, quantity: 2 },
      { id: 4, name: 'Batata Rústica com Cheddar e Bacon', price: 18.00, quantity: 1 },
    ],
    total: 67.00,
    status: 'Arquivado',
    paymentMethod: 'Cartão de Crédito',
    amountReceived: 67.00,
    changeGiven: 0,
  },
  {
    id: 3,
    dateTime: '10/08/2026 — 19:10',
    origin: 'Mesa 02',
    clientName: 'Marcos Souza',
    items: [
      { id: 1, name: 'Me Gusta Bacon Duplo', price: 32.00, quantity: 2 },
      { id: 8, name: 'Milkshake de Nutella 400ml', price: 17.50, quantity: 2 },
    ],
    total: 99.00,
    status: 'Arquivado',
    paymentMethod: 'Dinheiro',
    amountReceived: 100.00,
    changeGiven: 1.00,
  },
];

export function getItem<T>(key: string, defaultValue: T): T {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch {
    return defaultValue;
  }
}

export function setItem<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error('Error saving to localStorage:', e);
  }
}

export function loadCategories(): Category[] {
  return getItem<Category[]>(KEYS.CATEGORIES, DEFAULT_CATEGORIES);
}

export function saveCategories(categories: Category[]): void {
  setItem(KEYS.CATEGORIES, categories);
}

export function loadProducts(): Product[] {
  return getItem<Product[]>(KEYS.PRODUCTS, DEFAULT_PRODUCTS);
}

export function saveProducts(products: Product[]): void {
  setItem(KEYS.PRODUCTS, products);
}

export function loadOrders(): Order[] {
  return getItem<Order[]>(KEYS.ORDERS, DEFAULT_ORDERS);
}

export function saveOrders(orders: Order[]): void {
  setItem(KEYS.ORDERS, orders);
}

export function loadTables(): Table[] {
  return getItem<Table[]>(KEYS.TABLES, DEFAULT_TABLES);
}

export function saveTables(tables: Table[]): void {
  setItem(KEYS.TABLES, tables);
}

export function loadPendingAlert(): boolean {
  return getItem<boolean>(KEYS.PENDING_ALERT, false);
}

export function savePendingAlert(pending: boolean): void {
  setItem(KEYS.PENDING_ALERT, pending);
}

export function loadUser(): User | null {
  return getItem<User | null>(KEYS.SESSION, null);
}

export function saveUser(user: User | null): void {
  setItem(KEYS.SESSION, user);
}

export function loadStoreOpen(): boolean {
  return getItem<boolean>(KEYS.STORE_OPEN, true);
}

export function saveStoreOpen(isOpen: boolean): void {
  setItem(KEYS.STORE_OPEN, isOpen);
}

export function loadCaixa(): import('../types').CaixaRecord | null {
  const data = localStorage.getItem('megusta_caixa');
  return data ? JSON.parse(data) : null;
}

export function saveCaixa(caixa: import('../types').CaixaRecord | null): void {
  if (caixa) {
    localStorage.setItem('megusta_caixa', JSON.stringify(caixa));
  } else {
    localStorage.removeItem('megusta_caixa');
  }
}

// Client Device Token & Private Order Tracking Isolation
export function newRequestId(): string {
  return typeof crypto.randomUUID === "function" ? crypto.randomUUID() :
        "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
          const n = crypto.getRandomValues(new Uint8Array(1))[0] & 15;
          return (c === "x" ? n : (n & 3) | 8).toString(16);
        });
}

export function getOrCreateClientDeviceToken(): string {
  try {
    let token = localStorage.getItem('megusta_client_device_token');
    if (!token || token.length !== 36) {
      token = newRequestId();
      localStorage.setItem('megusta_client_device_token', token);
    }
    return token;
  } catch {
    throw new Error('Ative o armazenamento do navegador para acompanhar seu pedido.');
  }
}

export function loadMyOrderIds(): number[] {
  try {
    const raw = localStorage.getItem('myOrderIds');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Sanitize: Purge legacy mock IDs (1, 2, 3) to ensure customers never see other customers' orders
    const cleaned = parsed.filter((id) => typeof id === 'number' && id > 3);
    if (cleaned.length !== parsed.length) {
      localStorage.setItem('myOrderIds', JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    return [];
  }
}

export function saveMyOrderId(orderId: number): void {
  try {
    if (!orderId || orderId <= 3) return; // Never save demo IDs
    const current = loadMyOrderIds();
    if (!current.includes(orderId)) {
      const next = [orderId, ...current].slice(0, 30);
      localStorage.setItem('myOrderIds', JSON.stringify(next));
    }
  } catch (e) {
    console.error('Failed to save client order ID:', e);
  }
}

