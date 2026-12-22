import bellUrl from '../../android/res/raw/pedido.mp3?inline'
let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

let bell: Promise<AudioBuffer> | undefined
let playing: AudioBufferSourceNode | undefined

function loadBell(ctx: AudioContext) {
  return bell ??= fetch(bellUrl).then(response=>response.arrayBuffer())
    .then(bytes=>ctx.decodeAudioData(bytes))
    .catch(error=>{bell=undefined; throw error})
}

let ringing=false
export function startOrderBell(){
  ringing=true
  let stopped=false
  let source:AudioBufferSourceNode|undefined
  let fallback:number|undefined
  async function start(){
    try{
      const ctx=getAudioContext()
      const buffer=await loadBell(ctx)
      if(stopped) return
      playing?.stop()
      source=ctx.createBufferSource()
      source.buffer=buffer
      source.loop=true
      source.connect(ctx.destination)
      source.start()
    }catch{
      if(stopped) return
      playFallbackRing()
      fallback=window.setInterval(playFallbackRing,4000)
    }
  }
  void start()
  return ()=>{
    stopped=true
    ringing=false
    window.clearInterval(fallback)
    source?.stop()
    source?.disconnect()
  }
}

let previewVersion=0
export function stopOrderPreview(){
  previewVersion++
  playing?.stop()
  playing=undefined
}

export async function playNewOrderChime() {
  const version=++previewVersion
  if(ringing) return
  try {
    const ctx=getAudioContext()
    const buffer=await loadBell(ctx)
    if(version!==previewVersion || ringing) return
    playing?.stop()
    const source=ctx.createBufferSource()
    source.buffer=buffer
    source.connect(ctx.destination)
    source.onended=()=>{ if(playing===source) playing=undefined; source.disconnect() }
    source.start()
    playing=source
  } catch {
    if(version===previewVersion && !ringing) playFallbackRing()
  }
}

function playFallbackRing() {

  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;

    // A classic telephone bell ring uses two mixed frequencies (~1050 Hz and ~1250 Hz)
    // modulated at 20-25 Hz to simulate physical clapper striking dual metallic bells.
    const renderRingBurst = (startTime: number, duration: number = 0.18) => {
      // Primary Oscillator (1050 Hz)
      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(1050, startTime);

      // Secondary Oscillator (1250 Hz)
      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1250, startTime);

      // Vibrato/Tremolo LFO for physical bell 'TRIM' effect (25Hz)
      const lfo = ctx.createOscillator();
      lfo.frequency.setValueAtTime(25, startTime);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(0.3, startTime);

      // Main Gain Node (High volume 0.7)
      const mainGain = ctx.createGain();
      mainGain.gain.setValueAtTime(0.7, startTime);
      mainGain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      // Connect LFO tremolo
      lfo.connect(lfoGain);
      lfoGain.connect(mainGain.gain);

      // Connect Oscillators
      osc1.connect(mainGain);
      osc2.connect(mainGain);
      mainGain.connect(ctx.destination);

      // Start nodes
      lfo.start(startTime);
      osc1.start(startTime);
      osc2.start(startTime);

      // Stop nodes
      lfo.stop(startTime + duration);
      osc1.stop(startTime + duration);
      osc2.stop(startTime + duration);
    };

    // Sequence 1: "TRIM - TRIM - TRIM - TRIM"
    const ringTimesSeq1 = [0, 0.22, 0.44, 0.66];
    ringTimesSeq1.forEach((t) => renderRingBurst(now + t, 0.18));

    // Pause 0.4s and Sequence 2: "TRIM - TRIM - TRIM - TRIM" for maximum attention
    const ringTimesSeq2 = [1.2, 1.42, 1.64, 1.86];
    ringTimesSeq2.forEach((t) => renderRingBurst(now + t, 0.18));

    // Background notification & title alert
    triggerSystemNotification('🔔 NOVO PEDIDO CHEGANDO!', 'Um novo pedido acabou de entrar no Me Gusta! Abra o painel para aceitar.');
    startTitleFlashing('🔔 [NOVO PEDIDO] Me Gusta');
  } catch (err) {
    console.warn('Audio alert could not play automatically due to browser audio policy:', err);
  }
}

export function playOrderReadyChime() {
  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;

    // A happy double-ding "DING-DING!"
    const playDing = (startTime: number, freq: number, duration: number = 0.5) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      
      const mainGain = ctx.createGain();
      mainGain.gain.setValueAtTime(0.6, startTime);
      mainGain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
      
      osc.connect(mainGain);
      mainGain.connect(ctx.destination);
      
      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    playDing(now, 880); // A5
    playDing(now + 0.15, 1108.73); // C#6 (upward resolving)

  } catch (err) {
    console.warn('Audio alert could not play automatically due to browser audio policy:', err);
  }
}

