package br.com.megusta.vigia.painel;

import android.app.*;
import android.content.Intent;
import android.os.*;
import android.media.AudioAttributes;
import android.net.Uri;

// The authenticated panel owns this service. No session secrets are copied to disk.
public final class Alertas extends Service {
    static final String ALERT="pedidos24", LIVE="plantao23";
    static NotificationManager setup(android.content.Context c) {
        NotificationManager m=c.getSystemService(NotificationManager.class);
        NotificationChannel orders=new NotificationChannel(ALERT,"Novos pedidos",NotificationManager.IMPORTANCE_HIGH);
        orders.setSound(Uri.parse("android.resource://"+c.getPackageName()+"/raw/pedido"),new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT).build());
        orders.enableVibration(true);
        m.createNotificationChannel(orders);
        m.createNotificationChannel(new NotificationChannel(LIVE,"Balcão ativo",NotificationManager.IMPORTANCE_LOW));
        return m;
    }
    static Notification message(android.content.Context c,String channel,String title) {
        Intent open=new Intent(c,Painel.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return new Notification.Builder(c,channel).setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title).setContentText("Me Gusta • Toque para abrir o painel")
            .setAutoCancel(channel.equals(ALERT)).setOngoing(channel.equals(LIVE))
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(PendingIntent.getActivity(c,0,open,PendingIntent.FLAG_IMMUTABLE)).build();
    }
    @Override public int onStartCommand(Intent i,int flags,int id) {
        setup(this);
        startForeground(1,message(this,LIVE,"Balcão ativo • aguardando pedidos"));
        return START_NOT_STICKY;
    }
    @Override public IBinder onBind(Intent intent){return null;}
}
