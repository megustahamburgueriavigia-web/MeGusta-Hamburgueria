package br.com.megusta.vigia.painel;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

public final class Painel extends Activity {
    private static final Uri PANEL = Uri.parse("https://megusta-vigia.patientpond4.chatgpt.site/painel/");

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        // Always open our fixed HTTPS origin. Ignore incoming intent data.
        Intent view = new Intent(Intent.ACTION_VIEW, PANEL);
        Bundle extras = new Bundle();
        extras.putBinder("android.support.customtabs.extra.SESSION", null);
        extras.putInt("android.support.customtabs.extra.TOOLBAR_COLOR", 0xff171717);
        extras.putInt("android.support.customtabs.extra.TITLE_VISIBILITY", 1);
        view.putExtras(extras);
        try {
            startActivity(view);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Instale ou ative um navegador atualizado para abrir o painel.", Toast.LENGTH_LONG).show();
        }
        finish();
    }
}
