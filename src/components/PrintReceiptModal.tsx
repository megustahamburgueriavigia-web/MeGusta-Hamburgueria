import {makeReceiptPdf,receiptLines,receiptFilename,createPdfDownload} from '../lib/tablePdf'
import React, { useState, useEffect } from 'react';
import { Printer, X, Bluetooth, Usb, CheckCircle2, Loader2, AlertCircle, RefreshCw, FileText, MessageCircle } from 'lucide-react';
import { defaultPrinterService } from '../lib/PrinterService';
import { Order } from '../types';
import { queuePrint, executePrint, generateOrderText } from '../lib/printer';

interface PrintReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  htmlContent: string;
  order?: Order;
  tablePhone?: string;
}

export const PrintReceiptModal: React.FC<PrintReceiptModalProps> = ({
  isOpen,
  onClose,
  title,
  htmlContent,
  tablePhone,
  order
}) => {
  const [phone,setPhone]=useState('')
  const [phoneError,setPhoneError]=useState(false)
  useEffect(()=>{
    setPhone(tablePhone??'')
    setPhoneError(false)
  },[isOpen,tablePhone])

  function shareBill(){
    const digits=phone.replace(/[^0-9]/g,'')
    const number=digits.length<=11 ? '55'+digits : digits
    if(!/^55[1-9][0-9](?:9[0-9]{8}|[2-5][0-9]{7})$/.test(number) || !/^[+0-9 ().-]+$/.test(phone)){
      setPhoneError(true)
      return
    }
    const lines=receiptLines(htmlContent).map((line:string)=>line.trim().replace(/\s+/g,' '))
      .filter((line:string)=>line && !/^[-_]+$/.test(line))
    const text=['*'+title+'*','',...lines].join('\n')
    const url='https://wa.me/'+number+'?text='+encodeURIComponent(text)
    if(location.hostname==='appassets.androidplatform.net') location.href=url
    else window.open(url,'_blank','noopener,noreferrer')
  }

  const [sending,setSending]=useState(false)
  const [connectedName, setConnectedName] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info' | 'warning'; text: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      const status = defaultPrinterService.checkStatus();
      setConnectedName(status.name);
      setFeedback(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleConnectBT = async () => {
    setIsConnecting(true);
    setFeedback({ type: 'info', text: 'Buscando impressoras Bluetooth...' });
    const res = await defaultPrinterService.connect();
    setIsConnecting(false);
    if (res.success && res.name) {
      setConnectedName(res.name);
      setFeedback({ type: 'success', text: `Conectado com sucesso: ${res.name}` });
    } else if (res.error) {
      setFeedback({ type: 'error', text: res.error });
    }
  };

  const handleDisconnect = () => {
    defaultPrinterService.disconnect();
    setConnectedName(null);
    setFeedback({ type: 'info', text: 'Impressora desconectada. O sistema usará o gerenciador padrão do dispositivo.' });
  };

  const handlePrint = async () => {
    // Se a impressora Bluetooth ESC/POS estiver conectada e for um pedido válido
    if (connectedName && order) {
      setFeedback({ type: 'info', text: 'Enviando dados para a impressora térmica...' });
      const res = await defaultPrinterService.printHtml(htmlContent);
      if (!res.success) {
        setFeedback({ type: 'warning', text: `Falha BLE: ${res.error}` });
      } else {
        setFeedback({ type: 'success', text: 'Impressão enviada com sucesso!' });
        setTimeout(() => onClose(), 1500);
      }
      return;
    }

    // Fallback: Sistema Padrão (HTML via Iframe / PDF)
    try {
      await executePrint(htmlContent);
    } catch (err: any) {
      setFeedback({ type: 'error', text: 'Erro ao enviar impressão via sistema.' });
    }
  };


  const send = async (task:()=>Promise<void>)=>{
    if(sending)return
    setSending(true)
    try { await queuePrint(task) }
    catch { setFeedback({type:'error',text:'Confira o papel antes de tentar novamente.'}) }
    finally {setSending(false)}
  }

  const handleWhatsAppShare = () => {
    if (!order) return;
    const textStr = generateOrderText(order);
    const encoded = encodeURIComponent(textStr);
    window.open(`https://wa.me/?text=${encoded}`, '_blank');
  };

  const handlePdfFallback = async () => {

    try {
      const file=createPdfDownload(makeReceiptPdf(receiptLines(htmlContent), !order),receiptFilename(title,order))
      setFeedback({type:'info',text:file.url?'PDF gerado. Confira os downloads.':'Escolha onde salvar o PDF.'})
    } catch (err: any) {
      setFeedback({ type: 'error', text: 'Erro ao gerar PDF/Salvar.' });
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 no-print">
      <div className="bg-neutral-900 border border-neutral-800 w-full max-w-md max-h-[95dvh] overflow-y-auto rounded-2xl p-5 shadow-2xl space-y-4">
        <div className="flex justify-between items-center border-b border-neutral-800 pb-3">
          <h3 className="text-sm font-black uppercase text-white flex items-center gap-2">
            <Printer className="w-4 h-4 text-red-500" /> {title}
          </h3>
          <button onClick={onClose} className="text-neutral-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Bluetooth Connection Bar */}
        <div className="bg-neutral-950 p-3 rounded-xl border border-neutral-800 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
              <Bluetooth className="w-3.5 h-3.5 text-blue-400" /> Web Bluetooth ESC/POS
            </span>
            {connectedName ? (
              <span className="text-emerald-400 font-bold flex items-center gap-1 text-[11px] bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/50">
                <CheckCircle2 className="w-3 h-3" /> {connectedName}
              </span>
            ) : (
              <span className="text-neutral-500 font-medium text-[11px]">Não conectado</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!connectedName ? (
              <button
                type="button"
                onClick={handleConnectBT}
                disabled={isConnecting}
                className="w-full bg-blue-900/40 hover:bg-blue-800/60 border border-blue-700/50 text-blue-200 py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
              >
                {isConnecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bluetooth className="w-3.5 h-3.5 text-blue-400" />}
                Buscar Impressora BLE (Tentar Reconectar)
              </button>
            ) : (
              <button
                type="button"
                onClick={handleDisconnect}
                className="w-full bg-red-950/50 hover:bg-red-900/60 border border-red-800/50 text-red-300 py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition"
              >
                <RefreshCw className="w-3 h-3" /> Trocar Impressora / Desconectar
              </button>
            )}
          </div>

          {feedback && (
            <div
              className={`p-2 rounded text-[11px] font-medium flex items-start gap-1.5 ${
                feedback.type === 'success'
                  ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/50'
                  : feedback.type === 'warning'
                  ? 'bg-amber-950/80 text-amber-300 border border-amber-800/50'
                  : feedback.type === 'error'
                  ? 'bg-red-950/80 text-red-300 border border-red-800/50'
                  : 'bg-blue-950/80 text-blue-300 border border-blue-800/50'
              }`}
            >
              {feedback.type === 'error' || feedback.type === 'warning' ? <AlertCircle className="w-3.5 h-3.5 shrink-0" /> : <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
              <span>{feedback.text}</span>
            </div>
          )}

          {(feedback?.type === 'warning' || feedback?.type === 'error' || !connectedName) && order && (
             <div className="flex gap-2 mt-2">
               <button
                 disabled={sending} onClick={()=>void send(handlePdfFallback)}
                 className="flex-1 bg-amber-900/40 hover:bg-amber-800/60 border border-amber-700/50 text-amber-200 py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
               >
                 <FileText className="w-3.5 h-3.5" /> Salvar / PDF
               </button>
               <button
                 onClick={handleWhatsAppShare}
                 className="flex-1 bg-emerald-900/40 hover:bg-emerald-800/60 border border-emerald-700/50 text-emerald-200 py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
               >
                 <MessageCircle className="w-3.5 h-3.5" /> Enviar WhatsApp
               </button>
             </div>
          )}

        </div>

        {/* Paper Receipt Simulation */}
        <div className="bg-white text-black p-4 rounded-lg font-mono text-xs max-h-[40vh] overflow-y-auto border border-neutral-300 shadow-inner">
          <div dangerouslySetInnerHTML={{ __html: htmlContent }} />
        </div>

        {tablePhone!==undefined && <div className="space-y-2">
          <label className="block text-xs font-semibold text-neutral-200">WhatsApp do cliente com DDD
            <input type="tel" autoComplete="off" placeholder="(91) 90000-0000" maxLength={22}
              className="block mt-1 w-full rounded-lg bg-black border border-neutral-700 px-3 py-2 text-base text-white"
              value={phone} onChange={e=>{setPhone(e.target.value);setPhoneError(false)}}/>
          </label>
          {phoneError && <p role="alert" className="text-xs text-red-300">Confira o número e o DDD do cliente.</p>}
          <button type="button" onClick={shareBill}
            className="w-full rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-sm py-3 flex items-center justify-center gap-2">
            <MessageCircle size={18}/> Enviar conta pelo WhatsApp
          </button>
        </div>}

        <div className="flex gap-2 pt-2">
          <button
            onClick={onClose}
            className="w-1/3 bg-neutral-800 text-neutral-300 py-2.5 rounded-lg text-xs font-bold hover:bg-neutral-700 transition"
          >
            Fechar
          </button>
          <button
            disabled={sending} onClick={()=>void send(handlePrint)}
            className="w-2/3 bg-red-600 hover:bg-red-700 text-white py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg shadow-red-950/50"
          >
            <Printer className="w-4 h-4" /> {connectedName && order ? `Imprimir via BLE` : 'Sistema Padrão / OS'}
          </button>
        </div>
      </div>
    </div>
  );
};
