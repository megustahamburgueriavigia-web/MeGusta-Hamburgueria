import { Order, OrderItem, Table } from '../types';
import { savePrinterConfigToDb } from './dbServices';

export const RESTAURANT_INFO = {
  name: 'ME GUSTA HAMBÚRGUERIA',
  address: 'Tv. Florival Nogueira da Silva, 253',
  neighborhood: 'Sol Nascente — Vigia-PA',
  phone: '(91) 9 8586-8931',
};

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(amount);
}

export function padOrderId(id: number): string {
  // Extract daily number if id is in format YYYYMMDDNNNN (greater than 10000000)
  if (id > 10000000) {
    return String(id % (id >= 10000000000000 ? 1000000 : 10000)).padStart(3, '0');
  }
  return String(id).padStart(3, '0');
}

export function isBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in (navigator as any);
}

export function isSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in (navigator as any);
}

let activeBluetoothDevice: any = null;
let activeBluetoothCharacteristic: any = null;
let activeSerialPort: any = null;

export function getConnectedDeviceName(): string | null {
  if (activeBluetoothDevice) {
    return activeBluetoothDevice.name || 'Impressora Bluetooth';
  }
  if (activeSerialPort) {
    return 'Impressora USB / Serial';
  }
  return null;
}

export async function connectBluetoothPrinter(): Promise<{ success: boolean; name?: string; error?: string }> {
  if (!isBluetoothSupported()) {
    return {
      success: false,
      error: 'Navegador sem suporte ao Web Bluetooth. Recomendamos Google Chrome no Android, Windows ou Mac.',
    };
  }

  try {
    const navBT = (navigator as any).bluetooth;
    const device = await navBT.requestDevice({
      acceptAllDevices: true,
      optionalServices: [
        '000018f0-0000-1000-8000-00805f9b34fb',
        'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
        '49535343-fe7d-4ae5-8fa9-9fafd205e455',
        '0000af00-0000-1000-8000-00805f9b34fb',
        '0000ff00-0000-1000-8000-00805f9b34fb',
        '00001101-0000-1000-8000-00805f9b34fb', // Standard Serial Port Profile (SPP)
        '0000ae30-0000-1000-8000-00805f9b34fb',
        '0000af30-0000-1000-8000-00805f9b34fb',
        '0000fee7-0000-1000-8000-00805f9b34fb',
        '0000ffe0-0000-1000-8000-00805f9b34fb',
      ],
    });

    if (!device || !device.gatt) {
      return { success: false, error: 'Nenhum dispositivo Bluetooth foi selecionado.' };
    }

    const server = await device.gatt.connect();
    const services = await server.getPrimaryServices();

    let writeChar: any = null;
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
        console.warn('Error reading characteristics from service:', e);
      }
      if (writeChar) break;
    }

    if (!writeChar) {
      return {
        success: false,
        error: 'Dispositivo pareado, mas a característica de escrita ESC/POS não foi encontrada.',
      };
    }

    activeBluetoothDevice = device;
    activeBluetoothCharacteristic = writeChar;

    return {
      success: true,
      name: device.name || 'Impressora Bluetooth ESC/POS',
    };
  } catch (err: any) {
    if (err.name === 'NotFoundError') {
      return { success: false, error: 'Busca cancelada ou impressora não suportada pelo navegador (Tente usar o Sistema Padrão com o app RawBT).' };
    }
    return { success: false, error: err?.message || 'Erro ao parear. Se falhar, use o Sistema Padrão (OS).' };
  }
}

