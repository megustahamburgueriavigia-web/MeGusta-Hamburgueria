package br.com.megusta.vigia.painel;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;
import android.widget.*;

@SuppressWarnings("deprecation")
public final class Painel extends Activity {
    private static final String HOST = "megusta-vigia.patientpond4.chatgpt.site";
    private static final String PANEL = "https://" + HOST + "/painel/";
    private WebView panel;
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
        panel.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                if (!req.isForMainFrame()) return false;
                Uri uri = req.getUrl();
                boolean secure = "https".equals(uri.getScheme());
                if (secure && HOST.equals(uri.getAuthority()) &&
                    ("/painel/".equals(uri.getPath()) || "/painel".equals(uri.getPath()))) return false;
                // Never pass the panel or user-supplied arbitrary intents to another app.
                if ((secure && ("wa.me".equals(uri.getAuthority()) ||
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

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code,result,data);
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

    @Override protected void onDestroy() {
        if (picker != null) picker.onReceiveValue(null);
        panel.destroy();
        super.onDestroy();
    }
}
