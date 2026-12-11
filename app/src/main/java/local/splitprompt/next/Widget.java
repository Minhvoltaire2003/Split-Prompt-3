package local.splitprompt.next;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;
import org.json.JSONObject;
public class Widget extends AppWidgetProvider {
 @Override public void onUpdate(Context c,AppWidgetManager m,int[] ids){refresh(c);}
 static void refresh(Context c){AppWidgetManager m=AppWidgetManager.getInstance(c);int[] ids=m.getAppWidgetIds(new ComponentName(c,Widget.class));if(ids.length==0)return;
  JSONObject w=Store.obj(Store.p(c).getString("widget","{}"));int count=w.optInt("count",0)+Store.p(c).getInt("fresh",0);
  RemoteViews v=new RemoteViews(c.getPackageName(),R.layout.widget);v.setTextViewText(R.id.title,"Split Prompt \u00b7 "+w.optString("month",""));v.setTextViewText(R.id.count,count+" to review");v.setTextViewText(R.id.spent,w.optBoolean("hide")?"Amounts hidden":w.optString("spent","")+" spent");
  v.setOnClickPendingIntent(R.id.root,Store.openApp(c,"home"));v.setOnClickPendingIntent(R.id.open,Store.openApp(c,"home"));m.updateAppWidget(ids,v);}
}