export async function connectSerialPrinter(): Promise<{ success: boolean; name?: string; error?: string }> {
  if (!isSerialSupported()) {
    return { success: false, error: 'Web Serial não suportado neste navegador.' };
  }

  try {
    const navSerial = (navigator as any).serial;
    const port = await navSerial.requestPort();
    await port.open({ baudRate: 9600 });
    activeSerialPort = port;
    return { success: true, name: 'Impressora USB / Serial' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Erro ao conectar impressora USB.' };
  }
}

export function disconnectPrinters(): void {
  if (activeBluetoothDevice && activeBluetoothDevice.gatt) {
    try {
      activeBluetoothDevice.gatt.disconnect();
    } catch (e) {
      console.warn(e);
    }
  }
  activeBluetoothDevice = null;
  activeBluetoothCharacteristic = null;

  if (activeSerialPort) {
    try {
      activeSerialPort.close();
    } catch (e) {
      console.warn(e);
    }
  }
  activeSerialPort = null;
}

export interface PrinterAdvancedConfig {
  encoding: 'ascii_clean' | 'cp860' | 'cp850' | 'utf8';
  stripEmojis: boolean;
  cutPaper: boolean;
  extraFeedLines: number;
  resetBeforePrint: boolean;
  lineSpacing: 'standard' | 'compact';
  paperWidth: '58mm' | '80mm';
}

export function getPrinterAdvancedConfig(): PrinterAdvancedConfig {
  if (typeof window === 'undefined') {
    return {
      encoding: 'ascii_clean',
      stripEmojis: true,
      cutPaper: false,
      extraFeedLines: 3,
      resetBeforePrint: true,
      lineSpacing: 'standard',
      paperWidth: '58mm',
    };
  }

  return {
    encoding: (localStorage.getItem('printer_encoding') as any) || 'ascii_clean',
    stripEmojis: localStorage.getItem('printer_strip_emojis') !== 'false',
    cutPaper: localStorage.getItem('printer_cut_paper') === 'true',
    extraFeedLines: parseInt(localStorage.getItem('printer_feed_lines') || '3', 10),
    resetBeforePrint: localStorage.getItem('printer_reset_before') !== 'false',
    lineSpacing: (localStorage.getItem('printer_line_spacing') as any) || 'standard',
    paperWidth: (localStorage.getItem('printer_paper_width') as any) || '58mm',
  };
}

export function savePrinterAdvancedConfig(config: Partial<PrinterAdvancedConfig>): void {
  if (typeof window === 'undefined') return;
  if (config.encoding !== undefined) localStorage.setItem('printer_encoding', config.encoding);
  if (config.stripEmojis !== undefined) localStorage.setItem('printer_strip_emojis', config.stripEmojis ? 'true' : 'false');
  if (config.cutPaper !== undefined) localStorage.setItem('printer_cut_paper', config.cutPaper ? 'true' : 'false');
  if (config.extraFeedLines !== undefined) localStorage.setItem('printer_feed_lines', String(config.extraFeedLines));
  if (config.resetBeforePrint !== undefined) localStorage.setItem('printer_reset_before', config.resetBeforePrint ? 'true' : 'false');
  if (config.lineSpacing !== undefined) localStorage.setItem('printer_line_spacing', config.lineSpacing);
  if (config.paperWidth !== undefined) localStorage.setItem('printer_paper_width', config.paperWidth);

  try {
    savePrinterConfigToDb({
      ...getPrinterAdvancedConfig(),
      ...config,
    });
  } catch (err) {
    console.warn('Could not sync printer config to database:', err);
  }
}

export function sanitizeTextForPrinter(raw: string, customConfig?: Partial<PrinterAdvancedConfig>): string {
  const cfg = { ...getPrinterAdvancedConfig(), ...customConfig };
  let str = raw;

  // 1. Substituir emojis comuns por texto limpo para evitar símbolos desconhecidos em mini impressoras
  if (cfg.stripEmojis) {
    str = str
      .replace(/🍽️|🍽/g, '[MESA]')
      .replace(/🏪/g, '[BALCAO]')
      .replace(/🛵/g, '[DELIVERY]')
      .replace(/🍔/g, '*')
      .replace(/📢/g, '(!)')
      .replace(/🔑/g, '[PIX]')
      .replace(/💵/g, '[DINHEIRO]')
      .replace(/💳/g, '[CARTAO]')
      .replace(/📦/g, '[PEDIDO]')
      .replace(/⏱️|⏱/g, '[TEMPO]')
      .replace(/🔔/g, '(!)')
      .replace(/✅/g, '[OK]')
      .replace(/⚠️/g, '(!)')
      .replace(/👑/g, '[MASTER]')
      .replace(/🏠/g, '[END]')
      .replace(/📱/g, '[TEL]')
      .replace(/[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/gu, '');
  }

  // 2. Substituir caracteres tipográficos que viram símbolos desconhecidos em ESC/POS
  str = str
    .replace(/[—–]/g, '-')
    .replace(/[•·]/g, '-')
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[ºª]/g, '.')
    .replace(/…/g, '...')
    .replace(/[\u200B-\u200D\uFEFF]/g, '');

  // 3. Normalização total de acentos no modo 'ascii_clean' (100% à prova de falhas)
  if (cfg.encoding === 'ascii_clean') {
    str = str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ç/g, 'c')
      .replace(/Ç/g, 'C')
      .replace(/ñ/g, 'n')
      .replace(/Ñ/g, 'N');

    // Remove qualquer outro caractere não-ASCII (mantém espaço, letras, dígitos, pontuação básica e quebras de linha)
    str = str.replace(/[^\x20-\x7E\r\n\t]/g, '');
  }

  return str;
}

export function htmlToEscPosBytes(htmlContent: string, customConfig?: Partial<PrinterAdvancedConfig>): Uint8Array {
  const cfg = { ...getPrinterAdvancedConfig(), ...customConfig };

  const temp = document.createElement('div');
  temp.innerHTML = htmlContent;
  const rawText = temp.textContent || temp.innerText || '';
  const cleanText = sanitizeTextForPrinter(rawText, cfg);

  const bytes: number[] = [];

  // Reset ESC @
  if (cfg.resetBeforePrint) {
    bytes.push(0x1B, 0x40);
  }

  // CodePage
  if (cfg.encoding === 'cp860') {
    bytes.push(0x1B, 0x74, 0x03); // CP860 Português
  } else if (cfg.encoding === 'cp850') {
    bytes.push(0x1B, 0x74, 0x02); // CP850 Multilingual
  } else {
    bytes.push(0x1B, 0x74, 0x00); // CP437 Standard ASCII
  }

  // Line spacing
  if (cfg.lineSpacing === 'compact') {
    bytes.push(0x1B, 0x33, 0x18); // Compacto 24 dots
  } else {
    bytes.push(0x1B, 0x32); // Padrão 30 dots (ESC 2)
  }

  // Encode text
  const encoder = new TextEncoder();
  const textBytes = encoder.encode(cleanText + '\n');
  for (let i = 0; i < textBytes.length; i++) {
    bytes.push(textBytes[i]);
  }

  // Extra line feeds para permitir rasgar o papel na régua serrilhada
  const feedCount = Math.max(1, cfg.extraFeedLines);
  for (let i = 0; i < feedCount; i++) {
    bytes.push(0x0A);
  }

  // Cut paper se a impressora tiver guilhotina mecânica
  if (cfg.cutPaper) {
    bytes.push(0x1D, 0x56, 0x41, 0x03);
  }

  return new Uint8Array(bytes);
}

