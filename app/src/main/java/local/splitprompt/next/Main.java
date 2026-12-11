package local.splitprompt.next;
import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.*;
import android.provider.DocumentsContract;
import android.provider.Settings;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import com.google.zxing.*;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import java.nio.charset.StandardCharsets;
import org.json.*;
public class Main extends Activity {
 WebView w; volatile String selected=""; boolean authenticating, internalNav; String pendingExport; ValueCallback<Uri[]> picker;
 @Override public void onCreate(Bundle b){super.onCreate(b);Store.channels(this);w=new WebView(this);WebSettings ws=w.getSettings();ws.setJavaScriptEnabled(true);ws.setDomStorageEnabled(true);ws.setAllowFileAccess(false);ws.setAllowContentAccess(false);w.addJavascriptInterface(new Bridge(),"Android");
  w.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;} @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){String url=r.getUrl().toString();String file=url.equals("https://splitprompt.invalid/index.html")?"index.html":url.equals("https://splitprompt.invalid/app.js")?"app.js":null;try{if(file!=null)return new WebResourceResponse(file.endsWith("html")?"text/html":"text/javascript","UTF-8",getAssets().open(file));}catch(Exception ignored){}return new WebResourceResponse("text/plain","UTF-8",new java.io.ByteArrayInputStream(new byte[0]));}});
  w.setWebChromeClient(new WebChromeClient(){@Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> cb,FileChooserParams params){if(picker!=null)picker.onReceiveValue(null);picker=cb;try{internalNav=true;startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json"),4);}catch(ActivityNotFoundException ex){picker.onReceiveValue(null);picker=null;}return true;}});
  w.setOnApplyWindowInsetsListener((v,i)->{if(Build.VERSION.SDK_INT>=30){android.graphics.Insets a=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.ime());v.setPadding(a.left,a.top,a.right,a.bottom);}else v.setPadding(0,i.getSystemWindowInsetTop(),0,i.getSystemWindowInsetBottom());return i;});
  setContentView(w);selected=target(getIntent());w.loadUrl("https://splitprompt.invalid/index.html");}
 String target(Intent i){String s=i.getStringExtra("target");return s!=null&&s.matches("[0-9a-f-]{36}|recap:\\d{4}-\\d{2}|budget|home")?s:"";}
 @Override protected void onNewIntent(Intent i){super.onNewIntent(i);selected=target(i);js("window.nativeSync&&nativeSync()");}
 @Override protected void onResume(){super.onResume();internalNav=false;js("window.nativeSync&&nativeSync()");}
 @Override protected void onPause(){super.onPause();if(!authenticating&&!internalNav)js("window.onAppHidden&&onAppHidden()");}
 void js(String s){if(w!=null)w.post(()->w.evaluateJavascript(s,null));}
 void unlocked(){authenticating=false;js("window.onUnlocked&&onUnlocked()");}
 void doUnlock(){KeyguardManager km=getSystemService(KeyguardManager.class);if(!km.isDeviceSecure()){unlocked();return;}
  if(Build.VERSION.SDK_INT>=28){BiometricPrompt.Builder pb=new BiometricPrompt.Builder(this).setTitle("Unlock Split Prompt");if(Build.VERSION.SDK_INT>=30)pb.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK|BiometricManager.Authenticators.DEVICE_CREDENTIAL);else if(Build.VERSION.SDK_INT>=29)pb.setDeviceCredentialAllowed(true);else pb.setNegativeButton("Use PIN",getMainExecutor(),(d,x)->credential());
   authenticating=true;pb.build().authenticate(new CancellationSignal(),getMainExecutor(),new BiometricPrompt.AuthenticationCallback(){@Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r){unlocked();} @Override public void onAuthenticationError(int code,CharSequence msg){authenticating=false;}});}
  else credential();}
 void credential(){KeyguardManager km=getSystemService(KeyguardManager.class);Intent i=km.createConfirmDeviceCredentialIntent("Unlock Split Prompt",null);if(i==null){unlocked();return;}authenticating=true;startActivityForResult(i,5);}
 String displayName(Uri u){try(Cursor c=getContentResolver().query(u,new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME},null,null,null)){if(c!=null&&c.moveToFirst())return c.getString(0);}catch(Exception ignored){}return "Selected folder";}
 public class Bridge {
  @JavascriptInterface public String snapshot(){JSONObject o=new JSONObject();NotificationManager n=getSystemService(NotificationManager.class);String enabled=Settings.Secure.getString(getContentResolver(),"enabled_notification_listeners");boolean allowed=false;if(enabled!=null)for(String s:enabled.split(":")){ComponentName c=ComponentName.unflattenFromString(s);if(new ComponentName(Main.this,Listener.class).equals(c))allowed=true;}
   Store.put(o,"allowed",allowed);Store.put(o,"connected",Listener.connected);Store.put(o,"prompts",Store.canPost(Main.this,Store.REVIEW));Store.put(o,"rows",Store.rows(Main.this));Store.put(o,"diag",Store.obj(Store.p(Main.this).getString("diag","{}")));Store.put(o,"alerted",Store.alerted(Main.this));Store.put(o,"recapSent",Store.p(Main.this).getString("recapSent",""));Store.put(o,"selected",selected);Store.put(o,"folder",Store.p(Main.this).getString("folderName",""));return o.toString();}
  @JavascriptInterface public void clearSelection(){selected="";}
  @JavascriptInterface public String apps(){JSONArray a=new JSONArray();java.util.HashSet<String> seen=new java.util.HashSet<>();PackageManager pm=getPackageManager();for(ResolveInfo r:pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER),0)){String p=r.activityInfo.packageName;if(p.equals(getPackageName())||!seen.add(p))continue;JSONObject o=new JSONObject();Store.put(o,"pkg",p);Store.put(o,"name",r.loadLabel(pm).toString());a.put(o);}return a.toString();}
  @JavascriptInterface public void configure(String data){if(data.length()<500000)Store.p(Main.this).edit().putString("config",Store.obj(data).toString()).apply();}
  @JavascriptInterface public void forget(String ids){Store.forget(Main.this,Store.arr(ids));}
  @JavascriptInterface public void widget(String data){if(data.length()<4000){Store.p(Main.this).edit().putString("widget",data).putInt("fresh",0).apply();Widget.refresh(Main.this);}}
  @JavascriptInterface public void notify(String title,String text,String target){if(title.length()<200&&text.length()<1000)Store.update(Main.this,target.startsWith("recap")?"recap":"budget-app",title,text,target);}
  @JavascriptInterface public void recapSent(String m){if(m.matches("\\d{4}-\\d{2}"))Store.p(Main.this).edit().putString("recapSent",m).apply();}
  @JavascriptInterface public void access(){runOnUiThread(()->{internalNav=true;startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));});}
  @JavascriptInterface public void prompts(){runOnUiThread(()->{if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},2);else{internalNav=true;startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));}});}
  @JavascriptInterface public void cancel(String id){getSystemService(NotificationManager.class).cancel(id,1);}
  @JavascriptInterface public void test(){if(Store.canPost(Main.this,Store.REVIEW))getSystemService(NotificationManager.class).notify("test",2,new Notification.Builder(Main.this,Store.REVIEW).setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("Split Prompt test").setContentText("Review prompts are on. This does not test bank capture.").setAutoCancel(true).build());}
  @JavascriptInterface public boolean canLock(){return getSystemService(KeyguardManager.class).isDeviceSecure();}
  @JavascriptInterface public void unlock(){runOnUiThread(Main.this::doUnlock);}
  @JavascriptInterface public void pickFolder(){runOnUiThread(()->{internalNav=true;startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE),6);});}
  @JavascriptInterface public String backupTo(String json){String tree=Store.p(Main.this).getString("folder","");if(tree.isEmpty())return "Choose a backup folder first.";try{Uri t=Uri.parse(tree);Uri parent=DocumentsContract.buildDocumentUriUsingTree(t,DocumentsContract.getTreeDocumentId(t));String name="SplitPrompt_Backup_"+new java.text.SimpleDateFormat("yyyy-MM-dd_HHmm",java.util.Locale.US).format(new java.util.Date())+".json";Uri f=DocumentsContract.createDocument(getContentResolver(),parent,"application/json",name);if(f==null)return "Could not create the backup file.";try(java.io.OutputStream out=getContentResolver().openOutputStream(f)){if(out==null)return "Could not write the backup file.";out.write(json.getBytes(StandardCharsets.UTF_8));}return "ok";}catch(Exception e){return "Backup failed. Choose the folder again.";}}
  @JavascriptInterface public String qr(String text){if(text.length()>512)return "";try{java.util.HashMap<EncodeHintType,Object> h=new java.util.HashMap<>();h.put(EncodeHintType.MARGIN,2);h.put(EncodeHintType.CHARACTER_SET,"UTF-8");BitMatrix m=new QRCodeWriter().encode(text,BarcodeFormat.QR_CODE,480,480,h);int wd=m.getWidth(),ht=m.getHeight();int[] px=new int[wd*ht];for(int y=0;y<ht;y++)for(int x=0;x<wd;x++)px[y*wd+x]=m.get(x,y)?0xFF000000:0xFFFFFFFF;Bitmap bm=Bitmap.createBitmap(px,wd,ht,Bitmap.Config.ARGB_8888);java.io.ByteArrayOutputStream o=new java.io.ByteArrayOutputStream();bm.compress(Bitmap.CompressFormat.PNG,100,o);return "data:image/png;base64,"+Base64.encodeToString(o.toByteArray(),Base64.NO_WRAP);}catch(Exception e){return "";}}
  @JavascriptInterface public void exportData(String data){
   if(data.length()>5000000){exportStatus("Backup is too large to export.");return;}
   runOnUiThread(()->{pendingExport=data;internalNav=true;try{startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE,"SplitPrompt_Backup.json"),3);}catch(ActivityNotFoundException ex){pendingExport=null;internalNav=false;exportStatus("No file picker is available.");}});
  }
 }
 @Override protected void onActivityResult(int req,int res,Intent data){super.onActivityResult(req,res,data);
  if(req==4){if(picker!=null){picker.onReceiveValue(res==RESULT_OK&&data!=null&&data.getData()!=null?new Uri[]{data.getData()}:null);picker=null;}return;}
  if(req==5){if(res==RESULT_OK)unlocked();else authenticating=false;return;}
  if(req==6){if(res==RESULT_OK&&data!=null&&data.getData()!=null){Uri u=data.getData();try{getContentResolver().takePersistableUriPermission(u,Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);String name=displayName(DocumentsContract.buildDocumentUriUsingTree(u,DocumentsContract.getTreeDocumentId(u)));Store.p(this).edit().putString("folder",u.toString()).putString("folderName",name).apply();js("window.onFolder&&onFolder("+JSONObject.quote(name)+")");}catch(Exception e){android.widget.Toast.makeText(this,"This location can't be used for automatic backups",android.widget.Toast.LENGTH_LONG).show();}}return;}
  if(req==3){String payload=pendingExport;pendingExport=null;
   if(res!=RESULT_OK){exportStatus("Backup canceled.");return;}
   if(data==null||data.getData()==null||payload==null){exportStatus("Backup could not be saved.");return;}
   try(java.io.OutputStream out=getContentResolver().openOutputStream(data.getData())){if(out==null)throw new java.io.IOException("No output stream");out.write(payload.getBytes(StandardCharsets.UTF_8));}
   catch(Exception e){exportStatus("Backup could not be saved.");return;}
   exportStatus("Backup saved.");
  }
 }
 void exportStatus(String msg){js("window.onBackupExport&&onBackupExport("+JSONObject.quote(msg)+")");}
}
