package local.splitprompt.next;
public class ParserChecks {
 static void eq(String t,String b,long n){Parser.Result r=Parser.parse(t,b);if(r==null||r.amount()!=n)throw new AssertionError(t+" "+b+" -> "+r);}
 static void none(String t,String b){if(Parser.parse(t,b)!=null)throw new AssertionError("Should ignore "+b);}
 public static void main(String[] args){
  eq("- VND 770,000","So du VND 10,000,000",-770000);
  eq("+ VND 450,000","Balance VND 10,000,000",450000);
  eq("HDBank","Thanh toan 240.000 VND tai FAHASA. Han muc con lai 9.000.000 VND",-240000);
  eq("Wallet","Paid 85 000 VND",-85000);
  eq("Wallet","Received VND 120000",120000);
  none("Account","So du 20.000.000 VND");none("Bank","OTP 123456 for purchase VND 500,000");none("Bank","Paid 240,000 VND or 250,000 VND");none("Bank","VND 450,000");
  if(!Parser.parse("+ VND 300,000","Transfer from own account").reviewOnly())throw new AssertionError();
  if(!"FAHASA".equals(Parser.parse("HDBank","Thanh toan 240.000 VND tai FAHASA").merchant()))throw new AssertionError("merchant");
  if(!Parser.key(-1,"  Highlands   Coffee ").equals("out:highlands coffee"))throw new AssertionError("key");
  if(!"B\u00e1ch H\u00f3a Xanh".equals(Parser.parse("Techcombank","Thanh to\u00e1n 770.000 VND t\u1ea1i B\u00e1ch H\u00f3a Xanh l\u00fac 18:12").merchant()))throw new AssertionError("vn merchant");
  if(!"FAHASA".equals(Parser.parse("HDBank","Thanh toan 240.000 VND tai FAHASA. Han muc con lai 9.000.000 VND").merchant()))throw new AssertionError("merchant cut");
  System.out.println("14 parser checks passed");
 }
}