export async function executePrint(htmlContent: string): Promise<void> {
  // 1. If Bluetooth printer is connected, print via Web Bluetooth ESC/POS
  if (activeBluetoothCharacteristic) {
    try {
      const bytes = htmlToEscPosBytes(htmlContent);
      const chunkSize = 128;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        const chunk = bytes.slice(i, i + chunkSize);
        if (activeBluetoothCharacteristic.properties.writeWithoutResponse) {
          await activeBluetoothCharacteristic.writeValueWithoutResponse(chunk);
        } else {
          await activeBluetoothCharacteristic.writeValue(chunk);
        }
      }
      return;
    } catch (err) {
      throw err;
    }
  }

  // 2. If Serial/USB printer is connected, print via Web Serial ESC/POS
  if (activeSerialPort && activeSerialPort.writable) {
    try {
      const writer = activeSerialPort.writable.getWriter();
      const bytes = htmlToEscPosBytes(htmlContent);
      try { await writer.write(bytes); } finally { writer.releaseLock(); }
      return;
    } catch (err) {
      throw err;
    }
  }



  // 4. System / Browser printer fallback (Works for all Bluetooth/Wi-Fi/USB printers paired in Windows/Android/Mac OS)
  const fullHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Imprimir Comanda - Me Gusta Hambúrgueria</title>
        <style>
          @page {
            margin: 0;
          }
          html, body {
            margin: 0;
            padding: 0;
            background: #ffffff;
            color: #000000;
            font-family: 'Courier New', Courier, monospace;
            font-size: 12px;
            line-height: 1.2;
            width: 100%;
          }
          body {
            padding: 2mm;
            max-width: 80mm;
          }
          table {
            width: 100%;
            border-collapse: collapse;
          }
          @media print {
            body {
              padding: 0;
              margin: 0;
            }
          }
        </style>
      </head>
      <body>
        ${htmlContent}
      </body>
    </html>
  `;

  if (window.location.hostname === 'appassets.androidplatform.net') {
    if (window.prompt('megusta-print-v1', fullHtml) !== 'ok') throw Error('Impressão indisponível')
    return
  }
  // 1. Primary Method: Hidden Print IFrame
  try {
    let iframe = document.getElementById('print-receipt-iframe') as HTMLIFrameElement | null;
    if (iframe) {
      try {
        document.body.removeChild(iframe);
      } catch (e) {
        console.warn('Could not remove old print iframe:', e);
      }
    }

    iframe = document.createElement('iframe');
    iframe.id = 'print-receipt-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0px';
    iframe.style.height = '0px';
    iframe.style.border = 'none';
    iframe.style.visibility = 'hidden';

    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document || iframe.contentDocument;
    if (doc) {
      doc.open();
      doc.write(fullHtml);
      doc.close();

      await new Promise(resolve=>setTimeout(resolve,250))
      if(!iframe.contentWindow)throw Error('Janela de impressão indisponível')
      iframe.contentWindow.focus()
      iframe.contentWindow.print()
      return;
    }
  } catch (err) {
    throw err;
  }

  // Fallback
  fallbackWindowPrint(fullHtml, htmlContent);
}

function fallbackWindowPrint(fullHtml: string, rawContent: string): void {
  try {
    const printWin = window.open('', '_blank', 'width=450,height=600');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(fullHtml);
      printWin.document.close();
      printWin.focus();
      setTimeout(() => {
        printWin.print();
        printWin.close();
      }, 300);
      return;
    }
  } catch (err) {
    console.warn('Window popup blocked or failed:', err);
  }

  // Direct DOM area fallback
  let printArea = document.getElementById('thermal-print-area');
  if (!printArea) {
    printArea = document.createElement('div');
    printArea.id = 'thermal-print-area';
    document.body.appendChild(printArea);
  }
  printArea.innerHTML = rawContent;
  setTimeout(() => {
    window.print();
  }, 100);
}


// --- TEXT FORMATTING HELPERS ---
function removeDiacritics(str: string): string {
  return str.normalize("NFD").replace(/[̀-ͯ]/g, "");
}
const WIDTH = 32;

function padRight(str: string, len: number, char = ' '): string {
  return str.length >= len ? str : str + char.repeat(len - str.length);
}

function padLeft(str: string, len: number, char = ' '): string {
  return str.length >= len ? str : char.repeat(len - str.length) + str;
}

function centerText(str: string, len: number, char = ' '): string {
  if (str.length >= len) return str;
  const pad = Math.floor((len - str.length) / 2);
  return char.repeat(pad) + str + char.repeat(len - str.length - pad);
}

function justifyLeftRight(left: string, right: string, len: number, char = ' '): string {
  const spaces = len - left.length - right.length;
  if (spaces > 0) {
    return left + char.repeat(spaces) + right;
  }
  return left + ' ' + right;
}

function justifyLeftRightWrap(left: string, right: string, len: number): string {
  if (left.length + right.length > len) {
    return left + '\n' + padLeft(right, len);
  }
  return justifyLeftRight(left, right, len);
}

function escPosWrap(plainText: string): string {
  return `<pre style="font-family: 'Courier New', Courier, monospace; font-size: 11px; white-space: pre-wrap; word-wrap: break-word; line-height: 1.1; margin: 0; padding: 0; max-width: 280px;">${plainText.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}</pre>`;
}

export function generateOrderReceiptHtml(order: Order, duplicate=false): string {
  const paper = typeof window !== 'undefined' ? localStorage.getItem('printer_paper_width') : '58mm';
  const WIDTH = paper === '80mm' ? 42 : 32;

  const isMesa = order.origin.toLowerCase().includes('mesa');
  const isDelivery = order.origin.toLowerCase().includes('delivery');
  const isBalcao = !isMesa && !isDelivery;

  let lines: string[] = duplicate ? [centerText('*** SEGUNDA VIA ***', WIDTH)] : [];

  if (isMesa) {
    // 1. PEDIDO DE MESA (identifica número da mesa, nome do cliente e itens)
    lines.push(centerText('================================', WIDTH));
    lines.push(centerText('MeGusta', WIDTH));
    lines.push(centerText('hamburgueria', WIDTH));
    lines.push(centerText('================================', WIDTH));
    lines.push(centerText(`ORDEM DE CHEGADA: #${padOrderId(order.id)}`, WIDTH));
    lines.push(centerText(`[MESA] ${order.origin.toUpperCase()}`, WIDTH));
    lines.push(centerText('================================', WIDTH));
    lines.push(`Comanda: #${padOrderId(order.id)}`);
    lines.push(`Data/Hora: ${order.dateTime || new Date().toLocaleString('pt-BR')}`);
    lines.push(`Cliente: ${order.clientName.toUpperCase()}`);
    if (order.customerLabel) lines.push(order.customerLabel);
    if (order.subComandaCode) {
      lines.push(`Sub-comanda: ${order.subComandaCode}`);
    }
    lines.push('-'.repeat(WIDTH));
    lines.push('ITENS DO PEDIDO:');
    lines.push('-'.repeat(WIDTH));
    order.items.forEach((item) => {
      lines.push(`${item.quantity}x ${item.name}`);
      if (item.comboDetails) {
        if (item.comboDetails.fries) {
          lines.push('   * [COMBO] Batata Frita: INCLUSA');
        }
        if (item.comboDetails.drinkName) {
          lines.push(`   * [COMBO] Bebida: ${item.comboDetails.drinkName}`);
        }
      }
      if (item.addons && item.addons.length > 0) {
        item.addons.forEach((a) => {
          lines.push(`   + ${a.quantity}x ${a.name}`);
        });
      }
      if (item.notes) {
        lines.push(`   OBS: ${item.notes}`);
      }
    });
    if (order.obs) {
      lines.push('-'.repeat(WIDTH));
      lines.push(`OBS GERAL: ${order.obs}`);
    }
    lines.push('================================');
    lines.push(centerText('Via de Preparacao - Balcao', WIDTH));

  } else if (isBalcao) {
    // 2. RETIRADA NO BALCÃO (identifica cliente com nome e número para avisar que está pronto)
    lines.push(centerText('================================', WIDTH));
    lines.push(centerText('MeGusta', WIDTH));
    lines.push(centerText('hamburgueria', WIDTH));
    lines.push(centerText('================================', WIDTH));
    lines.push(centerText(`ORDEM DE CHEGADA: #${padOrderId(order.id)}`, WIDTH));
    lines.push(centerText('RETIRADA NO BALCAO', WIDTH));
    lines.push(centerText('================================', WIDTH));
    lines.push(`CLIENTE: ${order.clientName.toUpperCase()}`);
    if (order.customerLabel) lines.push(order.customerLabel);
    if (order.deliveryDetails?.phone) {
      lines.push(`Contato: ${order.deliveryDetails.phone}`);
    }
    lines.push(`Data/Hora: ${order.dateTime || new Date().toLocaleString('pt-BR')}`);
    lines.push(`Status Pgto: ${order.paid ? '*** PAGO ***' : 'PENDENTE NO BALCAO'}`);
    lines.push(`Forma Pgto: ${order.paymentMethod}`);
    lines.push('-'.repeat(WIDTH));
    lines.push('ITENS DO PEDIDO:');
    lines.push('-'.repeat(WIDTH));
    order.items.forEach((item) => {
      lines.push(`${item.quantity}x ${item.name}`);
      if (item.comboDetails) {
        if (item.comboDetails.fries) {
          lines.push('   * [COMBO] Batata Frita: INCLUSA');
        }
        if (item.comboDetails.drinkName) {
          lines.push(`   * [COMBO] Bebida: ${item.comboDetails.drinkName}`);
        }
      }
      if (item.addons && item.addons.length > 0) {
        item.addons.forEach((a) => {
          lines.push(`   + ${a.quantity}x ${a.name}`);
        });
      }
      if (item.notes) {
        lines.push(`   OBS: ${item.notes}`);
      }
    });
    if (order.obs) {
      lines.push('-'.repeat(WIDTH));
      lines.push(`OBS DO PEDIDO: ${order.obs}`);
    }
    lines.push('-'.repeat(WIDTH));
    lines.push(justifyLeftRight('TOTAL:', formatCurrency(order.total), WIDTH));
    lines.push('================================');
    lines.push(centerText('(!) AVISAR CLIENTE QUANDO PRONTO', WIDTH));

  } else {
    // 3. CARDÁPIO & DELIVERY (slogan da hamburgueria com MeGusta em cima e hamburgueria em baixo centralizados)
    lines.push(centerText('================================', WIDTH));
    lines.push(centerText('MeGusta', WIDTH));
    lines.push(centerText('hamburgueria', WIDTH));
    lines.push(centerText('O Verdadeiro Sabor Artesanal', WIDTH));
    lines.push(centerText('Tv. Florival Nogueira da Silva, 253', WIDTH));
    lines.push(centerText('Sol Nascente - Vigia-PA', WIDTH));
    lines.push(centerText('Tel: (91) 9 8586-8931', WIDTH));
    lines.push(centerText('================================', WIDTH));
    lines.push(centerText(`ORDEM DE CHEGADA: #${padOrderId(order.id)}`, WIDTH));
    lines.push(centerText('COMANDA DE DELIVERY', WIDTH));
    lines.push(centerText('================================', WIDTH));
    lines.push(`Data/Hora: ${order.dateTime || new Date().toLocaleString('pt-BR')}`);
    lines.push(`Cliente: ${order.clientName.toUpperCase()}`);
    if (order.customerLabel) lines.push(order.customerLabel);
    if (order.deliveryDetails?.phone) {
      lines.push(`Contato: ${order.deliveryDetails.phone}`);
    }
    if (order.deliveryDetails?.neighborhood) {
      lines.push(`Bairro: ${order.deliveryDetails.neighborhood}`);
    }
    lines.push('-'.repeat(WIDTH));
    lines.push('PRODUTOS PEDIDOS:');
    lines.push('-'.repeat(WIDTH));
    order.items.forEach((item) => {
      lines.push(`${item.quantity}x ${item.name}`);
      if (item.comboDetails) {
        if (item.comboDetails.fries) {
          lines.push('   * [COMBO] Batata Frita: INCLUSA');
        }
        if (item.comboDetails.drinkName) {
          lines.push(`   * [COMBO] Bebida: ${item.comboDetails.drinkName}`);
        }
      }
      if (item.addons && item.addons.length > 0) {
        item.addons.forEach((a) => {
          lines.push(`   + ${a.quantity}x ${a.name}`);
        });
      }
      if (item.notes) {
        lines.push(`   OBS: ${item.notes}`);
      }
    });
    if (order.obs) {
      lines.push('-'.repeat(WIDTH));
      lines.push(`OBS DO PEDIDO: ${order.obs}`);
    }
    lines.push('-'.repeat(WIDTH));
    lines.push(justifyLeftRight('Forma Pgto:', order.paymentMethod, WIDTH));
    if (!order.paid && order.paymentMethod.startsWith('Cartão')) lines.push(centerText('*** LEVAR A MAQUININHA ***', WIDTH));
    if (!order.paid && order.paymentMethod==='Dinheiro' && !order.changeGiven) lines.push('SEM TROCO');
    if (order.deliveryDetails?.deliveryFee) {
      lines.push(justifyLeftRight('Taxa Entrega:', formatCurrency(order.deliveryDetails.deliveryFee), WIDTH));
    }
    lines.push(justifyLeftRight('VALOR TOTAL:', formatCurrency(order.total), WIDTH));
    lines.push(justifyLeftRight('Status Pgto:', order.paid ? 'PAGO' : 'RECEBER NA ENTREGA', WIDTH));
    if (order.amountReceived) {
      lines.push(justifyLeftRight('Troco para:', formatCurrency(order.amountReceived), WIDTH));
      if (order.changeGiven) {
        lines.push(justifyLeftRight('Seu Troco:', formatCurrency(order.changeGiven), WIDTH));
      }
    }
    lines.push('================================');
    lines.push(centerText('(Dados de rota no app entregador)', WIDTH));
    lines.push(centerText('Bom Apetite - MeGusta hamburgueria', WIDTH));
  }

  return escPosWrap(lines.join('\n'));
}

