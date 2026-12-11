package local.splitprompt.next;
import android.app.*;
import android.content.*;
import org.json.*;
import java.text.SimpleDateFormat;
import java.util.*;
final class Store {
 static final String REVIEW="transaction_review", UPDATES="updates";
 static SharedPreferences p(Context c){return c.getSharedPreferences("capture",0);}
 static JSONObject obj(String s){try{return new JSONObject(s);}catch(Exception e){return new JSONObject();}}
 static JSONArray arr(String s){try{return new JSONArray(s);}catch(Exception e){return new JSONArray();}}
 static void put(JSONObject o,String k,Object v){try{o.put(k,v);}catch(JSONException ignored){}}
 static synchronized JSONArray rows(Context c){return arr(p(c).getString("rows","[]"));}
 static JSONObject config(Context c){return obj(p(c).getString("config","{}"));}
 static JSONObject alerted(Context c){return obj(p(c).getString("alerted","{}"));}
 static synchronized JSONObject find(Context c,String id){JSONArray a=rows(c);for(int i=0;i<a.length();i++){JSONObject o=a.optJSONObject(i);if(o!=null&&id.equals(o.optString("id")))return o;}return null;}
 static synchronized boolean append(Context c,JSONObject o){JSONArray a=rows(c);if(find(c,o.optString("id"))!=null)return false;JSONArray keep=new JSONArray();long cutoff=System.currentTimeMillis()-120L*86400000L;for(int i=0;i<a.length();i++){JSONObject r=a.optJSONObject(i);if(r!=null&&r.optLong("time")>cutoff)keep.put(r);}if(keep.length()>=3000)return false;keep.put(o);return p(c).edit().putString("rows",keep.toString()).commit();}
 static synchronized JSONObject decide(Context c,String id,String d){JSONArray a=rows(c);for(int i=0;i<a.length();i++){JSONObject o=a.optJSONObject(i);if(o!=null&&id.equals(o.optString("id"))&&o.optString("decision").isEmpty()&&!o.optBoolean("reviewOnly")){put(o,"decision",d);if(d.equals("mine")){put(o,"pct",100);put(o,"person","");}return p(c).edit().putString("rows",a.toString()).commit()?o:null;}}return null;}
 static synchronized void forget(Context c,JSONArray ids){Set<String> drop=new HashSet<>();for(int i=0;i<ids.length();i++)drop.add(ids.optString(i));JSONArray a=rows(c),keep=new JSONArray();for(int i=0;i<a.length();i++){JSONObject o=a.optJSONObject(i);if(o!=null&&!drop.contains(o.optString("id")))keep.put(o);}p(c).edit().putString("rows",keep.toString()).commit();}
 static void diag(Context c,String pkg,String result){JSONObject o=obj(p(c).getString("diag","{}"));put(o,pkg,result+" | "+java.text.DateFormat.getDateTimeInstance().format(new Date()));p(c).edit().putString("diag",o.toString()).apply();}
 static String month(long t){return new SimpleDateFormat("yyyy-MM",Locale.US).format(new Date(t));}
 static String vnd(long n){return String.format(Locale.US,"%s\u20ab%,d",n<0?"\u2212":"",Math.abs(n));}
 static void channels(Context c){NotificationManager m=c.getSystemService(NotificationManager.class);m.createNotificationChannel(new NotificationChannel(REVIEW,"Transaction review",NotificationManager.IMPORTANCE_DEFAULT));m.createNotificationChannel(new NotificationChannel(UPDATES,"Budget alerts and recaps",NotificationManager.IMPORTANCE_DEFAULT));}
 static boolean canPost(Context c,String ch){channels(c);NotificationManager m=c.getSystemService(NotificationManager.class);return m.areNotificationsEnabled()&&m.getNotificationChannel(ch).getImportance()!=NotificationManager.IMPORTANCE_NONE;}
 static PendingIntent openApp(Context c,String target){Intent i=new Intent(c,Main.class).setData(android.net.Uri.parse("splitprompt://open/"+target)).putExtra("target",target).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);return PendingIntent.getActivity(c,target.hashCode(),i,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);}
 static void update(Context c,String tag,String title,String text,String target){if(!canPost(c,UPDATES))return;Notification n=new Notification.Builder(c,UPDATES).setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(title).setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text)).setVisibility(Notification.VISIBILITY_PRIVATE).setContentIntent(openApp(c,target)).setAutoCancel(true).build();try{c.getSystemService(NotificationManager.class).notify(tag,3,n);}catch(SecurityException ignored){}}
 /** Adds a confirmed share to this month's budget and alerts at 80% and 100%. */
 static synchronized void budget(Context c,String cat,long share,long time){JSONObject cfg=config(c);if(!cfg.optBoolean("budgetAlerts",true)||cat==null||cat.isEmpty()||share<=0)return;String m=month(time);if(!m.equals(cfg.optString("month")))return;JSONObject bs=cfg.optJSONObject("budgets");JSONObject b=bs==null?null:bs.optJSONObject(cat);if(b==null)return;long limit=b.optLong("limit"),spent=b.optLong("spent")+share;if(limit<=0)return;put(b,"spent",spent);p(c).edit().putString("config",cfg.toString()).apply();
  JSONObject al=alerted(c),jsAl=cfg.optJSONObject("alerted");for(int lvl:new int[]{100,80}){if(spent*100<limit*lvl)continue;String k=m+"|"+cat+"|"+lvl;if(al.has(k)||(jsAl!=null&&jsAl.has(k)))break;put(al,k,true);if(lvl==100)put(al,m+"|"+cat+"|80",true);p(c).edit().putString("alerted",al.toString()).apply();update(c,"budget-"+cat,b.optString("name")+" reached "+lvl+"% of its budget",cfg.optBoolean("hide")?"Open Split Prompt to view your budget.":vnd(spent)+" of "+vnd(limit)+" this month","budget");break;}}
 static void recap(Context c,long time){JSONObject cfg=config(c);if(!cfg.optBoolean("monthlyRecap",true))return;JSONObject sm=cfg.optJSONObject("summary");if(sm==null)return;String m=sm.optString("month");if(m.isEmpty()||month(time).compareTo(m)<=0)return;String sent=p(c).getString("recapSent","");if(cfg.optString("recapSent").compareTo(sent)>0)sent=cfg.optString("recapSent");if(sent.compareTo(m)>=0)return;p(c).edit().putString("recapSent",m).apply();update(c,"recap",sm.optString("title","Your monthly recap"),sm.optString("text"),"recap:"+m);}
}
