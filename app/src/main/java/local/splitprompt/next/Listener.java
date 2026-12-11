package local.splitprompt.next;
import android.app.*;
import android.content.*;
import android.os.Bundle;
import android.service.notification.*;
import java.nio.charset.StandardCharsets;
import org.json.*;
public class Listener extends NotificationListenerService {
 static volatile boolean connected;
 @Override public void onListenerConnected(){connected=true;}
 @Override public void onListenerDisconnected(){connected=false;requestRebind(new ComponentName(this,Listener.class));}
 static String text(Bundle b,String key){CharSequence v=b.getCharSequence(key);return v==null?"":v.toString();}
 @Override public void onNotificationPosted(StatusBarNotification sb){
  if(sb==null||getPackageName().equals(sb.getPackageName()))return;
  String pkg=sb.getPackageName();JSONObject cfg=Store.config(this), sources=cfg.optJSONObject("sources");
  if(sources==null||!sources.has(pkg))return;
  Notification n=sb.getNotification();if(n==null||n.extras==null||(n.flags&Notification.FLAG_GROUP_SUMMARY)!=0)return;
  Bundle e=n.extras;String title=text(e,Notification.EXTRA_TITLE), big=text(e,Notification.EXTRA_BIG_TEXT), body=text(e,Notification.EXTRA_TEXT);
  CharSequence[] lines=e.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);StringBuilder more=new StringBuilder();if(lines!=null)for(CharSequence l:lines)if(l!=null)more.append(l).append('\n');
  if(Parser.SECRET.matcher(Parser.fold(title+" "+body+" "+big+" "+more)).find())return;
  Parser.Result r=Parser.parse(title,big.trim().isEmpty()?body:big);
  if(r==null&&!body.trim().isEmpty()&&!body.equals(big))r=Parser.parse(title,body);
  if(r==null&&more.length()>0)r=Parser.parse(title,more.toString());
  if(r==null){Store.diag(this,pkg,"Received, format not recognized");return;}
  try{
   String account=sources.optString(pkg);long amount=r.amount();boolean out=amount<0;
   String id=java.util.UUID.nameUUIDFromBytes((sb.getKey()+"|"+sb.getPostTime()+"|"+amount).getBytes(StandardCharsets.UTF_8)).toString();
   if(Store.find(this,id)!=null)return;
   boolean dup=false;JSONArray recent=Store.rows(this);for(int j=recent.length()-1;j>=0;j--){JSONObject o=recent.optJSONObject(j);if(o!=null&&Math.abs(sb.getPostTime()-o.optLong("time"))<=120000&&amount==o.optLong("amount")&&!account.equals(o.optString("account"))){dup=true;break;}}
   String merchant=r.merchant(), key=Parser.key(amount,merchant);
   JSONObject names=cfg.optJSONObject("catNames"), mc=cfg.optJSONObject("merchantCats");
   String cat="";if(!merchant.isEmpty()&&mc!=null&&names!=null){String c=mc.optString(key,"");if(names.has(c))cat=c;}
   String effCat=cat.isEmpty()?(out?"uo":"ui"):cat;
   int pct=cfg.optInt(out?"out":"in",out?60:50);String person=cfg.optString(out?"outPerson":"inPerson",out?"Girlfriend":"Friend");
   String decision="",why="";boolean reviewOnly=r.reviewOnly()||dup;
   if(!reviewOnly){
    JSONArray rec=cfg.optJSONArray("recurring");if(rec!=null&&!merchant.isEmpty())for(int i=0;i<rec.length();i++){JSONObject it=rec.optJSONObject(i);if(it==null||!key.equals(it.optString("key")))continue;long a=Math.abs(it.optLong("amount"));if(Math.abs(Math.abs(amount)-a)*10<=a){decision="auto";pct=it.optInt("pct",100);person=it.optString("person","");why=it.optString("desc","Recurring payment");break;}}
    JSONArray rules=cfg.optJSONArray("autoRules");if(decision.isEmpty()&&rules!=null)for(int i=0;i<rules.length();i++){JSONObject ru=rules.optJSONObject(i);if(ru==null)continue;boolean hit=ru.optString("type").equals("cat")?effCat.equals(ru.optString("match")):!merchant.isEmpty()&&Parser.fold(merchant).contains(Parser.fold(ru.optString("match")));if(hit){decision="auto";boolean mine=ru.optString("mode").equals("mine");pct=mine?100:ru.optInt("pct",pct);person=mine?"":ru.optString("person");why="Rule \u00b7 "+ru.optString("desc");break;}}
   }
   JSONObject o=new JSONObject();o.put("id",id);o.put("account",account);o.put("time",sb.getPostTime());o.put("amount",amount);o.put("merchant",merchant);o.put("reviewOnly",reviewOnly);o.put("duplicate",dup);o.put("pct",pct);o.put("person",person);o.put("cat",cat);o.put("decision",decision);o.put("why",why);
   if(!Store.append(this,o)){Store.diag(this,pkg,"Received, could not save");return;}
   Store.recap(this,sb.getPostTime());
   Store.p(this).edit().putInt("fresh",Store.p(this).getInt("fresh",0)+(decision.isEmpty()?1:0)).apply();Widget.refresh(this);
   String catName=names==null?"":names.optString(effCat,"");
   boolean posted;
   if(decision.equals("auto")){long share=Math.round(Math.abs(amount)*pct/100.0);if(out)Store.budget(this,effCat,share,sb.getPostTime());posted=post(this,o,"Saved automatically",Store.vnd(amount)+(merchant.isEmpty()?"":" \u00b7 "+merchant)+"\n"+why,false);}
   else posted=post(this,o,Store.vnd(amount)+(merchant.isEmpty()?"":" \u00b7 "+merchant),reviewOnly?(dup?"Possible duplicate \u00b7 tap to review":"Transfer or refund \u00b7 tap to review"):catName+(cat.isEmpty()?" \u00b7 tap Change to pick a category":" (learned)"),!reviewOnly&&cfg.optBoolean("ask",true));
   Store.diag(this,pkg,decision.equals("auto")?"Captured; saved by rule":posted?"Captured; review prompt posted":"Captured in To review; prompt blocked");
  }catch(JSONException ex){Store.diag(this,pkg,"Received, could not save");}
 }
 static PendingIntent action(Context c,String id,String mode){Intent i=new Intent(c,Actions.class).setAction(mode).setData(android.net.Uri.parse("splitprompt://action/"+id+"/"+mode)).putExtra("id",id);return PendingIntent.getBroadcast(c,0,i,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);}
 static boolean post(Context c,JSONObject o,String title,String text,boolean ask){if(!Store.canPost(c,Store.REVIEW))return false;String id=o.optString("id");
  Notification.Builder b=new Notification.Builder(c,Store.REVIEW).setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(title).setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text)).setVisibility(Notification.VISIBILITY_PRIVATE).setContentIntent(Store.openApp(c,id)).setAutoCancel(true);
  if(o.optString("decision").isEmpty()&&!o.optBoolean("reviewOnly")){int p=o.optInt("pct");if(ask)b.addAction(new Notification.Action.Builder(null,"Split "+p+"/"+(100-p)+" \u00b7 "+o.optString("person"),action(c,id,"split")).build());b.addAction(new Notification.Action.Builder(null,"Just me",action(c,id,"mine")).build());}
  b.addAction(new Notification.Action.Builder(null,o.optBoolean("reviewOnly")?"Review":"Change",Store.openApp(c,id)).build());
  try{c.getSystemService(NotificationManager.class).notify(id,1,b.build());return true;}catch(SecurityException ex){return false;}
 }
}
