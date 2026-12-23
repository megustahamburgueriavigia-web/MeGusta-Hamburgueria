import { Order } from '../types';
import { formatCurrency, padOrderId, RESTAURANT_INFO, generateOrderReceiptHtml, htmlToEscPosBytes } from './printer';

const PRINTER_DEVICE_ID_KEY = 'last_connected_printer_id';
const PRINTER_DEVICE_NAME_KEY = 'last_connected_printer_name';

export class PrinterService {
  private device: any | null = null;
  private characteristic: any | null = null;
  private isConnecting = false;
  private isReconnecting = false;
  private watchdogTimer: any = null;
  private listenersAttached = false;

  constructor() {
    this.init();
  }

  async init() {
    this.attachGlobalListeners();
    this.startWatchdog();
    // Tenta reconectar imediatamente na inicialização
    await this.autoReconnect();
  }

  private attachGlobalListeners() {
    if (this.listenersAttached || typeof window === 'undefined') return;
    this.listenersAttached = true;

    // 1. Ao retornar de segundo plano (ex: alternar do WhatsApp/outros apps ou desbloquear tela)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.checkAndKeepAlive();
      }
    });

    // 2. Ao receber foco na janela/aba
    window.addEventListener('focus', () => {
      this.checkAndKeepAlive();
    });

    // 3. Ao restabelecer a conexão de rede (online)
    window.addEventListener('online', () => {
      this.checkAndKeepAlive();
    });

    // 4. Ao ocorrer qualquer reconexão ou alteração de estado no navegador
    window.addEventListener('pageshow', () => {
      this.checkAndKeepAlive();
    });
  }

  private startWatchdog() {
    if (this.watchdogTimer || typeof window === 'undefined') return;
    // Monitora a cada 3.5 segundos: se o app recarregou, atualizou ou houve standby, reconecta automaticamente
    this.watchdogTimer = setInterval(() => {
      this.checkAndKeepAlive();
    }, 3500);
  }

  async checkAndKeepAlive() {
    if (typeof window === 'undefined') return;
    const savedId = localStorage.getItem(PRINTER_DEVICE_ID_KEY);
    if (!savedId) return;

    // Se já temos a característica ativa e o GATT está conectado, conexão está 100% saudável
    if (this.characteristic && this.device?.gatt?.connected) {
      return;
    }

    // Se não estiver em processo de conexão, dispara a reconexão automática silenciosa
    if (!this.isConnecting && !this.isReconnecting) {
      await this.autoReconnect();
    }
  }

  async connect(): Promise<{ success: boolean; name?: string; error?: string }> {
    if (!(navigator as any)?.bluetooth) {
      return { success: false, error: 'Web Bluetooth API não suportada neste navegador. Use o Google Chrome (Android/Desktop).' };
    }

    try {
      this.isConnecting = true;
      const device = await (navigator as any).bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [
          '000018f0-0000-1000-8000-00805f9b34fb', // Standard ESC/POS Service
          'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
          '49535343-fe7d-4ae5-8fa9-9fafd205e455',
          '0000af00-0000-1000-8000-00805f9b34fb',
          '00001101-0000-1000-8000-00805f9b34fb', // SPP fallback
        ],
      });

      if (!device) return { success: false, error: 'Nenhum dispositivo selecionado.' };

      return await this.setupDevice(device);
    } catch (e: any) {
      console.warn('Erro ao conectar Bluetooth:', e);
      return { success: false, error: e.message || 'Falha ao parear com a impressora.' };
    } finally {
      this.isConnecting = false;
    }
  }

  private async setupDevice(device: any): Promise<{ success: boolean; name?: string; error?: string }> {
    this.device = device;
    
    // Remove listener anterior se houver para evitar duplicação
    device.removeEventListener('gattserverdisconnected', this.handleDisconnect);
    device.addEventListener('gattserverdisconnected', this.handleDisconnect);

    try {
      let server = device.gatt;
      if (!server?.connected) {
        server = await device.gatt?.connect();
      }
      if (!server) throw new Error('Não foi possível conectar ao GATT Server.');

      const services = await server.getPrimaryServices();
      let writeChar: any | null = null;

      for (const service of services) {
        try {
          const characteristics = await service.getCharacteristics();
          for (const char of characteristics) {
            if (char.properties.write || char.properties.writeWithoutResponse) {
              writeChar = char;
              break;
            }
          }
        } catch (e) {
          console.warn('Erro ao ler características do serviço', e);
        }
        if (writeChar) break;
      }

      if (!writeChar) {
        throw new Error('Característica de escrita (ESC/POS) não encontrada na impressora.');
      }

      this.characteristic = writeChar;
      window.dispatchEvent(new Event('mg:printer-online'))
      const deviceName = device.name || 'Impressora Bluetooth';
      localStorage.setItem(PRINTER_DEVICE_ID_KEY, device.id);
      localStorage.setItem(PRINTER_DEVICE_NAME_KEY, deviceName);
      return { success: true, name: deviceName };
    } catch (e: any) {
      this.characteristic = null;
      // IMPORTANTE: NÃO apaga o ID salvo! A impressora pode estar apenas em standby/fora de alcance momentaneamente.
      return { success: false, error: e.message || 'Falha ao estabelecer conexão com a impressora.' };
    }
  }

  private handleDisconnect = async () => {
    window.dispatchEvent(new Event('mg:printer-offline'))
    console.warn('[PrinterService] Impressora desconectou ou entrou em economia de energia. Agendando reconexão...');
    this.characteristic = null;
    
    // Tenta reconectar imediatamente e deixa o watchdog manter ativo
    setTimeout(() => {
      this.checkAndKeepAlive();
    }, 1200);
  };

  async autoReconnect(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const savedId = localStorage.getItem(PRINTER_DEVICE_ID_KEY);
    if (!savedId) return false;

    if (!(navigator as any)?.bluetooth) {
      return false;
    }

    this.isReconnecting = true;

    // 1. Se this.device já está na memória e apenas o GATT caiu (ex: app ficou em segundo plano ou offline)
    if (this.device && this.device.id === savedId) {
      try {
        const res = await this.setupDevice(this.device);
        if (res.success) {
          console.log('[PrinterService] Reconectado com sucesso ao dispositivo em memória:', res.name);
          this.isReconnecting = false;
          return true;
        }
      } catch (e) {
        // tenta fallback via getDevices()
      }
    }

    // 2. Se a página foi atualizada (F5 / PWA update) e this.device está nulo, usa getDevices() do Chrome
    if (typeof (navigator as any).bluetooth.getDevices === 'function') {
      try {
        const devices = await (navigator as any).bluetooth.getDevices();
        const found = devices.find((d: any) => d.id === savedId);

        if (found) {
          const res = await this.setupDevice(found);
          if (res.success) {
            console.log('[PrinterService] Reconectado automaticamente via getDevices() após atualização:', res.name);
            this.isReconnecting = false;
            return true;
          }
        }
      } catch (e) {
        console.warn('[PrinterService] Erro no autoReconnect via getDevices():', e);
      }
    }

    this.isReconnecting = false;
    return false;
  }

  checkStatus(): { isConnected: boolean; name: string | null; savedName: string | null; isReconnecting: boolean } {
    const isConn = !!(this.characteristic && this.device?.gatt?.connected);
    const savedName = typeof window !== 'undefined' ? localStorage.getItem(PRINTER_DEVICE_NAME_KEY) : null;
    const name = isConn ? (this.device?.name || savedName || 'Impressora Bluetooth') : null;

    return {
      isConnected: isConn,
      name,
      savedName,
      isReconnecting: this.isReconnecting || this.isConnecting,
    };
  }

  disconnect() {
    // SOMENTE AQUI o usuário solicitou explicitamente a desconexão manual
    if (this.device?.gatt?.connected) {
      try {
        this.device.removeEventListener('gattserverdisconnected',this.handleDisconnect)
        this.device.gatt.disconnect();
      } catch (e) {
        // ignore
      }
    }
    this.device = null;
    this.characteristic = null;
    localStorage.removeItem(PRINTER_DEVICE_ID_KEY);
    localStorage.removeItem(PRINTER_DEVICE_NAME_KEY);
  }

  // Utilidade de codificação Text -> Uint8Array
  private removeDiacritics(str: string): string {
    return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  private encodeText(text: string): Uint8Array {
    const cleanText = this.removeDiacritics(text);
    return new TextEncoder().encode(cleanText);
  }

  // Converte Pedido (JSON) para ESC/POS Uint8Array
  private orderToEscPos(order: Order): Uint8Array {
    const bytes: number[] = [];
    
    // Commands
    const INIT = [0x1B, 0x40];
    const ALIGN_CENTER = [0x1B, 0x61, 0x01];
    const ALIGN_LEFT = [0x1B, 0x61, 0x00];
    const ALIGN_RIGHT = [0x1B, 0x61, 0x02];
    const BOLD_ON = [0x1B, 0x45, 0x01];
    const BOLD_OFF = [0x1B, 0x45, 0x00];
    const DOUBLE_FONT = [0x1D, 0x21, 0x11];
    const NORMAL_FONT = [0x1D, 0x21, 0x00];
    const CUT_PAPER = [0x1D, 0x56, 0x41, 0x03];
    const FEED = [0x0A];
    const WIDTH = 32;

    const pushBytes = (arr: number[]) => bytes.push(...arr);
    const pushText = (str: string) => {
      const encoded = this.encodeText(str);
      for (let i = 0; i < encoded.length; i++) bytes.push(encoded[i]);
    };
    const pushLine = (str: string) => {
      pushText(str);
      pushBytes(FEED);
    };

    const justifyLeftRight = (left: string, right: string) => {
      const spaceLen = WIDTH - left.length - right.length;
      if (spaceLen > 0) {
        return left + ' '.repeat(spaceLen) + right;
      }
      return left + ' ' + right;
    };

    const centerText = (str: string) => {
      const spaces = Math.max(0, Math.floor((WIDTH - str.length) / 2));
      return ' '.repeat(spaces) + str;
    };

    // Header
    pushBytes(INIT);
    pushBytes(ALIGN_CENTER);
    pushBytes(BOLD_ON);
    pushBytes(DOUBLE_FONT);
    pushLine(RESTAURANT_INFO.name);
    pushBytes(NORMAL_FONT);
    pushLine(`${RESTAURANT_INFO.address} - ${RESTAURANT_INFO.neighborhood}`);
    pushLine(`Contato: ${RESTAURANT_INFO.phone}`);
    pushLine('-'.repeat(WIDTH));

    // Order Info
    pushBytes(ALIGN_LEFT);
    pushLine(justifyLeftRight(`PEDIDO #${padOrderId(order.id)}`, order.origin));
    if (order.protocol) pushLine(`Protocolo: ${order.protocol}`);
    if (order.paid) pushLine(`*** PAGO VIA ${order.paymentMethod.toUpperCase()} ***`);
    pushLine(`Data/Hora: ${order.dateTime}`);
    pushLine(`Cliente: ${order.clientName.toUpperCase()}`);
    if(order.customerLabel) pushLine(order.customerLabel);
    if ((order as any).customerPhone) pushLine(`Tel: ${(order as any).customerPhone}`);
    pushLine('-'.repeat(WIDTH));

    // Items
    order.items.forEach(item => {
      const itemTotal = item.price * item.quantity;
      const addonsTotal = (item.addons || []).reduce((sum, a) => sum + (a.price * a.quantity), 0) * item.quantity;
      pushBytes(BOLD_ON);
      pushLine(justifyLeftRight(`${item.quantity}x ${item.name}`, formatCurrency(itemTotal + addonsTotal)));
      pushBytes(BOLD_OFF);
      
      if (item.comboDetails) {
        if (item.comboDetails.fries) {
          pushLine('   * [COMBO] Batata Frita: INCLUSA');
        }
        if (item.comboDetails.drinkName) {
          pushLine(`   * [COMBO] Bebida: ${item.comboDetails.drinkName}`);
        }
      }
      if (item.addons && item.addons.length > 0) {
        item.addons.forEach(a => {
          pushLine(justifyLeftRight(`   + ${a.quantity}x ${a.name}`, formatCurrency(a.price * a.quantity)));
        });
      }
      if (item.notes) {
        pushLine(`   OBS: ${item.notes}`);
      }
    });

    if (order.obs) {
      pushLine('-'.repeat(WIDTH));
      pushLine(`OBS DO PEDIDO: ${order.obs}`);
    }
    pushLine('_'.repeat(WIDTH));

    // Totals
    const itemsTotal = order.items.reduce((sum, item) => {
      const addTotal = (item.addons || []).reduce((s, a) => s + (a.price * a.quantity), 0) * item.quantity;
      return sum + (item.price * item.quantity) + addTotal;
    }, 0);
    
    pushLine(justifyLeftRight('Subtotal:', formatCurrency(itemsTotal)));
    if ((order as any).deliveryFee > 0) pushLine(justifyLeftRight('Taxa de Entrega:', formatCurrency((order as any).deliveryFee)));
    if ((order as any).discount && (order as any).discount > 0) pushLine(justifyLeftRight('Desconto:', '-' + formatCurrency((order as any).discount)));
    
    pushBytes(BOLD_ON);
    pushLine(justifyLeftRight('TOTAL:', formatCurrency(order.total)));
    pushBytes(BOLD_OFF);
    pushLine('-'.repeat(WIDTH));

    // Payment and Delivery Info
    pushLine(`Pagamento: ${order.paymentMethod}`);
    if (!order.paid && order.origin==='Delivery' && order.paymentMethod.startsWith('Cartão')) pushLine('*** LEVAR A MAQUININHA ***');
    if (!order.paid && order.paymentMethod==='Dinheiro' && !order.changeGiven) pushLine('SEM TROCO');
    if (order.paymentMethod === 'Dinheiro') {
      if (order.amountReceived) pushLine(`${order.paid ? 'Valor Recebido' : 'Troco para'}: ${formatCurrency(order.amountReceived)}`);
      if (order.changeGiven) pushLine(`Troco: ${formatCurrency(order.changeGiven)}`);
    }
    
    if (order.origin === 'Delivery' && (order as any).deliveryAddress) {
      pushLine('-'.repeat(WIDTH));
      pushBytes(ALIGN_CENTER);
      pushBytes(BOLD_ON);
      pushLine('ENDERECO DE ENTREGA:');
      pushBytes(BOLD_OFF);
      pushBytes(ALIGN_LEFT);
      const parts = [
        (order as any).deliveryAddress.street,
        (order as any).deliveryAddress.number,
        (order as any).deliveryAddress.neighborhood,
        (order as any).deliveryAddress.complement,
        (order as any).deliveryAddress.reference
      ].filter(Boolean);
      pushLine(parts.join(', '));
    }

    pushLine('_'.repeat(WIDTH));
    pushBytes(ALIGN_CENTER);
    pushLine('Me Gusta Hamburgueria');
    pushLine('Volte Sempre!');
    
    // Feed lines & cut
    pushBytes(FEED);
    pushBytes(FEED);
    pushBytes(FEED);
    pushBytes(CUT_PAPER);

    return new Uint8Array(bytes);
  }

  // BLE Chunking - Envio Robusto com reconexão antes do envio de HTML
  async printHtml(html: string): Promise<{ success: boolean; error?: string }> {
    // 1. Se não houver característica ativa ou GATT caiu, tenta reconectar antes de falhar
    if (!this.characteristic || !this.device?.gatt?.connected) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const reconnected = await this.autoReconnect();
        if (reconnected && this.characteristic) break;
        await new Promise(resolve => setTimeout(resolve, 400));
      }
    }

    if (!this.characteristic) {
      return { success: false, error: 'Impressora não conectada.' };
    }

    try {
      const data = htmlToEscPosBytes(html);
      const CHUNK_SIZE = 40; // 40 bytes para evitar estouro de buffer BLE

      for (let i = 0; i < data.length; i += CHUNK_SIZE) {
        const chunk = data.slice(i, i + CHUNK_SIZE);
        if (this.characteristic!.properties.writeWithoutResponse) {
          await this.characteristic!.writeValueWithoutResponse(chunk);
        } else {
          await this.characteristic!.writeValue(chunk);
        }
        // Delay minúsculo entre pacotes para dar respiro à impressora térmica
        await new Promise(resolve => setTimeout(resolve, 12));
      }
      return { success: true };
    } catch (e: any) {
      console.warn('[PrinterService] Erro ao enviar impressão via BLE:', e);
      // The printer may have received part or all of this ticket.
      this.characteristic = null;
      return { success: false, error: e.message || 'Falha no envio de dados para a impressora.' };
    }
  }

  // BLE Chunking - Envio Robusto com reconexão antes do envio
  async printOrder(orderData: Order): Promise<{ success: boolean; error?: string }> {
    const html = generateOrderReceiptHtml(orderData);
    return this.printHtml(html);
  }
}

export const defaultPrinterService = new PrinterService();

