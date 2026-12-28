
export interface ProductAddon {
  id: string;
  name: string;
  price: number;
}

export interface OrderItemAddon {
  name: string;
  price: number;
  quantity: number;
}
export type ProductStatus = 'Disponível' | 'Indisponível';
export type HighlightStatus = 'Sim' | 'Não';

export interface Product {
  id: number;
  name: string;
  category: string;
  description: string;
  price: number;
  image: string;
  status: ProductStatus;
  highlight: HighlightStatus;
  subcategory?: string;
  addons?: ProductAddon[];
  isCombo?: boolean;
  comboIncludesFries?: boolean;
  comboDrinkOptions?: string[];
}

export interface Category {
  id: number;
  name: string;
  subcategories?: string[];
  addons?: ProductAddon[];
}

export interface ComboItemChoice {
  fries: boolean;
  drinkType: 'refrigerante' | 'suco';
  drinkName: string;
}

export interface OrderItem {
  id: number;
  name: string;
  price: number;
  quantity: number;
  notes?: string;
  addons?: OrderItemAddon[];
  comboDetails?: ComboItemChoice;
}

export type OrderStatus =
  | 'Novo'
  | 'Aceito'
  | 'Em Preparação'
  | 'Pronto'
  | 'Saiu para Entrega'
  | 'Finalizado'
  | 'Cancelado'
  | 'Arquivado';

export type PaymentMethod = 'PIX' | 'Cartão de Crédito' | 'Cartão de Débito' | 'Dinheiro';

export interface DeliveryDetails {
  whatsappConsent?: boolean;

  address: string;
  number: string;
  neighborhood: string;
  reference?: string;
  phone: string;
  deliveryFee?: number;
}

export interface Order {
  requestId?: string;
  replayed?: boolean;
  id: number;
  dateTime: string;
  origin: string; // 'Delivery', 'Retirada no Balcão', 'Mesa 01', etc.
  clientName: string;
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  deliveryDetails?: DeliveryDetails | null;
  operator?: string;
  amountReceived?: number;
  changeGiven?: number;
  subComandaCode?: string;
  obs?: string;
  isRefunded?: boolean;
  entregadorId?: string;
  deliveryToken?: string;
  trackingKey?: string;
  statusOnly?: boolean;
  paid?: boolean;
  protocol?: string;
  acceptedAt?: string;
  dispatchedAt?: string;
  completedAt?: string;
  finalizedAt?: string;
  createdAt?: string;
  paidAtDispatch?: boolean;
  deliveredAt?: string;
  outForDeliveryAt?: string;
  pixPayload?: string;
  clientDeviceToken?: string;
  clientPhone?: string;
  customerLabel?: string;
}

export interface TableSubComanda {
  code: string; // e.g. '#005-02'
  dateTime: string;
  items: OrderItem[];
  total: number;
}

export interface Table {
  id: number;
  number: string; // '01', '02', ...
  status: 'free' | 'occupied';
  clientName: string;
  items: OrderItem[];
  subComandas: TableSubComanda[];
  openedAt?: string;
  billRequested?: boolean;
  billPayment?: {method:PaymentMethod|"Balcão",received:number|null,total:number};
  billRequestedAt?: string;
}

export type UserRole = 'master' | 'balcao' | 'entregador' | 'cozinha';

export interface User {
  username: string;
  name: string;
  role: UserRole;
  id?: string;
  phone?: string;
}

export interface PrintDocument {
  title: string;
  type: 'order' | 'comanda' | 'table_bill' | 'fita';
  order?: Order;
  table?: Table;
  items?: OrderItem[];
  total?: number;
  customHeader?: string;
  customBodyHtml?: string;
  subComandaCode?: string;
  paymentMethod?: string;
  amountReceived?: number;
  changeGiven?: number;
}

export interface PixConfig {
  chave: string;
  nome: string;
  banco: string;
}

export interface Entregador {
  id: string;
  name: string;
  phone: string;
  username: string;
  password?: string;
}

export interface SystemUser {
  id: string;
  name: string;
  username: string;
  password?: string;
  role: UserRole;
  phone?: string;
}

export interface CaixaRecord {
  revision?:string;
  expectedCash?:number;
  totals?:{totalDinheiro:number,totalPix:number,totalCartao:number,totalGeral:number,orderCount:number};
  difference?:number;
  handoffs?:{driver:string,amountCents:number,operator:string,time:string}[];
  id: string;
  openedAt: string;
  closedAt?: string;
  openedBy: string;
  closedBy?: string;
  initialAmount: number;
  finalCalculatedAmount?: number;
  isOpen: boolean;
  expenses?: number;
  expensesDescription?: string;
}