type PrintResult = {success:boolean, method:string}
let tail=Promise.resolve()
const activeJobs=new Set<number>()
const prefix='mg:print-check:'
const checks=new Set<number>()
const sent=new Set<number>()
export function paperChecks(){
  const ids=new Set(checks)
  try{
    for(const key of Object.keys(localStorage)){
      if(key.startsWith(prefix))ids.add(Number(key.slice(prefix.length)))
    }
  }catch{}
  return ids
}

export function queuePrint<T>(job:()=>Promise<T>):Promise<T>{
  const next=tail.then(job)
  tail=next.then(()=>{},()=>{})
  return next
}

function updateCheck(id:number,pending:boolean){
  if(pending) checks.add(id)
  else checks.delete(id)
  try {
    if(pending)localStorage.setItem(prefix+id,'1')
    else localStorage.removeItem(prefix+id)
    checks.delete(id)
  }catch{ /* In-memory warning remains available. */ }
  window.dispatchEvent?.(new Event('mg:print-check'))
}
export function flagPaperCheck(id:number){updateCheck(id,true)}
export function confirmPaper(id:number){updateCheck(id,false)}
export function needsPaperCheck(id:number){
  try{return checks.has(id)||localStorage.getItem(prefix+id)==='1'}
  catch{return checks.has(id)}
}
export function printing(id:number){return activeJobs.has(id)}

