package br.com.megusta.vigia.painel;

import android.app.Activity;
import android.print.*;
import java.io.*;
import java.util.Collections;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;
import android.widget.*;

@SuppressWarnings("deprecation")
public final class Painel extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String PANEL = "https://" + HOST + "/painel/";
    private WebView panel;
    private String sounding="";
    private android.media.MediaPlayer player;
    private int volume;
    private final Runnable observeVolume=new Runnable(){
        public void run(){
            if(sounding.isEmpty()) return;
            int now=notificationVolume();
            if(hidden && now!=volume){ silence(sounding);return; }
            volume=now;
            timer.postDelayed(this,300);
        }
    };
    private int notificationVolume(){
        android.media.AudioManager a=getSystemService(android.media.AudioManager.class);
        return a.getStreamVolume(android.media.AudioManager.STREAM_NOTIFICATION)*1000+
            a.getStreamVolume(android.media.AudioManager.STREAM_MUSIC);
    }
    private void stopBell(){
        timer.removeCallbacks(observeVolume);
        if(player!=null){player.release();player=null;}
        sounding="";
        getSystemService(android.app.NotificationManager.class).cancel(2);
    }
    private void ringOrder(String id){
        stopBell();
        if(!shift || id==null || !id.matches("[0-9]{1,16}")) return;
        sounding=id;
        volume=notificationVolume();
        timer.post(observeVolume);
        android.app.NotificationManager m=Alertas.setup(this);
        android.app.NotificationChannel channel=m.getNotificationChannel(Alertas.ALERT);
        m.notify(2,Alertas.message(this,Alertas.ALERT,"Novo pedido #"+id,id));
        if(channel==null || channel.getSound()==null || channel.getImportance()<3 ||
           !m.areNotificationsEnabled() || m.getCurrentInterruptionFilter()!=android.app.NotificationManager.INTERRUPTION_FILTER_ALL ||
           getSystemService(android.media.AudioManager.class).getRingerMode()!=android.media.AudioManager.RINGER_MODE_NORMAL) return;
        try{
            player=new android.media.MediaPlayer();
            player.setAudioAttributes(channel.getAudioAttributes());
            player.setDataSource(this,channel.getSound());
            player.setLooping(true);
            player.prepare();
            player.start();
        }catch(Exception e){if(player!=null)player.release();player=null;}
    }
    void silence(String id){
        if(sounding.isEmpty() || !sounding.equals(id)) return;
        stopBell();
        if(PANEL.equals(panel.getUrl()))
            panel.evaluateJavascript("window.mgSilence?.('"+id+"');void 0",null);
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        silence(intent.getStringExtra("order"));
    }
    @Override public boolean dispatchKeyEvent(android.view.KeyEvent event){
        int k=event.getKeyCode();
        if((k==24 || k==25) && !sounding.isEmpty()){
            if(event.getAction()==0 && event.getRepeatCount()==0) silence(sounding);
            return true;
        }
        return super.dispatchKeyEvent(event);
    }
    private boolean shift,hidden;
    private final android.os.Handler timer=new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable watch=new Runnable(){
        public void run(){
            if(!shift || !hidden) return;
            if(PANEL.equals(panel.getUrl())) panel.evaluateJavascript("window.mgCheckOrders?.();void 0",null);
            timer.postDelayed(this,15000);
        }
    };
    private void monitoring(boolean active) {
        shift=active;
        Intent service=new Intent(this,Alertas.class);
        timer.removeCallbacks(watch);
        if(!active){stopBell();stopService(service);return;}
        Alertas.owner=new java.lang.ref.WeakReference<Painel>(this);
        Alertas.setup(this);
        if(android.os.Build.VERSION.SDK_INT>=33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0)
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},23);
        try { startForegroundService(service); }
        catch(RuntimeException e){ Toast.makeText(this,"Reabra o painel para ativar os alertas",Toast.LENGTH_LONG).show(); }
        if(hidden) timer.post(watch);
    }
    @Override protected void onStop(){super.onStop();hidden=true;if(shift)timer.post(watch);}
    @Override protected void onStart(){super.onStart();hidden=false;timer.removeCallbacks(watch);}

    private ValueCallback<Uri[]> picker;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setFitsSystemWindows(true);
        panel = new WebView(this);
        panel.setBackgroundColor(0xff111111);
        root.addView(panel);
        Button retry = new Button(this);
        retry.setText("Painel indisponível. Verifique a conexão e toque para tentar novamente.");
        retry.setVisibility(View.GONE);
        root.addView(retry, new FrameLayout.LayoutParams(-1,-2,android.view.Gravity.CENTER));
        setContentView(root);

        WebSettings settings = panel.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);
        retry.setOnClickListener(new View.OnClickListener() {
          @Override public void onClick(View v) {
            retry.setVisibility(View.GONE);
            panel.loadUrl(PANEL);
          }
        });
        panel.addJavascriptInterface(new Object(){
            @JavascriptInterface public void savePdf(final String filename, final String encoded) {
                if(encoded==null || encoded.length()>12000000 || filename==null || !filename.matches("MG-[A-Za-z0-9_-]{1,128}[.]pdf")) return;
                timer.post(new Runnable(){ public void run(){
                    if (!PANEL.equals(panel.getUrl()) || isFinishing()) return;
                    if (pendingPdf!=null) {notice("Já existe um PDF aguardando confirmação.");return;}
                    try {
                        byte[] bytes=android.util.Base64.decode(encoded,android.util.Base64.DEFAULT);
                        if (bytes.length<6 || !new String(bytes,0,5,"US-ASCII").equals("%PDF-")) throw new IOException();
                        pendingPdf=bytes;
                        Intent save=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                            .setType("application/pdf").putExtra(Intent.EXTRA_TITLE,filename);
                        startActivityForResult(save, 29);
                    } catch(Exception ex) {pendingPdf=null;notice("Não foi possível abrir o seletor de arquivos.");}
                }});
            }
            @JavascriptInterface public void watch(final boolean active){
                timer.post(new Runnable(){public void run(){if(PANEL.equals(panel.getUrl())) monitoring(active);}});
            }
            @JavascriptInterface public void ring(final String id){
                timer.post(new Runnable(){public void run(){
                    if(shift && PANEL.equals(panel.getUrl()))
                        ringOrder(id);
                }});
            }
        },"MeGustaAlerts");
        panel.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if (!HOST.equals(uri.getHost())) return null;
                String path = uri.getPath();
                if ("/painel/".equals(path) || "/painel".equals(path)) path = "/painel/index.html";
                try {
                    if (!"https".equals(uri.getScheme()) || path.contains("..") ||
                        !path.matches("/[a-zA-Z0-9_./-]+")) throw new IOException();
                    String type = path.endsWith(".js") ? "text/javascript" :
                        path.endsWith(".css") ? "text/css" :
                        path.endsWith(".png") ? "image/png" :
                        path.endsWith(".webmanifest") ? "application/manifest+json" : "text/html";
                    java.util.Map<String,String> headers = new java.util.HashMap<>();
                    headers.put("Cache-Control","no-store");
                    headers.put("X-Content-Type-Options","nosniff");
                    if ("text/html".equals(type)) {
                        headers.put("Content-Security-Policy",
                            "script-src 'self'; connect-src 'self' https://rhnneobuitxslswfbjaj.supabase.co wss://rhnneobuitxslswfbjaj.supabase.co; form-action 'none'; frame-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
                    }
                    return new WebResourceResponse(type, "UTF-8", 200, "OK",
                        headers,
                        getAssets().open(path.substring(1)));
                } catch (IOException ex) {
                    return new WebResourceResponse("text/plain","UTF-8",404,"Missing",
                        Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
                }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                if (!req.isForMainFrame()) return !"about:blank".equals(req.getUrl().toString());
                Uri uri = req.getUrl();
                boolean secure = "https".equals(uri.getScheme());
                if (secure && HOST.equals(uri.getAuthority()) &&
                    ("/painel/".equals(uri.getPath()) || "/privacidade.html".equals(uri.getPath()) || "/painel".equals(uri.getPath()))) return false;
                // Never pass the panel or user-supplied arbitrary intents to another app.
                if ((secure && ("megusta-vigia.patientpond4.chatgpt.site".equals(uri.getAuthority()) ||
                        "wa.me".equals(uri.getAuthority()) ||
                        "api.whatsapp.com".equals(uri.getAuthority()) ||
                        "maps.google.com".equals(uri.getAuthority()) ||
                        ("www.google.com".equals(uri.getAuthority()) && uri.getPath().startsWith("/maps"))))
                        || "tel".equals(uri.getScheme())) {
                    try {
                        startActivity(new Intent("tel".equals(uri.getScheme()) ?
                            Intent.ACTION_DIAL : Intent.ACTION_VIEW, uri));
                    } catch (ActivityNotFoundException ex) {
                        Toast.makeText(Painel.this,"Aplicativo externo indisponível.",Toast.LENGTH_SHORT).show();
                    }
                }
                return true;
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError error) {
                if (req.isForMainFrame()) retry.setVisibility(View.VISIBLE);
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse res) {
                if (req.isForMainFrame()) retry.setVisibility(View.VISIBLE);
            }
        });
        panel.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onJsPrompt(WebView view, String url, String message,
                    String html, JsPromptResult result) {
                if (!"megusta-print-v1".equals(message)) return false;
                if (!PANEL.equals(url) || html == null || html.length() > 500000 || receipt != null) {
                    result.cancel();
                    return true;
                }
                final PrintManager manager = (PrintManager)getSystemService(PRINT_SERVICE);
                if (manager == null) { result.cancel(); return true; }
                receipt = new WebView(Painel.this);
                receipt.getSettings().setBlockNetworkLoads(true);
                receipt.getSettings().setAllowFileAccess(false);
                receipt.getSettings().setAllowContentAccess(false);
                receipt.setWebViewClient(new WebViewClient() {
                    @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) { return true; }
                    @Override public void onPageFinished(WebView w, String u) {
                        if (isFinishing() || w != receipt || printing) return;
                        printing = true;
                        manager.print("Me Gusta", w.createPrintDocumentAdapter("Comanda"), null);
                    }
                });
                receipt.loadDataWithBaseURL(null,html,"text/html","UTF-8",null);
                result.confirm("ok");
                return true;
            }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                       FileChooserParams params) {
                if (picker != null) picker.onReceiveValue(null);
                picker = callback;
                try {
                    startActivityForResult(params.createIntent(), 10);
                    return true;
                } catch (ActivityNotFoundException e) {
                    picker = null;
                    return false;
                }
            }
        });
        panel.loadUrl(PANEL);
    }

    private byte[] pendingPdf;
    private void notice(String text) {Toast.makeText(this,text,Toast.LENGTH_LONG).show();}
    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code,result,data);
        if(code==29) {
            final byte[] pdf=pendingPdf;
            pendingPdf=null;
            final Uri dest=data==null?null:data.getData();
            if(result!=RESULT_OK){notice("Salvamento cancelado.");return;}
            if(pdf==null || dest==null || !"content".equals(dest.getScheme())){notice("Gere o PDF novamente.");return;}
            new Thread(new Runnable(){ public void run(){
                try {
                    try(OutputStream out=getContentResolver().openOutputStream(dest,"w")){
                        if(out==null)throw new IOException();
                        out.write(pdf);
                    }
                    runOnUiThread(new Runnable(){ public void run(){ notice("PDF salvo."); }});
                } catch(Exception ex){runOnUiThread(new Runnable(){ public void run(){ notice("Falha ao salvar. Escolha outra pasta."); }});}
            }}).start();
            return;
        }
        if (code == 10 && picker != null) {
            Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
            picker.onReceiveValue(uri != null && "content".equals(uri.getScheme()) ? new Uri[]{uri} : null);
            picker = null;
        }
    }

    @Override public void onBackPressed() {
        if (panel.canGoBack()) panel.goBack();
        else moveTaskToBack(true);
    }

    private WebView receipt;
    private boolean printing;
    @Override protected void onResume() {
        super.onResume();
        if(panel!=null && PANEL.equals(panel.getUrl()))
            panel.evaluateJavascript("window.dispatchEvent(new Event('mg:resume'));void 0",null);
        if (printing && receipt != null) {
            receipt.destroy();
            receipt = null;
            printing = false;
        }
    }

    @Override protected void onDestroy() {
        if (picker != null) picker.onReceiveValue(null);
        if (receipt != null) receipt.destroy();
        monitoring(false);
        panel.destroy();
        super.onDestroy();
    }
}