export function playCancelOrderChime() {
  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;

    const playBuzzer = (startTime: number, duration: number = 0.4) => {
      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(150, startTime);
      osc1.frequency.exponentialRampToValueAtTime(100, startTime + duration);

      const osc2 = ctx.createOscillator();
      osc2.type = 'square';
      osc2.frequency.setValueAtTime(145, startTime);
      osc2.frequency.exponentialRampToValueAtTime(95, startTime + duration);

      const mainGain = ctx.createGain();
      mainGain.gain.setValueAtTime(0.5, startTime);
      mainGain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      osc1.connect(mainGain);
      osc2.connect(mainGain);
      mainGain.connect(ctx.destination);

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + duration);
      osc2.stop(startTime + duration);
    };

    playBuzzer(now, 0.5);
    playBuzzer(now + 0.6, 0.7);

  } catch (err) {
    console.warn('Audio alert could not play automatically:', err);
  }
}

/**
 * Loud, urgent chime when a customer at a table requests the bill ("Cliente solicita a conta!")
 * Alternating high and low urgent restaurant bell tones.
 */
export function playBillRequestedChime(tableNumber?: string | number) {
  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;

    const playBell = (startTime: number, freq: number, duration: number = 0.35) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.85, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    // Sequence of 4 attention-grabbing alternating bells
    playBell(now, 1318.51, 0.3); // E6
    playBell(now + 0.25, 1760.0, 0.3); // A6
    playBell(now + 0.5, 1318.51, 0.3); // E6
    playBell(now + 0.75, 2093.0, 0.45); // C7

    // Second round for loud emphasis
    playBell(now + 1.3, 1318.51, 0.3);
    playBell(now + 1.55, 1760.0, 0.3);
    playBell(now + 1.8, 2093.0, 0.5);

    // Also trigger system background notification & title flash
    const tableName = tableNumber ? `Mesa ${tableNumber}` : 'Mesa';
    triggerSystemNotification(
      '🚨 CLIENTE SOLICITA A CONTA!',
      `A ${tableName} pediu o fechamento da conta. Dirija-se à mesa para receber o pagamento.`
    );
    startTitleFlashing(`🚨 [CONTA ${tableName}] Me Gusta`);
  } catch (err) {
    console.warn('Audio alert error:', err);
  }
}

// Background Notification Support
export function requestNotificationPermission() {
  try {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    }
  } catch {}
}

export function triggerSystemNotification(title: string, body: string) {
  try {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') {
        const notif = new Notification(title, {
          body,
          icon: '/favicon.ico',
          badge: '/favicon.ico',
          tag: 'megusta-alert',
          requireInteraction: true,
        });
        notif.onclick = () => {
          window.focus();
          notif.close();
        };
      }
    }
  } catch {}
}

// Flashing document title for background tabs
let titleInterval: any = null;
let originalTitle = typeof document !== 'undefined' ? document.title : 'Me Gusta Hamburgueria';

export function startTitleFlashing(alertText: string) {
  try {
    if (typeof document === 'undefined') return;
    if (titleInterval) clearInterval(titleInterval);
    if (!originalTitle) originalTitle = document.title || 'Me Gusta Hamburgueria';

    let toggle = false;
    titleInterval = setInterval(() => {
      document.title = toggle ? alertText : originalTitle;
      toggle = !toggle;
    }, 1000);

    const handleFocus = () => {
      stopTitleFlashing();
      window.removeEventListener('focus', handleFocus);
    };
    window.addEventListener('focus', handleFocus);
  } catch {}
}

export function stopTitleFlashing() {
  try {
    if (titleInterval) {
      clearInterval(titleInterval);
      titleInterval = null;
    }
    if (typeof document !== 'undefined' && originalTitle) {
      document.title = originalTitle;
    }
  } catch {}
}

// Unlock audio on first user touch / click
export function unlockAudioContext() {
  try {
    const ctx = getAudioContext();
    if (location.pathname === "/painel/") void loadBell(ctx).catch(()=>{});
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  } catch {}
}


// Short distinct cues, independent from the looping new-order bell.
export function playOperationsCue(kind:'late'|'urgent'|'delivery') {
  try {
    const ctx=getAudioContext()
    const notes={late:[620,440],urgent:[880,440,880,440,880,440],delivery:[523,659,784,1047]}
    notes[kind].forEach((frequency,i)=>{
      const at=ctx.currentTime+i*0.19
      const tone=ctx.createOscillator(), gain=ctx.createGain()
      tone.frequency.value=frequency
      gain.gain.setValueAtTime(0,at)
      gain.gain.linearRampToValueAtTime(0.22,at+0.01)
      gain.gain.exponentialRampToValueAtTime(0.001,at+0.18)
      tone.connect(gain).connect(ctx.destination)
      tone.start(at)
      tone.stop(at+0.19)
    })
  } catch { /* visual alert remains available */ }
}
