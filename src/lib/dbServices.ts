import { isSupabaseConfigured } from './supabase';
import {
  subscribeOrdersSupabase,
  subscribeTablesSupabase,
  subscribeProductsSupabase,
  subscribeCategoriesSupabase,
  subscribeStoreOpenSupabase,
  subscribePixConfigSupabase,
  subscribeEntregadoresSupabase,
  subscribeSystemUsersSupabase,
  subscribeCaixaSupabase,
  subscribePrinterConfigSupabase,
  subscribeMyOrdersSupabase,
  saveOrderToSupabase,
  saveAllOrdersToSupabase,
  deleteOrderFromSupabase,
  saveTableToSupabase,
  saveAllTablesToSupabase,
  deleteTableFromSupabase,
  requestTableBillInSupabase,
  clearTableBillRequestInSupabase,
  saveProductToSupabase,
  saveProductsToSupabase,
  deleteProductFromSupabase,
  saveCategoryToSupabase,
  saveCategoriesToSupabase,
  deleteCategoryFromSupabase,
  savePrinterConfigToSupabase,
  saveStoreOpenToSupabase,
  savePixConfigToSupabase,
  saveEntregadorToSupabase,
  deleteEntregadorFromSupabase,
  saveSystemUserToSupabase,
  deleteSystemUserFromSupabase,
  saveCaixaToSupabase,
  addOrderSecurelyToSupabase,
  findClientOrderByPhoneOrCodeInSupabase,
} from './supabaseServices';
import {
  CaixaRecord,
  Category,
  Entregador,
  Order,
  PixConfig,
  Product,
  SystemUser,
  Table,
} from '../types';

export { isSupabaseConfigured };


export function subscribeOrders(callback: (orders: Order[]) => void, live?:(ok:boolean)=>void) {
  return subscribeOrdersSupabase(callback, live);
}

export function subscribeTables(callback: (tables: Table[]) => void) {
  return subscribeTablesSupabase(callback);
}

export function subscribeProducts(callback: (products: Product[]) => void) {
  return subscribeProductsSupabase(callback);
}

export function subscribeCategories(callback: (categories: Category[]) => void) {
  return subscribeCategoriesSupabase(callback);
}

export function subscribeStoreOpen(callback: (isOpen: boolean) => void) {
  return subscribeStoreOpenSupabase(callback);
}

export function subscribePixConfig(callback: (pixConfig: PixConfig | null) => void) {
  return subscribePixConfigSupabase(callback);
}

export function subscribeEntregadores(callback: (entregadores: Entregador[]) => void) {
  return subscribeEntregadoresSupabase(callback);
}

export function subscribeSystemUsers(callback: (users: SystemUser[]) => void) {
  return subscribeSystemUsersSupabase(callback);
}

export function subscribeCaixa(callback: (caixa: CaixaRecord | null) => void) {
  return subscribeCaixaSupabase(callback);
}

export function subscribePrinterConfig(callback: (config: any) => void) {
  return subscribePrinterConfigSupabase(callback);
}

export function subscribeMyOrders(
  orderIds: number[],
  clientDeviceToken?: string,
  callback?: (orders: Order[]) => void
) {
  return subscribeMyOrdersSupabase(orderIds, clientDeviceToken, callback);
}

export async function saveOrderToDb(order: Order) {
  return saveOrderToSupabase(order);
}

export async function saveAllOrdersToDb(orders: Order[]) {
  return saveAllOrdersToSupabase(orders);
}

export async function deleteOrderFromDb(orderId: number) {
  return deleteOrderFromSupabase(orderId);
}

export async function saveTableToDb(table: Table) {
  return saveTableToSupabase(table);
}

export async function requestTableBillInDb(origin: string, token: string) {
  return requestTableBillInSupabase(origin,token);
}

export async function clearTableBillRequestInDb(tableId: number) {
  return clearTableBillRequestInSupabase(tableId);
}

export async function saveAllTablesToDb(tables: Table[]) {
  return saveAllTablesToSupabase(tables);
}

export async function deleteTableFromDb(tableId: number) {
  return deleteTableFromSupabase(tableId);
}

export async function saveProductToDb(product: Product) {
  return saveProductToSupabase(product);
}

export async function saveProductsToDb(products: Product[]) {
  return saveProductsToSupabase(products);
}

export async function deleteProductFromDb(productId: number) {
  return deleteProductFromSupabase(productId);
}

export async function saveCategoryToDb(category: Category) {
  return saveCategoryToSupabase(category);
}

export async function saveCategoriesToDb(categories: Category[]) {
  return saveCategoriesToSupabase(categories);
}

export async function deleteCategoryFromDb(categoryId: number) {
  return deleteCategoryFromSupabase(categoryId);
}

export async function savePrinterConfigToDb(config: any) {
  return savePrinterConfigToSupabase(config);
}

export async function saveStoreOpenToDb(isOpen: boolean) {
  return saveStoreOpenToSupabase(isOpen);
}

export async function savePixConfigToDb(config: PixConfig) {
  return savePixConfigToSupabase(config);
}

export async function saveEntregadorToDb(entregador: Entregador) {
  return saveEntregadorToSupabase(entregador);
}

export async function deleteEntregadorFromDb(entregadorId: string) {
  return deleteEntregadorFromSupabase(entregadorId);
}

export async function saveSystemUserToDb(user: SystemUser) {
  return saveSystemUserToSupabase(user);
}

export async function deleteSystemUserFromDb(userId: string) {
  return deleteSystemUserFromSupabase(userId);
}

export async function saveCaixaToDb(caixa: CaixaRecord, prior:CaixaRecord|null) {
  return saveCaixaToSupabase(caixa,prior);
}

export async function addOrderSecurely(
  orderWithoutId: Omit<Order, 'id'>,
  localMaxId: number
): Promise<Order | null> {
  return addOrderSecurelyToSupabase(orderWithoutId, localMaxId);
}

export async function findClientOrderByPhoneOrCode(
  identifier: string,
  clientDeviceToken?: string
): Promise<Order | null> {
  return findClientOrderByPhoneOrCodeInSupabase(identifier, clientDeviceToken);
}
