package br.com.megusta.vigia.painel;

import android.app.*;
import android.content.Intent;
import android.os.*;
import android.media.AudioAttributes;
import android.net.Uri;

// The authenticated panel owns this service. No session secrets are copied to disk.
public final class Alertas extends Service {
    static java.lang.ref.WeakReference<Painel> owner=new java.lang.ref.WeakReference<Painel>(null);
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
    static Notification message(android.content.Context c,String channel,String title,String order) {
        Intent open=new Intent(c,Painel.class).putExtra("order",order).setAction("open."+order).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        Notification.Builder builder=new Notification.Builder(c,channel).setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title).setContentText("Me Gusta • Toque para abrir o painel")
            .setAutoCancel(channel.equals(ALERT)).setOngoing(channel.equals(LIVE))
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(PendingIntent.getActivity(c,0,open,PendingIntent.FLAG_IMMUTABLE));
        if(order!=null){
            Intent mute=new Intent(c,Alertas.class).setAction("mute."+order).putExtra("order",order);
            PendingIntent action=PendingIntent.getService(c,1,mute,PendingIntent.FLAG_IMMUTABLE);
            builder.setGroup("pedidos").setGroupAlertBehavior(Notification.GROUP_ALERT_SUMMARY)
                .setDeleteIntent(action).addAction(android.R.drawable.ic_lock_silent_mode,"Silenciar",action);
        }
        return builder.build();
    }
    @Override public int onStartCommand(Intent i,int flags,int id) {
        if(i!=null && i.hasExtra("order")){
            Painel p=owner.get();
            if(p!=null)p.silence(i.getStringExtra("order"));
            else stopSelf();
            return START_NOT_STICKY;
        }
        setup(this);
        startForeground(1,message(this,LIVE,"Balcão ativo • aguardando pedidos",null));
        return START_NOT_STICKY;
    }
    @Override public IBinder onBind(Intent intent){return null;}
}
