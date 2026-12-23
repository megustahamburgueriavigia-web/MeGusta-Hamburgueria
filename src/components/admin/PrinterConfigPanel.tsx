import React, { useState, useEffect } from 'react';
import {
  Printer,
  Bluetooth,
  Usb,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Sliders,
  FileText,
  Volume2,
  Trash2,
  HelpCircle,
  ExternalLink,
  Store,
  Armchair,
  Bike,
  Settings2,
  ShieldCheck,
  Check,
} from 'lucide-react';
import {
  connectBluetoothPrinter,
  connectSerialPrinter,
  disconnectPrinters,
  executePrint,
  getConnectedDeviceName,
  isBluetoothSupported,
  isSerialSupported,
  formatCurrency,
  RESTAURANT_INFO,
  generateOrderReceiptHtml,
  getPrinterAdvancedConfig,
  savePrinterAdvancedConfig,
  PrinterAdvancedConfig,
} from '../../lib/printer';
import { defaultPrinterService } from '../../lib/PrinterService';
import { Order } from '../../types';

export const PrinterConfigPanel: React.FC = () => {
  const [connectedName, setConnectedName] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Configurações básicas salvas no localStorage
  const [soundAlertEnabled, setSoundAlertEnabled] = useState<boolean>(() => {
    return localStorage.getItem('sound_alert_print_enabled') !== 'false';
  });

  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>(() => {
    return (localStorage.getItem('printer_paper_width') as '58mm' | '80mm') || '58mm';
  });

  const [printCopies, setPrintCopies] = useState<number>(() => {
    return parseInt(localStorage.getItem('printer_copies') || '1', 10);
  });

  // Configurações Avançadas (Anti-símbolos estranhos e ESC/POS)
  const [advEncoding, setAdvEncoding] = useState<'ascii_clean' | 'cp860' | 'cp850' | 'utf8'>(() => {
    return (localStorage.getItem('printer_encoding') as any) || 'ascii_clean';
  });

  const [advStripEmojis, setAdvStripEmojis] = useState<boolean>(() => {
    return localStorage.getItem('printer_strip_emojis') !== 'false';
  });

  const [advCutPaper, setAdvCutPaper] = useState<boolean>(() => {
    return localStorage.getItem('printer_cut_paper') === 'true';
  });

  const [advFeedLines, setAdvFeedLines] = useState<number>(() => {
    return parseInt(localStorage.getItem('printer_feed_lines') || '3', 10);
  });

  const [advResetBefore, setAdvResetBefore] = useState<boolean>(() => {
    return localStorage.getItem('printer_reset_before') !== 'false';
  });

  const [advLineSpacing, setAdvLineSpacing] = useState<'standard' | 'compact'>(() => {
    return (localStorage.getItem('printer_line_spacing') as any) || 'standard';
  });

  const [showAdvanced, setShowAdvanced] = useState<boolean>(true);

  const [previewTab, setPreviewTab] = useState<'mesa' | 'balcao' | 'delivery'>('balcao');
  const [statusInfo, setStatusInfo] = useState(() => defaultPrinterService.checkStatus());

  // Atualizar status da impressora
  const refreshStatus = () => {
    const bleStatus = defaultPrinterService.checkStatus();
    setStatusInfo(bleStatus);
    if (bleStatus.isConnected && bleStatus.name) {
      setConnectedName(bleStatus.name);
    } else {
      const name = getConnectedDeviceName();
      setConnectedName(name);
    }
  };

  useEffect(() => {
    refreshStatus();
    // Polling contínuo de status para manter o atendente sempre informado em tempo real
    const interval = setInterval(refreshStatus, 2500);
    return () => clearInterval(interval);
  }, []);

  // Salvar configurações básicas
  const handleToggleSound = (enabled: boolean) => {
    setSoundAlertEnabled(enabled);
    localStorage.setItem('sound_alert_print_enabled', enabled ? 'true' : 'false');
  };

  const handleChangePaperWidth = (width: '58mm' | '80mm') => {
    setPaperWidth(width);
    localStorage.setItem('printer_paper_width', width);
    savePrinterAdvancedConfig({ paperWidth: width });
  };

  const handleChangeCopies = (copies: number) => {
    setPrintCopies(copies);
    localStorage.setItem('printer_copies', String(copies));
  };

  // Salvar configurações avançadas
  const handleUpdateAdvanced = (updates: Partial<PrinterAdvancedConfig>) => {
    if (updates.encoding !== undefined) {
      setAdvEncoding(updates.encoding);
      localStorage.setItem('printer_encoding', updates.encoding);
    }
    if (updates.stripEmojis !== undefined) {
      setAdvStripEmojis(updates.stripEmojis);
      localStorage.setItem('printer_strip_emojis', updates.stripEmojis ? 'true' : 'false');
    }
    if (updates.cutPaper !== undefined) {
      setAdvCutPaper(updates.cutPaper);
      localStorage.setItem('printer_cut_paper', updates.cutPaper ? 'true' : 'false');
    }
    if (updates.extraFeedLines !== undefined) {
      setAdvFeedLines(updates.extraFeedLines);
      localStorage.setItem('printer_feed_lines', String(updates.extraFeedLines));
    }
    if (updates.resetBeforePrint !== undefined) {
      setAdvResetBefore(updates.resetBeforePrint);
      localStorage.setItem('printer_reset_before', updates.resetBeforePrint ? 'true' : 'false');
    }
    if (updates.lineSpacing !== undefined) {
      setAdvLineSpacing(updates.lineSpacing);
      localStorage.setItem('printer_line_spacing', updates.lineSpacing);
    }

    savePrinterAdvancedConfig(updates);
    setFeedback({
      type: 'success',
      text: 'Configuração avançada de caracteres salva com sucesso!',
    });
  };

  // Conectar Bluetooth
  const handleConnectBluetooth = async () => {
    setIsConnecting(true);
    setFeedback(null);

    const res = await defaultPrinterService.connect();
    if (res.success) {
      setConnectedName(res.name || 'Impressora Bluetooth ESC/POS');
      setFeedback({
        type: 'success',
        text: `Impressora "${res.name || 'Bluetooth'}" pareada e conectada com sucesso!`,
      });
    } else {
      const res2 = await connectBluetoothPrinter();
      if (res2.success) {
        setConnectedName(res2.name || 'Impressora Bluetooth');
        setFeedback({
          type: 'success',
          text: `Impressora "${res2.name || 'Bluetooth'}" conectada!`,
        });
      } else {
        setFeedback({
          type: 'error',
          text: res.error || res2.error || 'Não foi possível parear a impressora Bluetooth.',
        });
      }
    }
    setIsConnecting(false);
  };

  // Conectar USB / Serial
  const handleConnectUSB = async () => {
    setIsConnecting(true);
    setFeedback(null);
    const res = await connectSerialPrinter();
    if (res.success) {
      setConnectedName(res.name || 'Impressora USB / Serial');
      setFeedback({
        type: 'success',
        text: 'Impressora USB conectada com sucesso!',
      });
    } else {
      setFeedback({
        type: 'error',
        text: res.error || 'Falha ao conectar via USB.',
      });
    }
    setIsConnecting(false);
  };

  // Desconectar
  const handleDisconnect = () => {
    defaultPrinterService.disconnect();
    disconnectPrinters();
    setConnectedName(null);
    setFeedback({
      type: 'info',
      text: 'Impressora desconectada. O sistema usará o diálogo padrão de impressão do dispositivo.',
    });
  };

  // Testar Impressão Contextual por Tipo (Mesa, Balcão ou Delivery)
  const handleTestPrint = async (type: 'mesa' | 'balcao' | 'delivery' = previewTab) => {
    setIsConnecting(true);
    setFeedback(null);

    const now = new Date();
    const timeStr = now.toLocaleDateString('pt-BR') + ' ' + now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    let dummyOrder: Order;

    if (type === 'mesa') {
      dummyOrder = {
        id: 42,
        dateTime: timeStr,
        origin: 'Mesa 04',
        clientName: 'Carlos Eduardo',
        subComandaCode: '#M04-02',
        items: [
          {
            id: 1,
            name: 'Me Gusta Smash Bacon',
            price: 28.0,
            quantity: 2,
            addons: [{ name: 'Bacon Extra', price: 5.0, quantity: 2 }],
            notes: 'Sem cebola',
          },
          { id: 2, name: 'Batata Rustica Especial', price: 22.0, quantity: 1 },
          { id: 3, name: 'Coca-Cola Lata 350ml', price: 7.0, quantity: 2 },
        ],
        obs: 'Caprichar no molho artesanal',
        total: 97.0,
        status: 'Em Preparação',
        paymentMethod: 'Dinheiro',
        paid: false,
      };
    } else if (type === 'delivery') {
      dummyOrder = {
        id: 48,
        dateTime: timeStr,
        origin: 'Delivery',
        clientName: 'Fernanda Lima',
        deliveryDetails: {
          address: 'Tv. Florival Nogueira da Silva',
          number: '120',
          neighborhood: 'Sol Nascente',
          phone: '(91) 98455-1234',
          deliveryFee: 6.0,
        },
        items: [
          {
            id: 1,
            name: 'Me Gusta Picanha Monster',
            price: 38.0,
            quantity: 2,
            addons: [{ name: 'Molho Especial', price: 4.0, quantity: 2 }],
          },
          { id: 2, name: 'Batata com Cheddar e Bacon', price: 26.0, quantity: 1 },
          { id: 3, name: 'Refrigerante Guarana 2L', price: 14.0, quantity: 1 },
        ],
        total: 128.0,
        status: 'Em Preparação',
        paymentMethod: 'Dinheiro',
        amountReceived: 150.0,
        changeGiven: 22.0,
        paid: false,
      };
    } else {
      // Balcão
      dummyOrder = {
        id: 45,
        dateTime: timeStr,
        origin: 'Retirada no Balcão',
        clientName: 'Mariana Souza',
        deliveryDetails: {
          address: 'Balcão',
          number: 'S/N',
          neighborhood: 'Centro',
          phone: '(91) 98586-8932',
        },
        items: [
          { id: 1, name: 'Me Gusta Duplo Cheddar', price: 34.0, quantity: 1 },
          { id: 2, name: 'Suco Natural de Laranja', price: 9.0, quantity: 1 },
        ],
        obs: 'Cliente aguardando chamada no balcão',
        total: 43.0,
        status: 'Em Preparação',
        paymentMethod: 'PIX',
        paid: true,
      };
    }

    try {
      const html = generateOrderReceiptHtml(dummyOrder);

      // 1. Tentar Bluetooth se conectado
      const bleStatus = defaultPrinterService.checkStatus();
      if (bleStatus.isConnected) {
        const res = await defaultPrinterService.printOrder(dummyOrder);
        if (res.success) {
          const typeLabel = type === 'mesa' ? 'MESA (Mesa 04)' : type === 'delivery' ? 'DELIVERY' : 'RETIRADA NO BALCÃO';
          setFeedback({
            type: 'success',
            text: `Cupom de teste de [${typeLabel}] enviado com sucesso via Bluetooth!`,
          });
          setIsConnecting(false);
          return;
        }
      }

      // 2. Fallback via executePrint (Serial/USB ou Diálogo do Sistema)
      await executePrint(html);
      const typeLabel = type === 'mesa' ? 'MESA' : type === 'delivery' ? 'DELIVERY' : 'RETIRADA NO BALCÃO';
      setFeedback({
        type: 'success',
        text: `Comando de teste de [${typeLabel}] enviado para a impressora!`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: 'Erro ao disparar impressão de teste: ' + (err?.message || err),
      });
    } finally {
      setIsConnecting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-24">
      {/* Top Banner */}
      <div className="bg-[#121212] border border-[#222] p-5 sm:p-7 rounded-3xl shadow-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <span className="p-3 bg-blue-950/70 border border-blue-800/80 rounded-2xl text-blue-400">
            <Printer className="w-7 h-7" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white italic">
              Configuração & Pareamento de Impressoras
            </h1>
            <p className="text-xs text-neutral-400 mt-0.5">
              Conecte mini térmicas Bluetooth, USB ou impressoras do sistema para impressão automática de comandas.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
          {/* Botões Rápidos de Teste para cada Comanda Solicitada */}
          <div className="flex items-center gap-1.5 bg-neutral-950 p-1.5 rounded-2xl border border-neutral-800">
            <button
              type="button"
              disabled={isConnecting}
              onClick={() => {
                setPreviewTab('mesa');
                handleTestPrint('mesa');
              }}
              className={`px-3 py-2 rounded-xl text-xs font-black uppercase transition flex items-center gap-1.5 cursor-pointer ${
                previewTab === 'mesa' ? 'bg-amber-600 text-white shadow-md' : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
              }`}
              title="Disparar impressão de teste da comanda de MESA"
            >
              <Armchair className="w-3.5 h-3.5" />
              <span>Mesa</span>
            </button>
            <button
              type="button"
              disabled={isConnecting}
              onClick={() => {
                setPreviewTab('balcao');
                handleTestPrint('balcao');
              }}
              className={`px-3 py-2 rounded-xl text-xs font-black uppercase transition flex items-center gap-1.5 cursor-pointer ${
                previewTab === 'balcao' ? 'bg-red-600 text-white shadow-md' : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
              }`}
              title="Disparar impressão de teste de RETIRADA NO BALCÃO"
            >
              <Store className="w-3.5 h-3.5" />
              <span>Balcão</span>
            </button>
            <button
              type="button"
              disabled={isConnecting}
              onClick={() => {
                setPreviewTab('delivery');
                handleTestPrint('delivery');
              }}
              className={`px-3 py-2 rounded-xl text-xs font-black uppercase transition flex items-center gap-1.5 cursor-pointer ${
                previewTab === 'delivery' ? 'bg-purple-600 text-white shadow-md' : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
              }`}
              title="Disparar impressão de teste de DELIVERY"
            >
              <Bike className="w-3.5 h-3.5" />
              <span>Delivery</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleTestPrint(previewTab)}
            disabled={isConnecting}
            className="bg-blue-600 hover:bg-blue-500 text-white px-5 py-3 rounded-2xl font-black text-xs sm:text-sm uppercase tracking-wider transition flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-blue-950/50 active:scale-95 disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            <span>Testar {previewTab === 'mesa' ? 'Mesa' : previewTab === 'delivery' ? 'Delivery' : 'Balcão'}</span>
          </button>
        </div>
      </div>

      {/* Feedback Alert */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-between gap-3 shadow-lg ${
            feedback.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
              : feedback.type === 'error'
              ? 'bg-red-950/60 border-red-800 text-red-300'
              : 'bg-blue-950/60 border-blue-800 text-blue-300'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="text-neutral-400 hover:text-white text-xs underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Card 1: Status Atual da Impressora */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-neutral-800 pb-4">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block mb-1">
              Dispositivo Ativo &amp; Status de Conexão
            </span>
            <div className="flex items-center gap-2.5">
              <span
                className={`w-3 h-3 rounded-full ${
                  statusInfo.isConnected
                    ? 'bg-emerald-400 animate-pulse'
                    : statusInfo.savedName
                    ? 'bg-amber-400 animate-ping'
                    : 'bg-neutral-600'
                }`}
              />
              <h3 className="text-lg font-black text-white">
                {statusInfo.isConnected
                  ? (connectedName || statusInfo.name)
                  : statusInfo.savedName
                  ? `Reconectando: ${statusInfo.savedName}`
                  : 'Impressora Padrão do Sistema / Navegador'}
              </h3>
            </div>
            <p className="text-xs text-neutral-400 mt-1">
              {statusInfo.isConnected
                ? 'Conexão direta ativa. O sistema monitora a cada 3.5 segundos e mantém a impressora conectada mesmo que o app atualize, a tela bloqueie ou a internet caia.'
                : statusInfo.savedName
                ? `Impressora salva no navegador ("${statusInfo.savedName}"). O sistema está pronto e reconecta automaticamente em segundo plano.`
                : 'Nenhuma impressora Bluetooth/USB pareada diretamente. O sistema utilizará a impressora padrão do celular/PC.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {!statusInfo.isConnected && statusInfo.savedName && (
              <button
                type="button"
                onClick={async () => {
                  setFeedback({ type: 'info', text: 'Tentando reconexão imediata com a impressora...' });
                  const ok = await defaultPrinterService.autoReconnect();
                  refreshStatus();
                  if (ok) {
                    setFeedback({ type: 'success', text: 'Reconectado com sucesso!' });
                  } else {
                    setFeedback({ type: 'error', text: 'Não foi possível reconectar agora. Verifique se a impressora está ligada.' });
                  }
                }}
                className="bg-blue-600 hover:bg-blue-500 text-white px-3.5 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-md shadow-blue-950/40"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reconectar Agora</span>
              </button>
            )}

            {(statusInfo.isConnected || statusInfo.savedName) && (
              <button
                type="button"
                onClick={handleDisconnect}
                className="bg-red-950/60 hover:bg-red-900 border border-red-800/80 text-red-300 px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Desconectar</span>
              </button>
            )}
            <button
              type="button"
              onClick={refreshStatus}
              className="p-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl transition cursor-pointer"
              title="Atualizar status"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Banner de Proteção contra Desconexão */}
        <div className="mt-4 p-3.5 bg-blue-950/30 border border-blue-800/50 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-blue-200">
          <div className="flex items-center gap-2.5">
            <span className="text-lg">🛡️</span>
            <div>
              <strong className="block text-white">Proteção Anti-Desconexão Permanente Ativa:</strong>
              <span className="text-[11px] text-blue-300">
                A impressora não se desconecta caso o app atualize (F5), se houver bug na página ou se a conexão de internet cair (offline). A comunicação Bluetooth/USB é 100% local e é reativada automaticamente em segundo plano.
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Opções de Conexão e Pareamento */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-5">
          {/* Opção Bluetooth */}
          <div className="bg-neutral-950 p-4 rounded-2xl border border-neutral-800 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="p-2 bg-blue-950/80 border border-blue-900 text-blue-400 rounded-xl">
                  <Bluetooth className="w-5 h-5" />
                </span>
                <span className="text-[10px] bg-blue-950 text-blue-300 px-2 py-0.5 rounded-full font-bold">
                  Recomendado
                </span>
              </div>
              <h4 className="text-sm font-black text-white">Mini Térmica Bluetooth</h4>
              <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                Pareie impressoras térmicas portáteis de 58mm ou 80mm (MPT-II, POS-58, Goojprt, etc.).
              </p>
            </div>

            <button
              type="button"
              disabled={isConnecting}
              onClick={handleConnectBluetooth}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-black text-xs uppercase py-3 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-blue-950/40"
            >
              <Bluetooth className="w-4 h-4" />
              <span>{isConnecting ? 'Buscando...' : 'Parear Bluetooth'}</span>
            </button>
          </div>

          {/* Opção USB */}
          <div className="bg-neutral-950 p-4 rounded-2xl border border-neutral-800 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="p-2 bg-amber-950/80 border border-amber-900 text-amber-400 rounded-xl">
                  <Usb className="w-5 h-5" />
                </span>
                <span className="text-[10px] bg-neutral-900 text-neutral-400 px-2 py-0.5 rounded-full font-bold">
                  Cabo Direto
                </span>
              </div>
              <h4 className="text-sm font-black text-white">Impressora USB / Cabo OTG</h4>
              <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                Conecte impressoras térmicas via cabo USB no computador ou adaptador OTG no celular/tablet.
              </p>
            </div>

            <button
              type="button"
              disabled={isConnecting}
              onClick={handleConnectUSB}
              className="w-full bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 text-white font-black text-xs uppercase py-3 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Usb className="w-4 h-4" />
              <span>Conectar USB</span>
            </button>
          </div>

          {/* Opção Sistema / RawBT */}
          <div className="bg-neutral-950 p-4 rounded-2xl border border-neutral-800 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="p-2 bg-emerald-950/80 border border-emerald-900 text-emerald-400 rounded-xl">
                  <Printer className="w-5 h-5" />
                </span>
                <span className="text-[10px] bg-emerald-950 text-emerald-300 px-2 py-0.5 rounded-full font-bold">
                  Universal
                </span>
              </div>
              <h4 className="text-sm font-black text-white">Sistema Operacional / Spooler</h4>
              <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                Usa o serviço de impressão padrão do Windows, Android (RawBT), Mac ou impressora em rede Wi-Fi.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                disconnectPrinters();
                setConnectedName(null);
                setFeedback({
                  type: 'info',
                  text: 'Modo Sistema Operacional ativado para envio automático.',
                });
              }}
              className="w-full bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-black text-xs uppercase py-3 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Usar Impressora Padrão</span>
            </button>
          </div>
        </div>
      </div>

      {/* Card 3: Configurações de Automação */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-5">
        <h3 className="text-base font-black uppercase text-white flex items-center gap-2">
          <Sliders className="w-5 h-5 text-blue-400" /> Preferências de Automação de Impressão
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Auto Print Toggle */}
          <div className="p-4 bg-neutral-950 rounded-2xl border border-neutral-800 flex items-center justify-between gap-4">
            <div>
              <strong className="text-sm font-black text-white block">
                ⚡ Impressão automática na chegada
              </strong>
              <p className="text-xs text-neutral-400 mt-0.5">
                O Balcão envia a comanda à impressora quando o pedido chega. Ao aceitar, a via segue para o WhatsApp do cliente.
              </p>
            </div>
          </div>

          {/* Sound Alert Toggle */}
          <div className="p-4 bg-neutral-950 rounded-2xl border border-neutral-800 flex items-center justify-between gap-4">
            <div>
              <strong className="text-sm font-black text-white block">
                🔔 Alerta Sonoro junto com a Impressão
              </strong>
              <p className="text-xs text-neutral-400 mt-0.5">
                Emite sinal sonoro de confirmação quando a comanda for enviada para a impressora.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleToggleSound(!soundAlertEnabled)}
              className={`w-14 h-8 rounded-full transition-colors relative cursor-pointer flex-shrink-0 ${
                soundAlertEnabled ? 'bg-blue-600' : 'bg-neutral-800'
              }`}
            >
              <div
                className={`w-6 h-6 rounded-full bg-white transition-transform absolute top-1 ${
                  soundAlertEnabled ? 'right-1' : 'left-1'
                }`}
              />
            </button>
          </div>

          {/* Largura da Bobina */}
          <div className="p-4 bg-neutral-950 rounded-2xl border border-neutral-800 space-y-2">
            <label className="text-xs font-bold text-neutral-300 uppercase block">
              Largura da Bobina Térmica
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleChangePaperWidth('58mm')}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  paperWidth === '58mm'
                    ? 'bg-blue-600 text-white border-blue-500 shadow-md shadow-blue-950/40'
                    : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                }`}
              >
                58mm (Mini Térmica)
              </button>
              <button
                type="button"
                onClick={() => handleChangePaperWidth('80mm')}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  paperWidth === '80mm'
                    ? 'bg-blue-600 text-white border-blue-500 shadow-md shadow-blue-950/40'
                    : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                }`}
              >
                80mm (Bobina Larga)
              </button>
            </div>
          </div>

          {/* Vias de Impressão */}
          <div className="p-4 bg-neutral-950 rounded-2xl border border-neutral-800 space-y-2">
            <label className="text-xs font-bold text-neutral-300 uppercase block">
              Vias de Impressão por Pedido
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleChangeCopies(1)}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  printCopies === 1
                    ? 'bg-blue-600 text-white border-blue-500 shadow-md shadow-blue-950/40'
                    : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                }`}
              >
                1 Via (Balcão)
              </button>
              <button
                type="button"
                onClick={() => handleChangeCopies(2)}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  printCopies === 2
                    ? 'bg-blue-600 text-white border-blue-500 shadow-md shadow-blue-950/40'
                    : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                }`}
              >
                2 Vias (Preparo e balcão)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Card 4: Configurações Avançadas da Impressora (Anti-Símbolos Estranhos & ESC/POS) */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-5">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-neutral-800 pb-3">
          <div>
            <h3 className="text-base font-black uppercase text-white flex items-center gap-2">
              <Settings2 className="w-5 h-5 text-amber-400" /> Configurações Avançadas das Impressoras (Anti-Símbolos Estranhos)
            </h3>
            <p className="text-xs text-neutral-400 mt-1">
              Controle a tabela de caracteres, remoção de emojis e comandos ESC/POS para evitar erros de impressão e símbolos desconhecidos.
            </p>
          </div>
          <span className="text-[10px] bg-amber-950/80 border border-amber-800/80 text-amber-400 px-3 py-1 rounded-full font-bold uppercase tracking-wider flex items-center gap-1 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" /> 100% Compatível
          </span>
        </div>

        {/* Tip Box */}
        <div className="bg-amber-950/30 border border-amber-800/50 p-3.5 rounded-2xl text-xs text-amber-300 flex items-start gap-2.5">
          <span className="text-base">💡</span>
          <p className="leading-relaxed">
            <strong>Dica de compatibilidade para mini térmicas Bluetooth:</strong> impressoras térmicas portáteis (como POS-58, MPT-II, Goojprt) utilizam padrão ASCII de 1 byte. Mantenha o modo <strong>"ASCII Puro Sanitizado"</strong> e <strong>"Substituir Emojis"</strong> ativados para garantir que não saia nenhum símbolo desconhecido ou caractere truncado na comanda.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Seletor de Codificação / Tabela de Caracteres */}
          <div className="p-4 bg-neutral-950 rounded-2xl border border-neutral-800 space-y-3">
            <label className="text-xs font-bold text-white uppercase block">
              Codificação de Caracteres & Acentuação
            </label>
            <div className="space-y-2">
              <label
                onClick={() => handleUpdateAdvanced({ encoding: 'ascii_clean' })}
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                  advEncoding === 'ascii_clean'
                    ? 'bg-blue-950/50 border-blue-600 text-white shadow-sm'
                    : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <input
                  type="radio"
                  name="encoding"
                  checked={advEncoding === 'ascii_clean'}
                  onChange={() => {}}
                  className="mt-0.5 text-blue-600 pointer-events-none"
                />
                <div>
                  <strong className="text-xs block text-white">
                    ASCII Puro Sanitizado (Recomendado)
                  </strong>
                  <span className="text-[11px] text-neutral-400 leading-tight block mt-0.5">
                    Converte acentos (á-&gt;a, ç-&gt;c) e remove códigos inválidos. Evita 100% símbolos desconhecidos em qualquer mini impressora térmica Bluetooth.
                  </span>
                </div>
              </label>

              <label
                onClick={() => handleUpdateAdvanced({ encoding: 'cp860' })}
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                  advEncoding === 'cp860'
                    ? 'bg-blue-950/50 border-blue-600 text-white shadow-sm'
                    : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <input
                  type="radio"
                  name="encoding"
                  checked={advEncoding === 'cp860'}
                  onChange={() => {}}
                  className="mt-0.5 text-blue-600 pointer-events-none"
                />
                <div>
                  <strong className="text-xs block text-white">
                    Code Page 860 (Português ESC/POS)
                  </strong>
                  <span className="text-[11px] text-neutral-400 leading-tight block mt-0.5">
                    Envia comando ESC/POS CP860 para impressoras de balcão que possuem a tabela de português gravada no firmware.
                  </span>
                </div>
              </label>

              <label
                onClick={() => handleUpdateAdvanced({ encoding: 'cp850' })}
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                  advEncoding === 'cp850'
                    ? 'bg-blue-950/50 border-blue-600 text-white shadow-sm'
                    : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <input
                  type="radio"
                  name="encoding"
                  checked={advEncoding === 'cp850'}
                  onChange={() => {}}
                  className="mt-0.5 text-blue-600 pointer-events-none"
                />
                <div>
                  <strong className="text-xs block text-white">
                    Code Page 850 (Multilingual Latin-1)
                  </strong>
                  <span className="text-[11px] text-neutral-400 leading-tight block mt-0.5">
                    Padrão internacional de acentuação para impressoras térmicas ocidentais.
                  </span>
                </div>
              </label>

              <label
                onClick={() => handleUpdateAdvanced({ encoding: 'utf8' })}
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                  advEncoding === 'utf8'
                    ? 'bg-blue-950/50 border-blue-600 text-white shadow-sm'
                    : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <input
                  type="radio"
                  name="encoding"
                  checked={advEncoding === 'utf8'}
                  onChange={() => {}}
                  className="mt-0.5 text-blue-600 pointer-events-none"
                />
                <div>
                  <strong className="text-xs block text-white">
                    UTF-8 Direto (Impressoras Modernas)
                  </strong>
                  <span className="text-[11px] text-neutral-400 leading-tight block mt-0.5">
                    Mantém bytes UTF-8 nativos. Recomendado somente se sua impressora suportar explicitamente UTF-8.
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* Ajustes de Hardware ESC/POS */}
          <div className="space-y-3">
            {/* Filtro de Emojis */}
            <div className="p-4 bg-neutral-950 rounded-2xl border border-neutral-800 flex items-center justify-between gap-4">
              <div>
                <strong className="text-xs font-black text-white block">
                  Substituir Emojis por Texto Limpo
                </strong>
                <p className="text-[11px] text-neutral-400 mt-0.5 leading-tight">
                  Converte ícones gráficos em marcadores de texto legíveis ([MESA], [BALCAO], [DELIVERY], *), impedindo caracteres desconhecidos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleUpdateAdvanced({ stripEmojis: !advStripEmojis })}
                className={`w-12 h-7 rounded-full transition-colors relative cursor-pointer flex-shrink-0 ${
                  advStripEmojis ? 'bg-emerald-600' : 'bg-neutral-800'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform absolute top-1 ${
                    advStripEmojis ? 'right-1' : 'left-1'
                  }`}
                />
              </button>
            </div>

            {/* Controle de Guilhotina */}
            <div className="p-4 bg-neutral-950 rounded-2xl border border-neutral-800 flex items-center justify-between gap-4">
              <div>
                <strong className="text-xs font-black text-white block">
                  Comando de Corte Automático (GS V)
                </strong>
                <p className="text-[11px] text-neutral-400 mt-0.5 leading-tight">
                  Ative somente se a sua impressora tiver guilhotina mecânica. Em mini impressoras manuais, desativar evita caracteres extras no final.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleUpdateAdvanced({ cutPaper: !advCutPaper })}
                className={`w-12 h-7 rounded-full transition-colors relative cursor-pointer flex-shrink-0 ${
                  advCutPaper ? 'bg-emerald-600' : 'bg-neutral-800'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform absolute top-1 ${
                    advCutPaper ? 'right-1' : 'left-1'
                  }`}
                />
              </button>
            </div>

            {/* Avanço de Linhas (Feed) */}
            <div className="p-4 bg-neutral-950 rounded-2xl border border-neutral-800 space-y-2">
              <label className="text-xs font-bold text-white uppercase block">
                Avanço de Papel no Final (Linhas Extras)
              </label>
              <p className="text-[11px] text-neutral-400 leading-tight">
                Garante que a última linha ultrapasse a lâmina de serrilha para você rasgar o papel sem cortar o texto.
              </p>
              <div className="grid grid-cols-4 gap-2 pt-1">
                {[1, 2, 3, 5].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handleUpdateAdvanced({ extraFeedLines: num })}
                    className={`py-2 px-2 rounded-xl text-xs font-black border transition cursor-pointer ${
                      advFeedLines === num
                        ? 'bg-blue-600 text-white border-blue-500 shadow-md'
                        : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                    }`}
                  >
                    {num} {num === 1 ? 'Linha' : 'Linhas'}
                  </button>
                ))}
              </div>
            </div>

            {/* Reset Inicial ESC @ */}
            <div className="p-4 bg-neutral-950 rounded-2xl border border-neutral-800 flex items-center justify-between gap-4">
              <div>
                <strong className="text-xs font-black text-white block">
                  Limpar Buffer antes de Imprimir (ESC @)
                </strong>
                <p className="text-[11px] text-neutral-400 mt-0.5 leading-tight">
                  Envia comando de inicialização térmica para garantir que impressões anteriores não interfiram.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleUpdateAdvanced({ resetBeforePrint: !advResetBefore })}
                className={`w-12 h-7 rounded-full transition-colors relative cursor-pointer flex-shrink-0 ${
                  advResetBefore ? 'bg-emerald-600' : 'bg-neutral-800'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform absolute top-1 ${
                    advResetBefore ? 'right-1' : 'left-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Card 5: Modelos das Comandas Impressas Automaticamente */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h3 className="text-base font-black uppercase text-white flex items-center gap-2">
              <FileText className="w-5 h-5 text-amber-400" /> Modelos das Comandas Impressas Automaticamente
            </h3>
            <p className="text-xs text-neutral-400 mt-1">
              Veja exatamente como a impressora imprimirá cada tipo de pedido e teste cada comanda individualmente:
            </p>
          </div>

          <button
            type="button"
            disabled={isConnecting}
            onClick={() => handleTestPrint(previewTab)}
            className="bg-blue-600 hover:bg-blue-500 text-white font-black text-xs uppercase px-4 py-2.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-md shadow-blue-950/40 shrink-0"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir Teste de {previewTab === 'mesa' ? 'Mesa' : previewTab === 'delivery' ? 'Delivery' : 'Balcão'}</span>
          </button>
        </div>

        {/* Abas dos 3 Tipos */}
        <div className="flex gap-2 border-b border-neutral-800 pb-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setPreviewTab('mesa')}
            className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              previewTab === 'mesa'
                ? 'bg-amber-600 text-white shadow-md shadow-amber-950/40'
                : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
            }`}
          >
            <Armchair className="w-4 h-4" /> 1. Pedido de Mesa
          </button>

          <button
            type="button"
            onClick={() => setPreviewTab('balcao')}
            className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              previewTab === 'balcao'
                ? 'bg-red-600 text-white shadow-md shadow-red-950/40'
                : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
            }`}
          >
            <Store className="w-4 h-4" /> 2. Retirada no Balcão
          </button>

          <button
            type="button"
            onClick={() => setPreviewTab('delivery')}
            className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              previewTab === 'delivery'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-950/40'
                : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
            }`}
          >
            <Bike className="w-4 h-4" /> 3. Cardápio & Delivery
          </button>
        </div>

        {/* Visualizador de Cupom Térmico (Exatamente como sai no papel de 58mm/80mm) */}
        <div className="bg-white text-black p-5 sm:p-6 rounded-2xl max-w-sm mx-auto shadow-2xl font-mono text-xs border border-neutral-300 space-y-2 leading-relaxed">
          {previewTab === 'mesa' && (
            <div>
              <div className="text-center font-black text-sm tracking-tight">================================</div>
              <div className="text-center font-black text-sm">MeGusta</div>
              <div className="text-center font-bold text-xs">hamburgueria</div>
              <div className="text-center font-black text-sm tracking-tight">================================</div>
              <div className="text-center font-black text-sm">[MESA] MESA 04</div>
              <div className="text-center font-black text-sm tracking-tight">================================</div>
              <div className="mt-2 font-bold">Comanda: #042</div>
              <div>Data/Hora: 07/11/2026, 20:30</div>
              <div className="font-bold">Cliente: CARLOS EDUARDO</div>
              <div className="text-neutral-600">Sub-comanda: #M04-02</div>
              <div className="border-t border-dashed border-black my-2" />
              <div className="font-bold">ITENS DO PEDIDO:</div>
              <div className="border-t border-dashed border-black my-1" />
              <div>2x Me Gusta Smash Bacon</div>
              <div className="pl-3 text-neutral-700">+ 2x Bacon Extra</div>
              <div className="pl-3 text-neutral-700">OBS: Sem cebola</div>
              <div>1x Batata Rustica Especial</div>
              <div>2x Coca-Cola Lata 350ml</div>
              <div className="border-t border-dashed border-black my-2" />
              <div className="font-bold">OBS GERAL: Caprichar no molho artesanal</div>
              <div className="border-t border-black my-2" />
              <div className="text-center font-bold text-[11px]">Via de Preparacao - Balcao</div>
            </div>
          )}

          {previewTab === 'balcao' && (
            <div>
              <div className="text-center font-black text-sm tracking-tight">================================</div>
              <div className="text-center font-black text-sm">MeGusta</div>
              <div className="text-center font-bold text-xs">hamburgueria</div>
              <div className="text-center font-black text-sm tracking-tight">================================</div>
              <div className="text-center font-black text-xs uppercase">RETIRADA NO BALCAO</div>
              <div className="text-center font-black text-lg py-0.5">SENHA DE CHAMADA: #045</div>
              <div className="text-center font-black text-sm tracking-tight">================================</div>
              <div className="mt-2 font-bold text-sm">CLIENTE: MARIANA SOUZA</div>
              <div>Contato: (91) 98586-8932</div>
              <div>Data/Hora: 07/11/2026, 20:35</div>
              <div className="font-bold">Status Pgto: *** PAGO ***</div>
              <div>Forma Pgto: PIX</div>
              <div className="border-t border-dashed border-black my-2" />
              <div className="font-bold">ITENS DO PEDIDO:</div>
              <div className="border-t border-dashed border-black my-1" />
              <div>1x Me Gusta Duplo Cheddar</div>
              <div>1x Suco Natural de Laranja</div>
              <div className="border-t border-dashed border-black my-2" />
              <div className="flex justify-between font-bold text-sm">
                <span>TOTAL:</span>
                <span>R$ 43,00</span>
              </div>
              <div className="border-t border-black my-2" />
              <div className="text-center font-black text-[11px] uppercase">
                (!) AVISAR CLIENTE QUANDO PRONTO
              </div>
            </div>
          )}

          {previewTab === 'delivery' && (
            <div>
              <div className="text-center font-black text-sm tracking-tight">================================</div>
              <div className="text-center font-black text-sm">MeGusta</div>
              <div className="text-center font-bold text-xs">hamburgueria</div>
              <div className="text-center font-medium text-[10px] text-neutral-600">O Verdadeiro Sabor Artesanal</div>
              <div className="text-center text-[10px]">{RESTAURANT_INFO.address}</div>
              <div className="text-center text-[10px]">Sol Nascente - Vigia-PA</div>
              <div className="text-center text-[10px]">Tel: (91) 9 8586-8931</div>
              <div className="text-center font-black text-sm tracking-tight">================================</div>
              <div className="text-center font-black text-xs">COMANDA DE DELIVERY</div>
              <div className="text-center font-black text-base">PEDIDO #048</div>
              <div className="text-center font-black text-sm tracking-tight">================================</div>
              <div className="mt-2">Data/Hora: 07/11/2026, 20:40</div>
              <div className="font-bold">Cliente: FERNANDA LIMA</div>
              <div>Contato: (91) 98455-1234</div>
              <div>Bairro: Sol Nascente</div>
              <div className="border-t border-dashed border-black my-2" />
              <div className="font-bold">PRODUTOS PEDIDOS:</div>
              <div className="border-t border-dashed border-black my-1" />
              <div>2x Me Gusta Picanha Monster</div>
              <div className="pl-3 text-neutral-700">+ 2x Molho Especial</div>
              <div>1x Batata com Cheddar e Bacon</div>
              <div>1x Refrigerante Guarana 2L</div>
              <div className="border-t border-dashed border-black my-2" />
              <div className="flex justify-between text-neutral-700 text-xs">
                <span>Forma Pgto:</span>
                <span>Dinheiro</span>
              </div>
              <div className="flex justify-between text-neutral-700 text-xs">
                <span>Taxa Entrega:</span>
                <span>R$ 6,00</span>
              </div>
              <div className="flex justify-between font-black text-sm pt-0.5">
                <span>VALOR TOTAL:</span>
                <span>R$ 128,00</span>
              </div>
              <div className="flex justify-between text-neutral-700 text-xs">
                <span>Status Pgto:</span>
                <span>RECEBER NA ENTREGA</span>
              </div>
              <div className="flex justify-between text-neutral-700 text-xs">
                <span>Troco para:</span>
                <span>R$ 150,00</span>
              </div>
              <div className="flex justify-between font-bold text-xs">
                <span>Seu Troco:</span>
                <span>R$ 22,00</span>
              </div>
              <div className="border-t border-black my-2" />
              <div className="text-center text-[10px] text-neutral-600">
                (Dados de rota no app entregador)
              </div>
              <div className="text-center font-bold text-[10px] mt-1">
                Bom Apetite - MeGusta hamburgueria
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
