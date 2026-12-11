package local.splitprompt.next;
import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.*;
final class Parser {
 static String fold(String s){return Normalizer.normalize(s,Normalizer.Form.NFD).replaceAll("\\p{M}+","").replace('\u0111','d').replace('\u0110','D').replace('\u2212','-').replace('\u00a0',' ').toLowerCase(Locale.ROOT);}
 static String key(long amount,String merchant){return (amount<0?"out":"in")+":"+Normalizer.normalize(merchant,Normalizer.Form.NFKC).trim().toLowerCase(Locale.ROOT).replaceAll("\\s+"," ");}
 static final String NUM="(\\d{1,3}(?:[., ]\\d{3})+|\\d+)";
 static final String CUR="(?:vnd|vn\\u0111|\\u20ab|d)(?![a-z])";
 static final Pattern MONEY=Pattern.compile("(?<![\\d.,])([+-])?\\s*(?:"+CUR+"\\s*"+NUM+"|"+NUM+"\\s*"+CUR+")(?![\\d.,])");
 static final Pattern BAL=Pattern.compile("so du|balance|han muc|available|remaining|con lai");
 static final Pattern OUT=Pattern.compile("thanh toan|chi tieu|mua hang|ghi no|debited|purchase|paid|chuyen tien di|rut tien");
 static final Pattern IN=Pattern.compile("nhan tien|ghi co|credited|received|tien vao|chuyen tien den");
 static final Pattern SECRET=Pattern.compile("\\botp\\b|one.time|verification code|ma xac thuc|mat khau|security code|passcode|ma bao mat");
 static final Pattern TRANSFER=Pattern.compile("chuyen khoan|chuyen tien|transfer|top.up|nap tien|hoan tien|refund|repayment");
 static final Pattern STOP=Pattern.compile("\\.\\s|\\s\\d|\\s(?:so du|balance|han muc|luc|ngay|vao|on|ref|ma gd|noi dung|nd)\\b");
 static String cleanMerchant(String raw){String c=raw.trim();Matcher m=STOP.matcher(fold(c));if(m.find())c=c.substring(0,m.start());c=c.replaceAll("[.\\s-]+$","").trim();if(c.length()<2||c.length()>45||c.matches(".*\\d.*"))return "";return c;}
 record Result(long amount, boolean reviewOnly, String merchant) {}
 static Result parse(String title,String body){
  String t=fold(title), b=fold(body), both=t+"\n"+b;
  if(SECRET.matcher(both).find())return null;
  boolean transfer=TRANSFER.matcher(both).find();
  for(String raw:new String[]{title,body}){
   String x=fold(raw); Matcher bal=BAL.matcher(x); if(bal.find())x=x.substring(0,bal.start());
   Matcher m=MONEY.matcher(x); if(!m.find())continue;
   String sign=m.group(1), n=m.group(2)!=null?m.group(2):m.group(3);
   if(m.find())return null;
   boolean out=OUT.matcher(both).find(), in=IN.matcher(both).find();
   if(sign==null && out==in)continue;
   try{long v=Long.parseLong(n.replaceAll("[^0-9]",""));if(v<=0||v>1000000000000L)return null;
    Matcher merch=Pattern.compile("(?iu)(?:\\bt\u1ea1i\\b|\\btai\\b|\\bat\\b)\\s+([\\p{L}\\p{N} &.'-]{2,60})").matcher(raw);
    String name="";if(merch.find())name=cleanMerchant(merch.group(1));
    return new Result((sign==null?out:sign.equals("-"))?-v:v,transfer,name);
   }catch(NumberFormatException e){return null;}
  }return null;
 }
}