async function sendTicket(order:Order):Promise<PrintResult>{
  const {defaultPrinterService:service}=await import('./PrinterService')
  if(service.checkStatus().isConnected || localStorage.getItem('last_connected_printer_id')){
    const result=await service.printOrder(order)
    return {success:result.success,method:'bluetooth'}
  }
  await executePrint(generateOrderReceiptHtml(order))
  // The OS can acknowledge opening a dialog even if the operator cancels.
  return {success:true,method:'system'}
}

export async function printIncomingOrder(order:Order):Promise<PrintResult>{
  if(sent.has(order.id))return {success:true,method:'already-sent'}
  if(activeJobs.has(order.id)||needsPaperCheck(order.id))return {success:false,method:'pending'}
  activeJobs.add(order.id)
  updateCheck(order.id,true)
  try {
    const result=await queuePrint(()=>sendTicket(order))
    if(result.success){
      sent.add(order.id)
      if(sent.size>500)sent.delete(sent.values().next().value!)
    }
    if(result.success && result.method==='bluetooth')confirmPaper(order.id)
    return result
  }catch{
    return {success:false,method:'error'}
  }finally{
    activeJobs.delete(order.id)
    window.dispatchEvent?.(new Event('mg:print-check'))
  }
}

export async function autoPrintSubComanda(
  tableNumber: string,
  clientName: string,
  subComandaCode: string,
  items: OrderItem[]
): Promise<{ success: boolean; method: string }> {
  if (typeof window !== 'undefined') {
    const isEnabled = localStorage.getItem('auto_print_enabled') !== 'false';
    if (!isEnabled) {
      return { success: false, method: 'disabled' };
    }
  }

  const html = generateTableSubComandaHtml(tableNumber, clientName, subComandaCode, items);

  return queuePrint(async ()=>{
    try{
      const {defaultPrinterService:service}=await import('./PrinterService')
      if(service.checkStatus().isConnected || localStorage.getItem('last_connected_printer_id')){
        const result=await service.printHtml(html)
        return {success:result.success,method:'bluetooth'}
      }
      await executePrint(html)
      return {success:true,method:'system'}
    }catch{return {success:false,method:'error'}}
  })
}

