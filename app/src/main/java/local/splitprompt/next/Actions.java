package local.splitprompt.next;
import android.app.NotificationManager;
import android.content.*;
import org.json.JSONObject;
public class Actions extends BroadcastReceiver {
 @Override public void onReceive(Context c,Intent i){String id=i.getStringExtra("id"),d=i.getAction();if(id==null||d==null)return;
  if(d.equals("mine")||d.equals("split")){JSONObject o=Store.decide(c,id,d);if(o!=null&&!o.optBoolean("reviewOnly")){long a=o.optLong("amount");if(a<0){String cat=o.optString("cat");if(cat.isEmpty())cat="uo";Store.budget(c,cat,Math.round(Math.abs(a)*o.optInt("pct",100)/100.0),o.optLong("time"));}int f=Store.p(c).getInt("fresh",0);Store.p(c).edit().putInt("fresh",Math.max(0,f-1)).apply();Widget.refresh(c);}}
  c.getSystemService(NotificationManager.class).cancel(id,1);
 }
}