export function generateTableSubComandaHtml(
  tableNumber: string,
  clientName: string,
  subComandaCode: string,
  items: OrderItem[]
): string {
  let lines: string[] = [];
  
  lines.push(centerText(RESTAURANT_INFO.name, WIDTH));
  lines.push(centerText('*** COMANDA DE PREPARAÇÃO ***', WIDTH));
  lines.push('');
  lines.push(centerText(`MESA ${tableNumber} — CLIENTE: ${clientName.toUpperCase()}`, WIDTH));
  lines.push(centerText(`CODE: ${subComandaCode}`, WIDTH));
  lines.push('');
  
  const now = new Date();
  const dateTimeStr = now.toLocaleDateString('pt-BR') + ' - ' + now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  lines.push(`Data/Hora: ${dateTimeStr}`);
  lines.push('-'.repeat(WIDTH));
  
  lines.push('NOVOS ITENS SOLICITADOS:');
  lines.push('-'.repeat(WIDTH));
  
  items.forEach(item => {
    lines.push(`${item.quantity}x ${item.name}`);
    if (item.comboDetails) {
      if (item.comboDetails.fries) {
        lines.push('   * [COMBO] Batata Frita: INCLUSA');
      }
      if (item.comboDetails.drinkName) {
        lines.push(`   * [COMBO] Bebida: ${item.comboDetails.drinkName}`);
      }
    }
    if (item.addons && item.addons.length > 0) {
      item.addons.forEach(a => {
        lines.push(`   + ${a.quantity}x ${a.name}`);
      });
    }
    if (item.notes) {
      lines.push(`   OBS: ${item.notes}`);
    }
  });
  
  lines.push('-'.repeat(WIDTH));
  lines.push(centerText('Via de preparação', WIDTH));
  
  return escPosWrap(lines.join('\\n'));
}

export function generateTableBillHtml(
  table: Table,
  paymentMethod: string,
  amountReceived?: number,
  changeGiven?: number,
  confirmedTotal?: number
): string {
  const total = confirmedTotal ?? table.items.reduce((acc, i) => acc + (i.price + (i.addons || []).reduce((v,a)=>v+a.price*a.quantity,0)) * i.quantity, 0);
  let lines: string[] = [];
  
  lines.push(centerText(`🍔 ${RESTAURANT_INFO.name.toUpperCase()} 🍔`, WIDTH));
  lines.push(centerText(`${RESTAURANT_INFO.address} - ${RESTAURANT_INFO.neighborhood}`, WIDTH));
  lines.push(centerText(`Contato: ${RESTAURANT_INFO.phone}`, WIDTH));
  lines.push('-'.repeat(WIDTH));
  
  lines.push(centerText(`CONTA CONSOLIDADA — MESA ${table.number}`, WIDTH));
  lines.push(`Cliente: ${table.clientName.toUpperCase()}`);
  lines.push(`Total de Comandas: ${table.subComandas.length}`);
  lines.push('-'.repeat(WIDTH));
  
  lines.push('CONSUMO TOTAL DA MESA:');
  table.items.forEach(item => {
    const itemTotal = item.price * item.quantity;
    const addonsTotal = (item.addons || []).reduce((sum, a) => sum + (a.price * a.quantity), 0) * item.quantity;
    lines.push(justifyLeftRightWrap(`${item.quantity}x ${item.name}`, formatCurrency(itemTotal + addonsTotal), WIDTH));
    if (item.comboDetails?.drinkName) lines.push('   Bebida: '+item.comboDetails.drinkName)
    if (item.addons && item.addons.length > 0) {
      item.addons.forEach(a => {
        lines.push(justifyLeftRightWrap(`   + ${a.quantity}x ${a.name}`, formatCurrency(a.price * a.quantity), WIDTH));
      });
    }
  });
  
  lines.push('_'.repeat(WIDTH));
  lines.push(padLeft(`TOTAL CONTA: ${formatCurrency(total)}`, WIDTH));
  lines.push('-'.repeat(WIDTH));
  
  lines.push(justifyLeftRight('Pagamento:', paymentMethod, WIDTH));
  if (amountReceived) lines.push(justifyLeftRight('Valor Recebido:', formatCurrency(amountReceived), WIDTH));
  if (changeGiven) lines.push(justifyLeftRight('Troco Devido:', formatCurrency(changeGiven), WIDTH));
  
  lines.push('_'.repeat(WIDTH));
  lines.push(centerText('Volte Sempre!', WIDTH));
  lines.push(centerText(RESTAURANT_INFO.name, WIDTH));
  
  return escPosWrap(lines.join('\\n'));
}

export function generateFitaDeCaixaHtml(orders: Order[]): string {
  const finishedOrders = orders.filter((o) => o.status === 'Finalizado');
  const canceledOrders = orders.filter((o) => o.status === 'Cancelado');
  const totalRevenue = finishedOrders.reduce((acc, o) => acc + o.total, 0);
  
  const now = new Date();
  const dateTimeStr = now.toLocaleDateString('pt-BR') + ' - ' + now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  
  let lines: string[] = [];
  lines.push(centerText(RESTAURANT_INFO.name, WIDTH));
  lines.push(centerText('*** FITA DE CAIXA / VENDAS ***', WIDTH));
  lines.push('');
  lines.push(`Gerado em: ${dateTimeStr}`);
  lines.push(`Pedidos: ${orders.length} (${finishedOrders.length} Concl, ${canceledOrders.length} Canc)`);
  lines.push('-'.repeat(WIDTH));
  
  orders.forEach(o => {
    const isCanceled = o.status === 'Cancelado';
    const statusTag = isCanceled ? '[CANC]' : '';
    lines.push(justifyLeftRightWrap(`#${padOrderId(o.id)} ${o.origin} ${statusTag}`, formatCurrency(o.total), WIDTH));
  });
  
  lines.push('-'.repeat(WIDTH));
  lines.push(padLeft(`FATURAMENTO LIQUIDO: ${formatCurrency(totalRevenue)}`, WIDTH));
  
  return escPosWrap(lines.join('\\n'));
}

export function generateAcertoMensalHtml(
  monthLabel: string,
  orders: Order[]
): string {
  const finishedOrders = orders.filter((o) => o.status === 'Finalizado');
  const canceledOrders = orders.filter((o) => o.status === 'Cancelado');

  const totalGross = finishedOrders.reduce((acc, o) => acc + o.total, 0);

  const paymentTotals: Record<string, number> = {
    PIX: 0,
    'Cartão de Crédito': 0,
    'Cartão de Débito': 0,
    Dinheiro: 0,
  };

  finishedOrders.forEach((o) => {
    paymentTotals[o.paymentMethod] = (paymentTotals[o.paymentMethod] || 0) + o.total;
  });

  const now = new Date();
  const dateTimeStr =
    now.toLocaleDateString('pt-BR', { timeZone: 'America/Belem' }) +
    ' — ' +
    now.toLocaleTimeString('pt-BR', { timeZone: 'America/Belem', hour: '2-digit', minute: '2-digit' });

  return `
    <div style="font-family: Arial, sans-serif; padding: 10px; max-width: 600px; margin: 0 auto; color: #111;">
      <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 12px;">
        <h2 style="margin: 0; font-size: 18px;">🍔 ${RESTAURANT_INFO.name}</h2>
        <p style="margin: 2px 0; font-size: 10px; color: #555;">${RESTAURANT_INFO.address} — ${RESTAURANT_INFO.neighborhood}</p>
        <h3 style="margin: 8px 0 0 0; font-size: 15px; text-transform: uppercase;">RELATÓRIO DE ACERTO DE CONTAS MENSAL</h3>
        <span style="font-size: 12px; font-weight: bold; color: #d97706;">REFERÊNCIA: ${monthLabel.toUpperCase()}</span>
      </div>

      <div style="font-size: 10px; margin-bottom: 12px; background: #f9f9f9; padding: 8px; border-radius: 6px; border: 1px solid #ddd;">
        <strong>Emissão:</strong> ${dateTimeStr} (Horário do Pará)<br>
        <strong>Responsável:</strong> Administrador Master
      </div>

      <h4 style="margin: 12px 0 6px 0; font-size: 12px; border-bottom: 1px solid #000; padding-bottom: 3px;">RESUMO FINANCEIRO DAS VENDAS CONCLUÍDAS</h4>
      <table style="width: 100%; font-size: 10px; border-collapse: collapse; margin-bottom: 12px;">
        <tr style="border-bottom: 1px solid #eee;">
          <td style="padding: 4px 0;">⚡ PIX:</td>
          <td style="text-align: right; font-weight: bold;">${formatCurrency(paymentTotals['PIX'])}</td>
        </tr>
        <tr style="border-bottom: 1px solid #eee;">
          <td style="padding: 4px 0;">💳 Cartão de Crédito:</td>
          <td style="text-align: right; font-weight: bold;">${formatCurrency(paymentTotals['Cartão de Crédito'])}</td>
        </tr>
        <tr style="border-bottom: 1px solid #eee;">
          <td style="padding: 4px 0;">💳 Cartão de Débito:</td>
          <td style="text-align: right; font-weight: bold;">${formatCurrency(paymentTotals['Cartão de Débito'])}</td>
        </tr>
        <tr style="border-bottom: 1px solid #eee;">
          <td style="padding: 4px 0;">💵 Dinheiro (Espécie):</td>
          <td style="text-align: right; font-weight: bold;">${formatCurrency(paymentTotals['Dinheiro'])}</td>
        </tr>
        <tr style="border-top: 2px solid #000; font-size: 12px; font-weight: bold;">
          <td style="padding: 6px 0;">TOTAL FATURADO (LÍQUIDO):</td>
          <td style="text-align: right; color: #16a34a;">${formatCurrency(totalGross)}</td>
        </tr>
      </table>

      <h4 style="margin: 12px 0 6px 0; font-size: 12px; border-bottom: 1px solid #000; padding-bottom: 3px;">MÉTRICAS DE ATENDIMENTO</h4>
      <div style="font-size: 10px; margin-bottom: 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
        <div style="background: #eef2ff; padding: 8px; border-radius: 6px;">
          <strong>Pedidos Concluídos:</strong> ${finishedOrders.length}
        </div>
        <div style="background: #fef2f2; padding: 8px; border-radius: 6px; color: #991b1b;">
          <strong>Pedidos Cancelados:</strong> ${canceledOrders.length} (R$ 0,00 somados)
        </div>
      </div>

      ${
        canceledOrders.length > 0
          ? `
        <h4 style="margin: 12px 0 6px 0; font-size: 12px; color: #b91c1c; border-bottom: 1px solid #fca5a5; padding-bottom: 3px;">AUDITORIA DE PEDIDOS CANCELADOS NO MÊS</h4>
        <table style="width: 100%; font-size: 10px; border-collapse: collapse; margin-bottom: 12px; color: #555;">
          <thead>
            <tr style="border-bottom: 1px solid #ccc; text-align: left;">
              <th>Ped #</th>
              <th>Data</th>
              <th>Cliente</th>
              <th>Motivo do Cancelamento</th>
            </tr>
          </thead>
          <tbody>
            ${canceledOrders
              .map(
                (co) => `
              <tr style="border-bottom: 1px solid #eee;">
                <td style="padding: 3px 0;">#${padOrderId(co.id)}</td>
                <td>${co.dateTime}</td>
                <td>${co.clientName}</td>
                <td style="color: #b91c1c;">${co.obs || 'Sem motivo registrado'}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `
          : ''
      }

      <div style="margin-top: 24px; text-align: center; border-top: 1px solid #ccc; padding-top: 8px; font-size: 10px; color: #777;">
        Relatório Oficial de Fechamento de Contas • Cardoso'sSystem®<br>
        Me Gusta Hambúrgueria
      </div>
    </div>
  `;
}

export function generateOrderText(order: Order): string {
  let lines: string[] = [];
  
  lines.push(`🍔 *${RESTAURANT_INFO.name.toUpperCase()}* 🍔`);
  lines.push(`Pedido: #${padOrderId(order.id)} (${order.origin})`);
  if (order.protocol) lines.push(`Protocolo: ${order.protocol}`);
  if (order.paid) lines.push(`*** PAGO VIA ${order.paymentMethod.toUpperCase()} ***`);
  lines.push(`Data: ${order.dateTime}`);
  lines.push(`Cliente: *${order.clientName}*`);
  if ((order as any).customerPhone) lines.push(`Tel: ${(order as any).customerPhone}`);
  lines.push('--------------------------------');
  
  order.items.forEach(item => {
    const itemTotal = item.price * item.quantity;
    const addonsTotal = (item.addons || []).reduce((sum, a) => sum + (a.price * a.quantity), 0) * item.quantity;
    
    lines.push(`*${item.quantity}x ${item.name}* - ${formatCurrency(itemTotal + addonsTotal)}`);
    if (item.comboDetails?.drinkName) lines.push("  Bebida: "+item.comboDetails.drinkName)
    
    if (item.addons && item.addons.length > 0) {
      item.addons.forEach(a => {
        lines.push(`  + ${a.quantity}x ${a.name} (${formatCurrency(a.price * a.quantity)})`);
      });
    }
    if (item.notes) {
      lines.push(`  OBS: ${item.notes}`);
    }
  });
  
  if (order.obs) {
    lines.push('--------------------------------');
    lines.push(`*OBS DO PEDIDO:* ${order.obs}`);
  }
  
  lines.push('--------------------------------');
  
  const itemsTotal = order.items.reduce((sum, item) => {
    const addTotal = (item.addons || []).reduce((s, a) => s + (a.price * a.quantity), 0) * item.quantity;
    return sum + (item.price * item.quantity) + addTotal;
  }, 0);
  
  lines.push(`Subtotal: ${formatCurrency(itemsTotal)}`);
  if ((order as any).deliveryFee > 0) lines.push(`Taxa de Entrega: ${formatCurrency((order as any).deliveryFee)}`);
  if ((order as any).discount && (order as any).discount > 0) lines.push(`Desconto: -${formatCurrency((order as any).discount)}`);
  
  lines.push(`*TOTAL: ${formatCurrency(order.total)}*`);
  lines.push('--------------------------------');
  lines.push(`Pagamento: ${order.paymentMethod}`);
  
  if (order.origin === 'Delivery' && (order as any).deliveryAddress) {
    lines.push('--------------------------------');
    lines.push('*ENDEREÇO DE ENTREGA:*');
    const parts = [
      (order as any).deliveryAddress.street,
      (order as any).deliveryAddress.number,
      (order as any).deliveryAddress.neighborhood,
      (order as any).deliveryAddress.complement,
      (order as any).deliveryAddress.reference
    ].filter(Boolean);
    lines.push(parts.join(', '));
  }
  
  return lines.join('\n');
}
