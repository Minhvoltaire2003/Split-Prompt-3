'use strict';
/* ===== Utilities ===== */
const $=id=>document.getElementById(id), q=(s,r=document)=>r.querySelector(s), qa=(s,r=document)=>[...r.querySelectorAll(s)], A=window.Android||null;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>(n<0?'−':'')+'₫'+Math.abs(Math.round(n)).toLocaleString('en-US');
const compact=n=>{const a=Math.abs(n),sg=n<0?'−':'';return a>=1e6?sg+'₫'+(a/1e6).toFixed(2)+'m':a>=1000?sg+'₫'+Math.round(a/1000)+'k':fmt(n)};
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today=()=>ymd(new Date()), thisMonth=()=>today().slice(0,7);
const dim=m=>{const [y,mo]=m.split('-').map(Number);return new Date(y,mo,0).getDate()};
const addMonths=(m,k)=>{const [y,mo]=m.split('-').map(Number);return ymd(new Date(y,mo-1+k,1)).slice(0,7)};
const dateOf=d=>new Date(d+'T12:00:00');
const loc=()=>s.prefs.lang==='vi'?'vi-VN':'en-US';
const monthName=(m,o={month:'long',year:'numeric'})=>dateOf(m+'-01').toLocaleDateString(loc(),o);
const uid=()=>{try{return crypto.randomUUID()}catch{return 'id-'+Date.now().toString(16)+'-'+Math.random().toString(16).slice(2,10)}};
const validId=x=>typeof x==='string'&&/^[a-z0-9-]{1,40}$/.test(x);
const fold=x=>String(x).normalize('NFD').replace(/\p{M}+/gu,'').replace(/đ/g,'d').replace(/Đ/g,'D');
/* ===== State ===== */
const fresh=()=>({v:5,cats:[['g','Groceries','out',null],['d','Dining','out',null],['t','Transport','out',null],['s','Shopping','out',null],['sal','Salary','in',null],['side','Side income','in',null],['uo','Uncategorized','out',null],['ui','Uncategorized','in',null]],
 accts:[['tc','Techcombank',0,'970407',''],['hd','HDBank',0,'970437',''],['hs','HSBC',0,'458761',''],['mm','MoMo',0,'',''],['zp','ZaloPay',0,'',''],['cash','Cash',0,'','']],
 tx:[],done:{},rules:{},picks:{},autoRules:[],recurring:{},sources:{},autoLog:[],
 prefs:{ask:true,out:60,in:50,outPerson:'Girlfriend',inPerson:'Friend',people:['Girlfriend','Friend'],hide:false,setup:false,theme:'auto',accent:'c1',hero:'grad',custom:'',lang:'en',lock:false,autoBackup:false,lastBackup:'',folder:'',budgetAlerts:true,monthlyRecap:true,alerted:{},recapSent:''}});
function hydrate(x){const f=fresh();for(const k of Object.keys(f))if(x[k]===undefined)x[k]=f[k];x.prefs={...f.prefs,...(x.prefs||{})};
 x.accts=x.accts.map(a=>[a[0],a[1],Number(a[2])||0,a[3]??(f.accts.find(b=>b[0]===a[0])?.[3]||''),a[4]??'']);
 for(const t of x.tx){t.repayments??=[];t.paid??=0;t.payer??='';t.note??='';t.why??='';t.time??='';t.who??='';t.pct??=100}return x}
function migrate(o){const n=fresh();for(const k of ['cats','tx','done','rules','picks','sources'])if(o[k])n[k]=o[k];if(o.accts)n.accts=o.accts;
 for(const k of ['ask','out','in','outPerson','inPerson','people','hide','theme','accent','hero','custom'])if(o[k]!==undefined)n.prefs[k]=o[k];n.prefs.setup=!!o.setup;return n}
let s;try{const raw=localStorage.getItem('splitprompt5');if(raw)s=JSON.parse(raw);else{const old=localStorage.getItem('splitprompt4');s=old?migrate(JSON.parse(old)):fresh()}}catch{s=fresh()}
hydrate(s);const P=()=>s.prefs;
let snap={rows:[],diag:{},allowed:false,connected:false,prompts:false,alerted:{},recapSent:'',selected:'',folder:''}, apps=[], undo=null, toastTimer=0, filter='all', page='', month=thisMonth();
/* ===== Model helpers ===== */
const personal=t=>t.kind==='expense'||t.kind==='income';
const dir=n=>n<0?'out':'in';
const own=t=>Math.round(Math.abs(t.amount)*t.pct/100);
const cat=id=>s.cats.find(c=>c[0]===id), acct=id=>s.accts.find(a=>a[0]===id), aname=id=>acct(id)?.[1]||'Unknown account';
const icons={g:'🛒',d:'🍜',t:'🛵',s:'🛍️',sal:'💰',side:'💼',uo:'❔',ui:'❔'};
const icon=c=>{c=typeof c==='string'?cat(c):c;return c?icons[c[0]]||(c[2]==='out'?'🏷️':'📥'):'❔'};
const monthTx=m=>s.tx.filter(t=>personal(t)&&t.date.startsWith(m));
const spent=(list,f=()=>true)=>list.reduce((n,t)=>n+(t.amount<0&&f(t)?own(t):0),0);
const earned=(list,f=()=>true)=>list.reduce((n,t)=>n+(t.amount>0&&f(t)?own(t):0),0);
const catTotal=(list,id)=>list.reduce((n,t)=>n+(t.cat===id?own(t):0),0);
const merchantKey=(n,m)=>dir(n)+':'+String(m).normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const amtTxt=(n,full)=>P().hide?'••••':(full?fmt(n):compact(n));
const balance=id=>{const a=acct(id);if(!a)return 0;let n=a[2];for(const t of s.tx){if(!t.payer&&t.account===id)n+=t.amount;if(t.kind==='transfer'&&t.to===id)n+=Math.abs(t.amount);for(const p of t.repayments)if(p.account===id)n+=p.amount}return n};
function guess(n,m){const k=s.rules[merchantKey(n,m)];return cat(k)?.[2]===dir(n)?k:n<0?'uo':'ui'}
const leftOf=t=>{const back=t.repayments.reduce((n,p)=>n+Math.abs(p.amount),0);const owed=t.payer?own(t):Math.abs(t.amount)-own(t);return Math.max(0,owed-back)};
const theyOwe=t=>!t.payer&&t.amount<0;
function people(){const m=new Map();for(const t of s.tx){if(!personal(t)||!t.who)continue;const left=leftOf(t);if(left<=0)continue;if(!m.has(t.who))m.set(t.who,{who:t.who,inRows:[],outRows:[],inTotal:0,outTotal:0});const g=m.get(t.who);if(theyOwe(t)){g.inRows.push({t,left});g.inTotal+=left}else{g.outRows.push({t,left});g.outTotal+=left}}return [...m.values()].map(g=>({...g,net:g.inTotal-g.outTotal})).sort((a,b)=>Math.abs(b.net)-Math.abs(a.net))}
const ruleDesc=r=>(r.type==='cat'?(cat(r.match)?.[1]||'Deleted category'):'“'+r.match+'”')+' → '+(r.mode==='mine'?'Just me':`Split ${r.pct}/${100-r.pct} with ${r.person}`);
const ruleHit=(r,t)=>r.type==='cat'?t.cat===r.match:fold(t.name).toLowerCase().includes(fold(r.match).toLowerCase());
const recurDesc=r=>!r.on?'Off · asks each time':r.mode==='mine'?'Saved as Just me':`Split ${r.pct}/${100-r.pct} · ${r.person}`;
/* ===== Persistence and native sync ===== */
let persistedDone={};
try{persistedDone=JSON.parse(localStorage.getItem('splitprompt5')||'{}').done||{}}catch{}
function persist(){try{localStorage.setItem('splitprompt5',JSON.stringify(s));persistedDone={...s.done}}catch{toast('Could not save on this phone. Free some storage and try again.');return false}pushNative();return true}
function recapText(m){if(P().hide)return 'Open Split Prompt to view your monthly recap.';const l=monthTx(m),o=spent(l),i=earned(l),top=topCat(l);return `Spent ${compact(o)} · Kept ${compact(i-o)}${top?' · Top: '+top[0][1]:''}`}
function topCat(l){return s.cats.filter(c=>c[2]==='out').map(c=>[c,catTotal(l,c[0])]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1])[0]}
function pushNative(){if(!A)return;const m=thisMonth(),l=monthTx(m),budgets={};for(const c of s.cats)if(c[2]==='out'&&c[3]!=null)budgets[c[0]]={name:c[1],limit:c[3],spent:catTotal(l,c[0])};
 const keep=[m,addMonths(m,-1)];for(const k of Object.keys(P().alerted))if(!keep.includes(k.slice(0,7)))delete P().alerted[k];
 try{A.configure(JSON.stringify({sources:s.sources,hide:P().hide,ask:P().ask,out:P().out,in:P().in,outPerson:P().outPerson,inPerson:P().inPerson,merchantCats:s.rules,catNames:Object.fromEntries(s.cats.map(c=>[c[0],c[1]])),autoRules:s.autoRules.map(r=>({...r,desc:ruleDesc(r)})),recurring:Object.values(s.recurring).filter(r=>r.on).map(r=>({key:r.key,amount:r.amount,pct:r.pct,person:r.person,desc:'Recurring · '+recurDesc(r)})),month:m,budgets,alerted:P().alerted,budgetAlerts:P().budgetAlerts,monthlyRecap:P().monthlyRecap,summary:{month:m,title:'Your '+monthName(m,{month:'long'})+' recap',text:recapText(m)},recapSent:P().recapSent}));
  A.widget(JSON.stringify({count:pending().length,spent:compact(spent(l)),month:monthName(m,{month:'short'}),hide:P().hide}))}catch{}}
const pending=()=>snap.rows.filter(r=>!s.done[r.id]&&!r.decision&&acct(r.account));
function forget(ids){if(A&&ids.length)try{A.forget(JSON.stringify(ids))}catch{}}
let snapKey='';
function nativeSync(){if(!A)return;let n;try{n=JSON.parse(A.snapshot())}catch{return}snap=n;let added=[];
 Object.assign(P().alerted,n.alerted||{});if((n.recapSent||'')>P().recapSent)P().recapSent=n.recapSent;
 const incoming=undo?[]:n.rows.filter(r=>r.decision&&!s.done[r.id]&&acct(r.account));
 const before=incoming.length?structuredClone(s):null;
 for(const r of incoming)added.push(record(r));
 
 const key=JSON.stringify([n.rows.map(r=>r.id+r.decision),n.diag,n.allowed,n.connected,n.prompts,n.folder]);
 if(added.length){detectRecurring();if(!persist()){s=before;added=[]}else{for(const t of added)checkBudget(t);persist();toast(added.length===1?'Saved '+added[0].name:added.length+' transactions saved')}}
 // Retain the native alert until the decision is saved and Undo expires.
 const done=n.rows.filter(r=>s.done[r.id]&&persistedDone[r.id]&&(!undo||undo.done[r.id])).map(r=>r.id);
 if(done.length)forget(done);
 if(added.length||key!==snapKey){snapKey=key;render()}
 if(n.selected&&lockScr.hidden&&!dlg.open){A.clearSelection();openTarget(n.selected)}}
window.nativeSync=nativeSync;
function openTarget(t){if(t==='home'){$('r8-home').checked=true;return}if(t==='budget'){$('r8-home').checked=true;requestAnimationFrame(()=>$('budgetHome').scrollIntoView({block:'center'}));return}
 if(t.startsWith('recap:'))return recapSheet(t.slice(6));const r=pending().find(x=>x.id===t);if(r){$('r8-home').checked=true;return sheet(null,r)}const tx=s.tx.find(x=>x.id===t);if(tx)sheet(tx)}
function record(r){const name=r.merchant||aname(r.account),d=new Date(r.time),out=r.amount<0;const c=r.cat&&cat(r.cat)?.[2]===dir(r.amount)?r.cat:guess(r.amount,name);
 const split=(r.decision==='split'||r.decision==='auto')&&r.pct<100&&!!r.person;
 const t={id:r.id,date:ymd(d),time:pad(d.getHours())+':'+pad(d.getMinutes()),name,account:r.account,to:null,amount:r.amount,kind:out?'expense':'income',cat:c,pct:split?r.pct:100,who:split?r.person:'',payer:'',note:'',origin:'bank',
  why:r.decision==='auto'?(r.why||'Saved by rule'):r.decision==='split'?`Split from the ${aname(r.account)} alert`:`Saved from the ${aname(r.account)} alert as Just me`,paid:0,repayments:[]};
 s.tx.push(t);s.done[r.id]=true;if(r.decision==='auto'){s.autoLog.unshift(t.id);s.autoLog=s.autoLog.slice(0,30)}return t}
function notify(title,text,target){try{A?.notify(title,text,target)}catch{}}
function checkBudget(t){if(!P().budgetAlerts||t.amount>=0||!t.date.startsWith(thisMonth()))return;const c=cat(t.cat);if(!c||c[3]==null)return;const m=thisMonth(),n=catTotal(monthTx(m),c[0]);
 for(const lvl of [100,80]){if(n*100<c[3]*lvl)continue;const k=`${m}|${c[0]}|${lvl}`;if(P().alerted[k])break;P().alerted[k]=true;if(lvl===100)P().alerted[`${m}|${c[0]}|80`]=true;notify(`${c[1]} reached ${lvl}% of its budget`,P().hide?'Open Split Prompt to view your budget.':`${compact(n)} of ${compact(c[3])} this month`,'budget');break}}
function monthlyCheck(){const m=thisMonth(),prev=addMonths(m,-1);if(!P().monthlyRecap||P().recapSent>=prev||!monthTx(prev).length)return;P().recapSent=prev;try{A?.recapSent(prev)}catch{}notify('Your '+monthName(prev,{month:'long'})+' recap',recapText(prev),'recap:'+prev)}
function detectRecurring(){const by=new Map();for(const t of s.tx){if(t.kind!=='expense')continue;const k=merchantKey(t.amount,t.name);if(!by.has(k))by.set(k,[]);by.get(k).push(t)}
 let found=0;for(const [k,list] of by){if(s.recurring[k])continue;const last=list.reduce((a,b)=>a.date>b.date?a:b),base=Math.abs(last.amount);const sim=list.filter(t=>Math.abs(Math.abs(t.amount)-base)*10<=base),ms=new Set(sim.map(t=>t.date.slice(0,7)));
  if(ms.size<2||sim.length>ms.size+1)continue;const days=sim.map(t=>Number(t.date.slice(8)));if(Math.max(...days)-Math.min(...days)>6)continue;
  s.recurring[k]={key:k,name:last.name,amount:last.amount,acct:last.account,mode:last.who?'split':'mine',pct:last.who?last.pct:100,person:last.who||'',on:true};found++}
 if(found)toast(found===1?'Found a recurring payment. Check it in Settings › Splitting.':found+' recurring payments found. Check them in Settings › Splitting.')}
/* ===== UI helpers ===== */
const btn=(text,attrs='',p=false)=>`<button type="button" class="btn${p?' p':''}" ${attrs}>${esc(text)}</button>`;
const options=(rows,v)=>rows.map(([k,l])=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(l)}</option>`).join('');
const dlg=$('actionDialog');
function open(title,html){dlg.innerHTML=`<h3 id="actionTitle">${esc(title)}</h3>${html}<div class="extra">${btn('Close','data-close')}</div>`;if(!dlg.open)dlg.showModal()}
dlg.addEventListener('click',e=>{if(e.target.closest('[data-close]'))dlg.close()});
function toast(msg,canUndo=false){if(!$('lockScr').hidden)return;$('toastMsg').textContent=msg;$('toastUndo').hidden=!(canUndo&&undo);$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').hidden=true;undo=null},6000)}
function change(fn,msg,canUndo=false){const before=structuredClone(s);undo=canUndo?before:null;fn();if(!persist()){s=before;undo=null;render();return false}render();if(msg)toast(msg,canUndo);return true}
$('toastUndo').onclick=()=>{if(!undo)return;const before=s;s=hydrate(structuredClone(undo));if(!persist()){s=before;undo=null;render();return}undo=null;render();toast('Undone')};
function learn(n,name,c){const k=merchantKey(n,name),o=s.picks[k];s.picks[k]={cat:c,n:o?.cat===c?o.n+1:1};if(s.picks[k].n>=2&&s.rules[k]!==c){s.rules[k]=c;return `${name} will now default to ${cat(c)[1]}`}return ''}
/* ===== Home ===== */
function renderHome(){const queue=pending(),list=monthTx(month),card=$('reviewCard'),h=new Date().getHours();
 $('greet').textContent=h<12?'Good morning':h<18?'Good afternoon':'Good evening';
 q('[data-c]').textContent=queue.length;$('caught').hidden=!!queue.length;card.classList.toggle('done',!queue.length);if(queue.length)q('.s1 .hero').before(card);else q('.s1 .two').after(card);
 $('queue').innerHTML=queue.map((r,i)=>{const name=r.merchant||aname(r.account),c=r.cat&&cat(r.cat)?r.cat:guess(r.amount,name);return `<div class="row tap${i?'':' first'}" data-alert-row="${r.id}"><span class="ic" aria-hidden="true">${icon(c)}</span><div><p class="nm">${esc(name)}</p><p class="sub">${esc(aname(r.account))} · ${r.reviewOnly?(r.duplicate?'Possible duplicate':'Transfer or refund?'):esc(cat(c)[1])+(s.rules[merchantKey(r.amount,name)]?' (learned)':' (suggested)')}</p></div><span class="amt num ${r.amount>0?'pos':''}">${r.amount>0?'+':''}${amtTxt(r.amount,true)}</span><div class="acts">${r.reviewOnly?btn('Review',`data-review="${r.id}"`,true):(P().ask?btn(`Split ${r.pct}/${100-r.pct} · ${r.person}`,`data-quick="${r.id}" data-mode="split"`,true):'')+btn('Just me',`data-quick="${r.id}" data-mode="mine"`)+btn('Change',`data-review="${r.id}"`)}</div></div>`}).join('');
 const total=s.accts.reduce((n,a)=>n+balance(a[0]),0);$('total').textContent=P().hide?'₫ ••••••':fmt(total);
 $('chips').innerHTML=s.accts.map(a=>{const b=balance(a[0]);return `<button type="button" class="chip" data-acct="${a[0]}" aria-label="Edit ${esc(a[1])}">${esc(a[1])}<b class="num">${P().hide?'••••':b<0?fmt(b):'₫'+(b/1e6).toFixed(2)+'m'}</b></button>`}).join('');
 $('hideBal').setAttribute('aria-pressed',String(P().hide));$('hideBal').setAttribute('aria-label',P().hide?'Show balances':'Hide balances');
 $('statIn').textContent=amtTxt(earned(list));$('statOut').textContent=amtTxt(spent(list));
 const days=dim(month),pace=month===thisMonth()?(100*Number(today().slice(8))/days).toFixed(1):null;
 $('budgetHome').innerHTML=s.cats.filter(c=>c[2]==='out'&&(c[3]!=null||catTotal(list,c[0]))).map(c=>{const n=catTotal(list,c[0]),b=c[3];return `<button type="button" class="cat" data-bud="${c[0]}" aria-label="${esc(c[1])}: ${amtTxt(n)}${b==null?', no budget':' of '+amtTxt(b)}. Edit limit"><span class="ic" aria-hidden="true">${icon(c)}</span><div><div class="l"><span>${esc(c[1])}</span><span class="mut num">${b==null?'No budget':''}</span></div>${b!=null&&!P().hide?`<div class="bw"><div class="bar" aria-hidden="true"><i class="${n>b?'o':''}" style="width:${Math.min(100,100*n/b)}%"></i></div>${pace?`<b class="pace" aria-hidden="true" style="left:${pace}%"></b>`:''}</div>`:''}</div><span class="amt num">${amtTxt(n)}${b==null?'':' / '+amtTxt(b)}</span></button>`}).join('')||'<p class="mut">No spending yet. Set limits in Settings › Monthly budgets.</p>';
 const auto=s.autoLog.map(id=>s.tx.find(t=>t.id===id)).filter(Boolean);$('autoCard').hidden=!auto.length;
 $('autoList').innerHTML=auto.slice(0,5).map((t,i)=>`<div class="row${i?'':' first'}"><span class="ic" aria-hidden="true">${icon(t.cat)}</span><div><p class="nm">${esc(t.name)}</p><p class="sub">${esc(t.why)}</p></div><span class="amt num ${t.amount>0?'pos':''}">${amtTxt(t.amount,true)}</span><div class="acts">${btn('Change',`data-edit="${t.id}"`)}</div></div>`).join('');
 const ps=people();$('sharedRows').innerHTML=ps.map((g,i)=>`<div class="row${i?'':' first'}"><span class="ic" aria-hidden="true">${esc(g.who[0].toUpperCase())}</span><div><p class="nm">${g.net>0?esc(g.who)+' owes you':g.net<0?'You owe '+esc(g.who):'Even with '+esc(g.who)}</p><p class="sub">${g.inTotal&&g.outTotal?`${amtTxt(g.inTotal)} owed to you · ${amtTxt(g.outTotal)} you owe`:(g.inRows.length+g.outRows.length===1?'From '+esc((g.inRows[0]||g.outRows[0]).t.name):(g.inRows.length+g.outRows.length)+' shared transactions')}</p></div><span class="amt num ${g.net>0?'pos':''}">${amtTxt(Math.abs(g.net),true)}</span><button type="button" class="btn settle" data-person-settle="${esc(g.who)}">${g.net<0?'Pay back':'Settle up'}</button></div>`).join('')||'<p class="mut">No outstanding splits.</p>';
 $('settlementList').innerHTML=ps.flatMap(g=>[...g.inRows,...g.outRows].map(({t,left})=>`<p>${esc(g.who)} · ${esc(t.name)} · ${amtTxt(left,true)} ${theyOwe(t)?'owed to you':'you owe'}</p>`)).join('')||'<p class="mut">No unsettled transactions.</p>'}
/* ===== Activity ===== */
function renderLedger(){const text=fold($('actSearch').value.trim().toLowerCase()),src=$('fSrc').value,c=$('fCat').value,groups=new Map();
 for(const t of [...s.tx].sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time))){if(!t.date.startsWith(month))continue;if(src&&t.account!==src&&t.to!==src)continue;if(c&&t.cat!==c)continue;
  if(filter==='split'&&!t.who)continue;if((filter==='in'||filter==='out')&&(!personal(t)||dir(t.amount)!==filter))continue;
  if(text&&!fold([t.name,t.who,t.note,aname(t.account),cat(t.cat)?.[1]].join(' ').toLowerCase()).includes(text))continue;
  if(!groups.has(t.date))groups.set(t.date,[]);groups.get(t.date).push(t)}
 $('ledger').innerHTML=[...groups].map(([d,rows])=>`<p class="day">${esc(dateOf(d).toLocaleDateString(loc(),{weekday:'short',month:'short',day:'numeric'}).toUpperCase())}</p><div class="card" style="padding-top:6px;padding-bottom:6px">${rows.map((t,i)=>`<button type="button" class="row${i?'':' first'}" data-edit="${t.id}"><span class="ic" aria-hidden="true">${personal(t)?icon(t.cat):'🔁'}</span><div><p class="nm">${esc(t.name)}</p><p class="sub">${esc(t.payer?'Paid by '+t.payer:aname(t.account))}${t.time?' · '+esc(t.time):''} · ${esc(personal(t)?cat(t.cat)?.[1]||'Uncategorized':t.kind==='transfer'?'Own transfer':'Repayment or refund')}${t.who?' · Split with '+esc(t.who):''}</p></div><span class="amt num ${t.amount>0&&personal(t)?'pos':''}" ${personal(t)?'':'style="color:var(--mut)"'}>${t.amount>0?'+':''}${amtTxt(t.amount,true)}</span></button>`).join('')}</div>`).join('')||'<p class="mut extra">No matching transactions.</p>'}
/* ===== Transaction sheet ===== */
function chipGrid(d,sel){const list=s.cats.filter(c=>c[2]===d).sort((a,b)=>(b[0]===sel)-(a[0]===sel)||s.tx.filter(t=>t.cat===b[0]).length-s.tx.filter(t=>t.cat===a[0]).length);return `<fieldset class="cg"><legend>Category</legend>${list.map(c=>`<label><input type="radio" name="cat" value="${c[0]}" ${c[0]===sel?'checked':''}><span class="e" aria-hidden="true">${icon(c)}</span><span>${esc(c[1])}</span></label>`).join('')}</fieldset>`}
function sheet(t,r){const n=t?.amount??r?.amount??-1,locked=!!t?.repayments.length,name=t?.name??r?.merchant??'',a=t?.account??r?.account??'cash',who=t?.who??'',kind=t?.kind??(n<0?'expense':'income');
 const d=t?.date??(r?ymd(new Date(r.time)):month===thisMonth()?today():month+'-01'),tm=t?.time??(r?(()=>{const x=new Date(r.time);return pad(x.getHours())+':'+pad(x.getMinutes())})():'');
 open(t?'Edit transaction':r?'Review transaction':'Add transaction',`${t?.why?`<p class="why">Why it's here: ${esc(t.why)}</p>`:''}${r?.duplicate?'<p class="why">Another account reported the same amount within 2 minutes. Check Activity before saving, or ignore this alert if it is the same payment.</p>':''}${locked?'<p class="why">This transaction has a recorded repayment, so its amount and split are locked.</p>':''}
 <form id="txForm"><label>Merchant or description<input name="name" maxlength="60" required value="${esc(name||(r?aname(a):''))}"></label>
 <label>Type<select name="kind" ${locked?'disabled':''}>${options([['expense','Money out'],['income','Money in'],['transfer','Own-account transfer'],['adjustment','Repayment or refund (not income or spending)']],kind)}</select></label>
 <label>Amount (₫)<input name="amount" type="number" min="1" max="1000000000000" step="1" inputmode="numeric" required ${locked?'readonly':''} value="${t||r?Math.abs(n):''}"></label>
 <label>Date<input name="date" type="date" required value="${esc(d)}"></label>
 <label>Account<select name="account" ${locked?'disabled':''}>${options(s.accts.map(x=>[x[0],x[1]]),a)}</select></label>
 <label id="toL" hidden>To account<select name="to">${options(s.accts.map(x=>[x[0],x[1]]),t?.to)}</select></label>
 <label id="adjL" hidden>Direction<select name="adj">${options([['out','Money out'],['in','Money in']],dir(n))}</select></label>
 <div id="txCats"></div>
 <label id="whoL">Split with<select name="who" ${locked?'disabled':''}>${options([['','Just me'],...[...new Set([...P().people,who].filter(Boolean))].map(x=>[x,x])],who)}</select></label>
 <label id="payerL" hidden>Paid by<select name="payer" ${locked?'disabled':''}>${options([['','Me'],['them','The other person']],t?.payer?'them':'')}</select></label>
 <label id="pctL" hidden>My share (%)<input name="pct" type="number" min="1" max="99" step="1" ${locked?'readonly':''} value="${who?t.pct:n<0?P().out:P().in}"></label>
 <p class="mut" id="shareMath"></p>
 <label>Note<input name="note" maxlength="120" value="${esc(t?.note||'')}"></label>
 <button class="btn p">Save</button></form>${r?btn('Ignore alert','id="ignoreAlert"'):t&&!locked?btn('Delete transaction','id="deleteTx"'):''}`);
 const f=$('txForm'),x=f.elements;
 const sync=()=>{const k=x.kind.value,p=personal({kind:k}),dd=k==='income'?'in':'out',cur=x.cat?.value;const sel=cur&&cat(cur)?.[2]===dd?cur:t&&cat(t.cat)?.[2]===dd?t.cat:guess(dd==='in'?1:-1,x.name.value);
  $('toL').hidden=k!=='transfer';$('adjL').hidden=k!=='adjustment';$('whoL').hidden=!p;$('payerL').hidden=!p||k!=='expense'||!x.who.value;$('pctL').hidden=!p||!x.who.value;$('txCats').innerHTML=p?chipGrid(dd,sel):'';math()};
 const math=()=>{const v=Number(x.amount.value),pc=Number(x.pct.value);$('shareMath').textContent=!$('pctL').hidden&&v>0&&pc>=1&&pc<=99?`My share ${fmt(Math.round(v*pc/100))} · ${x.who.value}'s share ${fmt(v-Math.round(v*pc/100))}`:''};
 x.kind.onchange=()=>{x.pct.value=x.kind.value==='income'?P().in:P().out;sync()};x.who.onchange=sync;x.amount.oninput=math;x.pct.oninput=math;sync();
 f.onsubmit=e=>{e.preventDefault();const k=x.kind.value,nm=x.name.value.trim(),v=Number(x.amount.value),p=personal({kind:k}),person=p?x.who.value:'',pct=person?Number(x.pct.value):100,c=p?x.cat?.value:null,payer=person&&k==='expense'&&x.payer.value==='them'?person:'';
  if(!nm||!Number.isSafeInteger(v)||v<1||v>1e12)return toast('Check the name and amount.');if(person&&(!Number.isInteger(pct)||pct<1||pct>99))return toast('Enter a whole share from 1 to 99.');if(p&&!cat(c))return toast('Choose a category.');if(!/^\d{4}-\d{2}-\d{2}$/.test(x.date.value))return toast('Choose a date.');
  if(k==='transfer'&&x.account.value===x.to.value)return toast('Choose a different destination account.');
  const amount=k==='income'||(k==='adjustment'&&x.adj.value==='in')?v:-v;
  const item={id:t?.id??r?.id??uid(),date:x.date.value,time:tm,name:nm,account:x.account.value,to:k==='transfer'?x.to.value:null,amount,kind:k,cat:c,pct,who:person,payer,note:x.note.value.trim(),origin:t?.origin??(r?'bank':'manual'),why:t?(t.why&&!t.why.startsWith('Edited')?'Edited by you · originally: '+t.why:t.why||'Edited by you'):r?`Reviewed from the ${aname(r.account)} alert`:'Added by you',paid:0,repayments:t?.repayments??[]};
  let msg='Transaction saved';dlg.close();
  if(change(()=>{if(t)s.tx=s.tx.map(z=>z.id===t.id?item:z);else s.tx.push(item);if(r){s.done[r.id]=true;try{A?.cancel(r.id)}catch{}/* Retained for Undo; nativeSync cleans up. */}
   if(p&&nm&&(!t||t.cat!==c)){const l=learn(amount,nm,c);if(l)msg=l}detectRecurring()},null,true)){checkBudget(item);persist();toast(msg,true)}};
 if(r)$('ignoreAlert').onclick=()=>{dlg.close();change(()=>{s.done[r.id]=true;try{A?.cancel(r.id)}catch{}/* Retained for Undo; nativeSync cleans up. */},'Alert ignored',true)};
 if($('deleteTx'))$('deleteTx').onclick=()=>{if(!confirm('Delete this transaction?'))return;dlg.close();change(()=>{s.tx=s.tx.filter(z=>z.id!==t.id);s.autoLog=s.autoLog.filter(id=>id!==t.id)},'Transaction deleted',true)}}
/* ===== Budgets ===== */
function renderBudgetFields(){const l=monthTx(thisMonth());$('budgetFields').innerHTML=[['out','Spending'],['in','Income']].map(([d,title])=>`<section class="budgetGroup"><h4>${title}</h4>${s.cats.filter(c=>c[2]===d).map(c=>`<div class="budgetRow"><span class="ic" aria-hidden="true">${icon(c)}</span><div><p>${esc(c[1])}</p><p class="mut">${c[3]==null?(d==='out'?'No budget':'No target'):fmt(c[3])+' / month · '+compact(catTotal(l,c[0]))+(d==='out'?' spent':' received')+' this month'}</p></div><div class="budgetButtons">${btn(c[3]==null?(d==='out'?'Add budget':'Add target'):'Edit',`data-edit-budget="${c[0]}"`,c[3]==null)}${c[3]==null?'':`<button type="button" class="btn budgetRemove" data-remove-budget="${c[0]}">${d==='out'?'Remove budget':'Remove target'}</button>`}</div></div>`).join('')}</section>`).join('')}
function budgetSheet(c){if(!c)return;const out=c[2]==='out';open(c[3]==null?(out?'Add budget':'Add target'):(out?'Edit budget':'Edit target'),`<p>${icon(c)} ${esc(c[1])}</p><form id="bForm"><label>${out?'Monthly limit (₫)':'Monthly target (₫)'}<input name="amount" type="number" min="1" max="1000000000000" step="1" inputmode="numeric" value="${c[3]??''}" required></label><button class="btn p">${out?'Save budget':'Save target'}</button></form>${c[3]==null?'':`<button type="button" class="btn budgetRemove" id="bRemove">${out?'Remove budget':'Remove target'}</button>`}`);
 const f=$('bForm');f.elements.amount.focus();f.onsubmit=e=>{e.preventDefault();const n=f.elements.amount.valueAsNumber;if(!Number.isSafeInteger(n)||n<1||n>1e12)return;dlg.close();change(()=>c[3]=n,`${c[1]} ${out?'budget':'target'} saved`,true)};
 if($('bRemove'))$('bRemove').onclick=()=>{dlg.close();change(()=>c[3]=null,`${c[1]} ${out?'budget':'target'} removed`,true)}}
/* ===== Settle up, share and VietQR ===== */
function personSheet(who){const g=people().find(x=>x.who===who);if(!g)return;const rows=[...g.inRows,...g.outRows];
 open((g.net<0?'Pay back ':'Settle up with ')+who,`<p>${g.net>0?esc(who)+' owes you':g.net<0?'You owe '+esc(who):'You are even with '+esc(who)} <strong>${fmt(Math.abs(g.net))}</strong></p>${g.inTotal&&g.outTotal?`<p class="mut">${fmt(g.inTotal)} owed to you minus ${fmt(g.outTotal)} you owe.</p>`:''}${rows.map(({t,left})=>`<div class="bud"><p>${esc(t.name)} · ${dateOf(t.date).toLocaleDateString(loc(),{month:'short',day:'numeric'})} · ${fmt(left)} ${theyOwe(t)?'owed to you':'you owe'}</p>${btn('Record repayment',`data-repay="${t.id}"`)}</div>`).join('')}<div class="extra">${btn('Share summary','id="shareSum"',true)}</div>`);
 $('shareSum').onclick=()=>shareSheet(g)}
function repaySheet(t){const left=leftOf(t),incoming=theyOwe(t);if(left<=0)return;open(incoming?'Record repayment':'Record payment',`<p>${esc(t.who)} · ${esc(t.name)} · ${fmt(left)} remaining</p><p class="mut">Records a repayment only. No money is sent. It changes the account balance, not income or spending.</p><form id="repay"><label>Account<select name="account">${options(s.accts.map(a=>[a[0],a[1]]),t.payer?'':t.account)}</select></label><label>Amount (₫)<input name="amount" type="number" min="1" max="${left}" step="1" value="${left}" required></label><button class="btn p">Record</button></form>`);
 $('repay').onsubmit=e=>{e.preventDefault();const f=e.target.elements,n=Number(f.amount.value);if(!Number.isInteger(n)||n<1||n>left)return;dlg.close();change(()=>{t.repayments.push({account:f.account.value,amount:incoming?n:-n,date:today()})},'Repayment recorded',true)}}
const tlv=(id,v)=>id+pad(v.length)+v;
function crc16(str){let c=0xFFFF;for(let i=0;i<str.length;i++){c^=str.charCodeAt(i)<<8;for(let j=0;j<8;j++)c=c&0x8000?((c<<1)^0x1021)&0xFFFF:(c<<1)&0xFFFF}return c.toString(16).toUpperCase().padStart(4,'0')}
function vietqr(bin,no,amount,note){const ma=tlv('00','A000000727')+tlv('01',tlv('00',bin)+tlv('01',no))+tlv('02','QRIBFTTA');let p=tlv('00','01')+tlv('01','12')+tlv('38',ma)+tlv('53','704')+tlv('54',String(amount))+tlv('58','VN');if(note)p+=tlv('62',tlv('08',note));p+='6304';return p+crc16(p)}
function shareSheet(g){const rows=[...g.inRows,...g.outRows],mon=monthName(month,{month:'long'}),line=({t,left})=>`• ${t.name} (${dateOf(t.date).toLocaleDateString('en-US',{month:'short',day:'numeric'})}) ${fmt(left)}${theyOwe(t)?'':' (I owe)'}`;
 const msg=g.net>=0?`Hi ${g.who}, here's our split summary:\n${rows.map(line).join('\n')}\n${g.inTotal&&g.outTotal?`Net after what I owe you: ${fmt(g.net)}`:`Total: ${fmt(g.net)}`}. Thank you!`:`Hi ${g.who}, here's what I owe you:\n${rows.map(line).join('\n')}\nTotal: ${fmt(-g.net)}. I'll send it soon.`;
 const qrAccts=s.accts.filter(a=>/^\d{6}$/.test(a[3])&&/^[0-9A-Za-z]{4,19}$/.test(a[4]));
 open('Share summary',`<label>Message<textarea id="sumText" rows="8" readonly>${esc(msg)}</textarea></label>${btn('Copy message','id="copySum"',true)}<p class="mut" id="copyNote" role="status"></p>${g.net>0?`<h3 class="extra">VietQR</h3>${qrAccts.length?`<label>Receive to<select id="qrAcct">${options(qrAccts.map(a=>[a[0],a[1]]),qrAccts[0][0])}</select></label><div class="qr" id="qrBox"></div><p class="mut">Scan it once with your own banking app to check the name and amount before you share it.</p>`:'<p class="mut">Add a bank code and account number in Settings › Accounts to show a VietQR code here.</p>'}`:''}`);
 $('copySum').onclick=()=>{const ta=$('sumText'),fail=()=>{ta.select();$('copyNote').textContent='Select the text above and copy it.'};if(navigator.clipboard?.writeText)navigator.clipboard.writeText(msg).then(()=>$('copyNote').textContent='Copied. Paste it in Zalo or Messenger.',fail);else fail()};
 if(g.net>0&&qrAccts.length){const draw=()=>{const a=acct($('qrAcct').value),payload=vietqr(a[3],a[4],g.net,'SPLIT PROMPT');let img='';try{img=A?A.qr(payload):''}catch{}$('qrBox').innerHTML=(img?`<img src="${img}" alt="VietQR code for ${esc(a[1])}, ${fmt(g.net)}">`:'<p class="mut">The QR image appears in the Android app.</p>')+`<span><b>${esc(a[1])}</b> · ${fmt(g.net)}</span>`};$('qrAcct').onchange=draw;draw()}}
function recapSheet(m){const l=monthTx(m),o=spent(l),i=earned(l),top=topCat(l),over=s.cats.filter(c=>c[2]==='out'&&c[3]!=null&&catTotal(l,c[0])>c[3]),ps=people();
 open(monthName(m,{month:'long',year:'numeric'})+' recap',l.length?`<div class="kv"><span>Spent</span><span>${fmt(o)}</span><span>Kept</span><span>${fmt(i-o)}</span><span>Top category</span><span>${top?icon(top[0])+' '+esc(top[0][1])+' · '+compact(top[1]):'None'}</span><span>Over budget</span><span>${over.length?over.map(c=>esc(c[1])).join(', '):'None'}</span><span>Owed to you</span><span>${fmt(ps.reduce((n,g)=>n+Math.max(0,g.net),0))}</span><span>You owe</span><span>${fmt(ps.reduce((n,g)=>n+Math.max(0,-g.net),0))}</span></div><p class="mut">Budgets start fresh each month with the same limits. Unsettled balances carry over.</p>`:'<p class="mut">No confirmed transactions in this month.</p>')}
/* ===== Insights ===== */
const dayOf=t=>Number(t.date.slice(8));
function renderInsights(){const m=month,l=monthTx(m),out=spent(l),inc=earned(l),cur=m===thisMonth(),el=cur?Number(today().slice(8)):dim(m),hide=P().hide;
 $('insPeriod').textContent=monthName(m);
 const hist=[];for(let k=1;k<=6;k++){const pm=addMonths(m,-k),pl=monthTx(pm);if(pl.length)hist.push(spent(pl,t=>dayOf(t)<=el))}
 const sameOut=spent(l,t=>dayOf(t)<=el);
 if(hide)$('insSummary').innerHTML='<p class="eyebrow">This month</p><p class="big num">••••</p><p>Amounts hidden.</p>';
 else if(hist.length){const avg=hist.reduce((a,b)=>a+b,0)/hist.length,d=avg-sameOut;$('insSummary').innerHTML=`<p class="eyebrow">${cur?'This month so far':'This month'}</p><p class="big num">${compact(Math.round(Math.abs(d)/1000)*1000)} ${d>=0?'under':'over'}</p><p>your ${hist.length}-month average by day ${el}${inc?`, and you kept <b>${Math.round(100*(inc-out)/inc)}%</b> of what came in`:''}.</p>`}
 else $('insSummary').innerHTML=`<p class="eyebrow">This month</p><p class="big num">${compact(inc-out)}</p><p>${l.length?'Net cash flow. Comparisons appear once you have a second month of data.':'No confirmed transactions yet.'}</p>`;
 const issues=Object.values(snap.diag||{}).filter(v=>String(v).startsWith('Received, format')).length,pend=pending().length;
 $('insNote').textContent=pend||issues?`Based on confirmed transactions${pend?` · ${pend} alert${pend>1?'s':''} still to review`:''}${issues?` · ${issues} bank alert format${issues>1?'s':''} not recognized`:''}`:'';
 $('insKpi').innerHTML=[['Spent',out,''],['Kept',inc-out,inc-out>=0?'pos':'neg'],['Per day',Math.round(out/el),'']].map(([k,v,c])=>`<div><p class="mut">${k}</p><b class="num ${c}">${amtTxt(v)}</b></div>`).join('');
 /* drivers */
 const prev=addMonths(m,-1),pl=monthTx(prev).filter(t=>dayOf(t)<=el),cl=l.filter(t=>dayOf(t)<=el);$('drvSub').textContent=`vs ${monthName(prev,{month:'short'})} 1–${el}`;
 if(!monthTx(prev).length)$('drivers').innerHTML='<p class="mut">Not enough history to compare yet.</p>';
 else{const rows=s.cats.filter(c=>c[2]==='out').map(c=>{const a=cl.filter(t=>t.amount<0&&t.cat===c[0]),b=pl.filter(t=>t.amount<0&&t.cat===c[0]),s1=a.reduce((n,t)=>n+own(t),0),s0=b.reduce((n,t)=>n+own(t),0);return {c,d:s1-s0,n1:a.length,n0:b.length,s1,s0}}).filter(x=>x.d).sort((a,b)=>Math.abs(b.d)-Math.abs(a.d)).slice(0,3);
  const tot=sameOut-spent(pl);
  $('drivers').innerHTML=hide?'<p class="mut">Amounts hidden.</p>':`<p class="insight"><b>${tot>=0?'Up':'Down'} ${compact(Math.abs(tot))}</b> in total spending.</p>`+rows.map(x=>{let why;if(!x.n0)why=`new this period · ${x.n1} purchase${x.n1>1?'s':''}`;else if(!x.n1)why='no purchases yet this period';else{const a0=x.s0/x.n0,a1=x.s1/x.n1,ce=(x.n1-x.n0)*a0,se=x.n1*(a1-a0);why=Math.abs(ce)>=Math.abs(se)?`${Math.abs(x.n1-x.n0)} ${x.n1>x.n0?'more':'fewer'} purchase${Math.abs(x.n1-x.n0)===1?'':'s'}`:`${a1>a0?'larger':'smaller'} purchases (avg ${compact(a1)} vs ${compact(a0)})`}
   return `<button type="button" class="row" data-drill="${x.c[0]}"><span class="ic" aria-hidden="true">${icon(x.c)}</span><div><p class="nm">${esc(x.c[1])} ${x.d>0?'up':'down'} ${compact(Math.abs(x.d))}</p><p class="sub">Mostly ${esc(why)}</p></div><span class="amt ${x.d>0?'neg':'pos'}">${x.d>0?'▲':'▼'}</span></button>`}).join('')}
 /* forecast */
 $('fcCard').hidden=!cur;if(cur){const rem=[];for(let d=el+1;d<=dim(m);d++)rem.push(new Date(m+'-'+pad(d)+'T12:00:00').getDay());const isWE=g=>g===0||g===5||g===6;
  const first=s.tx.reduce((a,t)=>t.date<a?t.date:a,today()),span=Math.min(60,Math.round((dateOf(today())-dateOf(first))/864e5));
  const rate=(f)=>{if(span<14){const v=spent(l,f)/el;return [v,v]}const from=ymd(new Date(Date.now()-span*864e5)),win=s.tx.filter(t=>personal(t)&&t.amount<0&&f(t)&&t.date>=from&&t.date<today());let we=0,wd=0,nwe=0,nwd=0;for(let i=1;i<=span;i++){const g=new Date(Date.now()-i*864e5).getDay();isWE(g)?nwe++:nwd++}for(const t of win){isWE(dateOf(t.date).getDay())?we+=own(t):wd+=own(t)}return [we/Math.max(1,nwe),wd/Math.max(1,nwd)]};
  const project=f=>{const [we,wd]=rate(f);return rem.reduce((n,g)=>n+(isWE(g)?we:wd),0)};
  const reserved=c=>Object.values(s.recurring).filter(r=>r.on&&!s.tx.some(t=>t.date.startsWith(m)&&merchantKey(t.amount,t.name)===r.key)).filter(r=>{const last=[...s.tx].reverse().find(t=>merchantKey(t.amount,t.name)===r.key);return last&&last.cat===c}).reduce((n,r)=>n+Math.round(Math.abs(r.amount)*r.pct/100),0);
  const totalP=out+project(t=>true);
  const items=s.cats.filter(c=>c[2]==='out'&&c[3]!=null).map(c=>{const n=catTotal(l,c[0]),p=n+project(t=>t.cat===c[0]),res=reserved(c[0]);return {c,n,p,res,safe:rem.length?Math.max(0,c[3]-n-res)/rem.length:0}}).sort((a,b)=>b.p/b.c[3]-a.p/a.c[3]);
  $('forecast').innerHTML=hide?'<p class="mut">Amounts hidden.</p>':`<p class="insight">At your usual pace you'll spend about <b>${compact(Math.round(totalP/1000)*1000)}</b> this month${span<14?' (based on this month only)':''}.</p>`+(items.length?items.slice(0,4).map(x=>`<div class="insight"><p>${icon(x.c)} <b>${esc(x.c[1])}</b>: about ${compact(Math.round(x.p/1000)*1000)} by month-end <span class="${x.p>x.c[3]?'neg':'mut'}">(limit ${compact(x.c[3])})</span></p><p class="mut">${rem.length?(x.n+x.res>=x.c[3]?'Already at the limit'+(x.res?' including '+compact(x.res)+' of expected recurring payments':''):`${fmt(Math.floor(x.safe))} a day keeps you on track${x.res?' · '+compact(x.res)+' reserved for recurring payments':''}`):'Last day of the month'}</p></div>`).join(''):'<p class="mut">Set monthly budgets to see a forecast for each category.</p>')}
 /* fairness */
 const from=addMonths(thisMonth(),-2);const who=[...new Set(s.tx.filter(t=>t.kind==='expense'&&t.who&&t.date.slice(0,7)>=from).map(t=>t.who))];const ps=people();
 $('fair').innerHTML=hide?'<p class="mut">Amounts hidden.</p>':who.map(w=>{const list=s.tx.filter(t=>t.kind==='expense'&&t.who===w&&t.date.slice(0,7)>=from),C=list.reduce((n,t)=>n+Math.abs(t.amount),0),M=list.reduce((n,t)=>n+own(t),0),U=list.filter(t=>!t.payer).reduce((n,t)=>n+Math.abs(t.amount),0),intended=Math.round(list.reduce((n,t)=>n+t.pct*Math.abs(t.amount),0)/C);
  const lags=list.filter(theyOwe).flatMap(t=>t.repayments.filter(p=>p.date).map(p=>(dateOf(p.date)-dateOf(t.date))/864e5)),lag=lags.length?Math.round(lags.reduce((a,b)=>a+b,0)/lags.length):null,g=ps.find(x=>x.who===w);
  return `<div class="insight"><p><b>${esc(w)}</b> · ${compact(C)} of shared spending across ${list.length} purchase${list.length>1?'s':''}</p><p class="mut">Your share was ${Math.round(100*M/C)}%${intended!==Math.round(100*M/C)?'':''} (splits average ${intended}%). You paid upfront for ${Math.round(100*U/C)}%.${lag!=null?` Money owed to you came back after ${lag} day${lag===1?'':'s'} on average.`:''}${g&&g.net?` Outstanding: ${g.net>0?esc(w)+' owes you '+compact(g.net):'you owe '+compact(-g.net)}.`:' All settled.'}</p></div>`}).join('')||'<p class="mut">No shared spending in the last 3 months.</p>';
 /* trend */
 const week=$('r8-pw').checked,[yy,mm]=m.split('-').map(Number),pts=Array.from({length:6},(_,i)=>week?ymd(new Date(yy,mm-1,el-7*(5-i))):addMonths(m,i-5));
 const vals=pts.map(d=>week?s.tx.reduce((n,t)=>n+(personal(t)&&t.amount<0&&t.date<=d&&(dateOf(d)-dateOf(t.date))/864e5<7?own(t):0),0):spent(monthTx(d)));
 const labels=pts.map(d=>week?dateOf(d).toLocaleDateString(loc(),{month:'short',day:'numeric'}):monthName(d,{month:'short'})),max=Math.max(1,...vals),x=i=>20+i*56,y=n=>110-76*n/max,avg=vals.reduce((a,b)=>a+b,0)/6;
 $('trend').innerHTML=hide?'<p class="mut">Amounts hidden.</p>':`<svg class="ch" viewBox="0 0 320 140" role="group" aria-label="Spending trend"><line class="g" x1="20" x2="300" y1="110" y2="110"/><line class="av" x1="20" x2="300" y1="${y(avg)}" y2="${y(avg)}"/><text x="300" y="${Math.max(10,y(avg)-6)}" text-anchor="end">avg ${compact(Math.round(avg))}</text><polyline class="ln" points="${vals.map((n,i)=>`${x(i)},${y(n)}`).join(' ')}"/>${vals.map((n,i)=>`<g role="button" tabindex="0" data-point="${i}" aria-label="${esc(labels[i])}: ${compact(n)}"><circle cx="${x(i)}" cy="${y(n)}" r="18" fill="transparent"/><circle class="${i===5?'lt':'dt'}" cx="${x(i)}" cy="${y(n)}" r="${i===5?5:3.5}"/></g><text x="${x(i)}" y="128" text-anchor="middle">${esc(labels[i])}</text>`).join('')}</svg><p class="readout" id="trendValue" aria-live="polite">Tap a point to see its value.</p>`;
 const svg=q('#trend svg');if(svg){const show=i=>{$('trendValue').textContent=labels[i]+': '+compact(vals[i]);qa('[data-point]',svg).forEach((g,j)=>g.lastElementChild.setAttribute('r',j===i?6:j===5?5:3.5))};svg.onclick=e=>{const b=svg.getBoundingClientRect();if(b.width)show(Math.max(0,Math.min(5,Math.round(((e.clientX-b.left)*320/b.width-20)/56))))};svg.onkeydown=e=>{const g=e.target.closest('[data-point]');if(g&&(e.key==='Enter'||e.key===' ')){e.preventDefault();show(Number(g.dataset.point))}}}
 /* mix */
 const dd=$('r8-ki').checked?'in':'out',total=dd==='in'?inc:out;
 $('mix').innerHTML=hide?'<p class="mut">Amounts hidden.</p>':(s.cats.filter(c=>c[2]===dd&&catTotal(l,c[0])).map(c=>{const n=catTotal(l,c[0]),dl=catTotal(cl,c[0])-catTotal(pl,c[0]);return `<button type="button" class="cat" data-drill="${c[0]}"><span class="ic" aria-hidden="true">${icon(c)}</span><div><div class="l"><span>${esc(c[1])}</span><span class="mut">${(100*n/total).toFixed(1)}%</span></div><div class="bar" aria-hidden="true"><i style="width:${100*n/total}%"></i></div></div><span class="amt num">${compact(n)}${monthTx(prev).length&&dl?`<span class="delta ${dd==='out'?(dl>0?'neg':'pos'):(dl>0?'pos':'neg')}">${dl>0?'▲':'▼'} ${compact(Math.abs(dl))}</span>`:''}</span></button>`}).join('')||'<p class="mut">No transactions.</p>')+(monthTx(prev).length&&dd==='out'&&l.length?`<p class="mut extra">▲▼ compare ${monthName(m,{month:'short'})} 1–${el} with ${monthName(prev,{month:'short'})} 1–${el}.</p>`:'');
 /* small leaks */
 const since=ymd(new Date(Date.now()-30*864e5)),by=new Map();for(const t of s.tx){if(t.kind!=='expense'||t.date<since)continue;const k=merchantKey(t.amount,t.name);if(!by.has(k))by.set(k,[]);by.get(k).push(t)}
 const leaks=[...by.values()].filter(v=>v.length>=6).map(v=>{const sum=v.reduce((n,t)=>n+own(t),0);return {name:v[0].name,n:v.length,avg:sum/v.length,year:sum*365/30}}).filter(x=>x.avg<100000).sort((a,b)=>b.year-a.year).slice(0,3);
 $('leaks').innerHTML=hide?'<p class="mut">Amounts hidden.</p>':leaks.map(x=>`<div class="insight"><p><b>${esc(x.name)}</b>: ${x.n} times, about ${compact(Math.round(x.avg/1000)*1000)} each</p><p class="mut">At this rate that's about ${compact(Math.round(x.year/10000)*10000)} a year.</p></div>`).join('')||'<p class="mut">No frequent small purchases in the last 30 days.</p>'}
/* ===== Settings ===== */
function showPage(id){page=id;$('setMenu').hidden=!!id;$('setBack').hidden=!id;qa('.s4 .sp').forEach(c=>c.hidden=c.id!==id);$('setTitle').textContent=id?q('#'+id+' h3').textContent:'Settings';$('editStatus').textContent='';if(id==='pNotice'){try{apps=A?JSON.parse(A.apps()):[]}catch{apps=[]}renderSettings()}}
function goSettings(id,field){$('r8-set').checked=true;showPage(id);if(field)requestAnimationFrame(()=>{const el=document.getElementsByName(field)[0];el?.scrollIntoView({block:'center'});el?.focus()})}
function health(){const box=$('health');box.innerHTML=`<p>Notification access: <b>${snap.allowed?(snap.connected?'Connected':'Granted, not connected'):'Not granted'}</b></p><p>Review prompts: <b>${snap.prompts?'On':'Off'}</b></p>`+Object.entries(s.sources).map(([pkg,id])=>`<p class="mut">${esc(apps.find(a=>a.pkg===pkg)?.name||pkg)} → ${esc(aname(id))}: ${esc(snap.diag?.[pkg]||'No alert received yet')}</p>`).join('')+(A?'':'<p class="mut">Open this in the Android app to connect bank alerts.</p>')}
function ruleFields(){const R=$('addRule').elements;$('ruleCatL').hidden=R.type.value!=='cat';$('ruleMerL').hidden=R.type.value!=='merchant';$('rulePctL').hidden=R.mode.value==='mine';rulePreview()}
function rulePreview(){const R=$('addRule').elements,type=R.type.value,match=type==='cat'?R.cat.value:R.merchant.value.trim();if(!match){$('rulePreview').textContent='Type a merchant name to see which transactions would match.';return}
 const since=ymd(new Date(Date.now()-30*864e5)),hits=s.tx.filter(t=>personal(t)&&t.date>=since&&ruleHit({type,match},t));$('rulePreview').innerHTML=hits.length?`Would have matched <b>${hits.length}</b> transaction${hits.length>1?'s':''} in the last 30 days: ${hits.slice(0,4).map(t=>esc(t.name)+' '+compact(t.amount)).join(', ')}${hits.length>4?'…':''}. Existing transactions are not changed.`:'No transactions in the last 30 days would have matched. Existing transactions are not changed.'}
function renderSettings(){const p=P(),f=$('splitForm').elements,pp=p.people.map(x=>[x,x]);f.out.value=p.out;f.in.value=p.in;f.outPerson.innerHTML=options(pp,p.outPerson);f.inPerson.innerHTML=options(pp,p.inPerson);$('pAsk').checked=p.ask;
 $('peopleList').innerHTML=p.people.map(x=>`<div class="set"><span>${esc(x)}${x===p.outPerson||x===p.inPerson?' <small class="mut">· default</small>':''}</span>${btn('Remove',`data-person="${esc(x)}"`)}</div>`).join('');
 $('ruleList').innerHTML=s.autoRules.map((r,i)=>`<div class="set"><span>${esc(ruleDesc(r))}</span>${btn('Delete',`data-rule-del="${i}"`)}</div>`).join('')||'<p class="mut">No rules yet.</p>';
 const R=$('addRule').elements,cv=R.cat.value,mv=R.mode.value;R.cat.innerHTML=options(s.cats.map(c=>[c[0],c[1]+(c[0]==='uo'?' (out)':c[0]==='ui'?' (in)':'')]),cv||'g');R.mode.innerHTML=options([['mine','Just me'],...p.people.map(x=>['p:'+x,'Split with '+x])],mv||'mine');ruleFields();
 $('recurList').innerHTML=Object.entries(s.recurring).map(([k,r])=>`<div class="set"><span>🔁 ${esc(r.name)}<br><span class="mut">${fmt(r.amount)} · monthly · ${esc(aname(r.acct))} · ${esc(recurDesc(r))}</span></span>${btn('Edit',`data-recur="${esc(k)}"`)}</div>`).join('')||'<p class="mut">None detected yet. A payment needs to repeat in two different months.</p>';
 $('catList').innerHTML=s.cats.filter(c=>!['uo','ui'].includes(c[0])).map(c=>`<div class="set"><span>${icon(c)} ${esc(c[1])} <small class="mut">· ${c[2]==='out'?'Spending':'Income'}</small></span>${btn('Delete',`data-remove="${c[0]}"`)}</div>`).join('');
 renderBudgetFields();$('pBudAl').checked=p.budgetAlerts;$('pRecap').checked=p.monthlyRecap;
 $('accountFields').innerHTML=s.accts.map(a=>`<div class="fields"><label>Account name<input name="a-${a[0]}" maxlength="35" required value="${esc(a[1])}"></label><label>Opening balance (₫)<input name="n-${a[0]}" type="number" min="-1000000000000" max="1000000000000" step="1" required value="${a[2]}"></label><label>Bank code (BIN)<input name="b-${a[0]}" list="bins" inputmode="numeric" maxlength="6" pattern="\\d{6}" value="${esc(a[3])}" placeholder="Optional"></label><label>Account number<input name="c-${a[0]}" maxlength="19" pattern="[0-9A-Za-z]{4,19}" value="${esc(a[4])}" placeholder="Optional"></label></div>`).join('');
 $('bankList').innerHTML=[...apps].sort((a,b)=>a.name.localeCompare(b.name)).map(a=>`<label class="bind"><span>${esc(a.name)}</span><select data-source="${esc(a.pkg)}" aria-label="${esc(a.name)} account">${options([['','Off'],...s.accts.map(x=>[x[0],x[1]])],s.sources[a.pkg]||'')}</select></label>`).join('')||'<p class="mut">Installed apps appear here in the Android app.</p>';
 health();$('pLang').value=p.lang;$('pLock').checked=p.lock;$('pAutoBk').checked=p.autoBackup;$('bkFolder').textContent=snap.folder||p.folder||'Not chosen';
 $('bkStatus').textContent=(p.lastBackup?'Last backup '+new Date(p.lastBackup).toLocaleString(loc(),{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'No backup yet')+(p.autoBackup?' · weekly':' · off');
 const {count}={count:pending().length},l=monthTx(thisMonth()),cap=s.cats.filter(c=>c[2]==='out'&&c[3]!=null).reduce((n,c)=>n+c[3],0),o=spent(l);
 $('widgetPrev').innerHTML=`<span class="wt">◉ Split Prompt · ${esc(monthName(thisMonth(),{month:'short'}))}</span><span class="wn">${count} to review</span><span>${p.hide?'Amounts hidden':compact(o)+' spent'+(cap?' of '+compact(cap)+' budgeted':'')}</span>${cap&&!p.hide?`<div class="bar" aria-hidden="true"><i class="${o>cap?'o':''}" style="width:${Math.min(100,100*o/cap)}%"></i></div>`:''}`}
function recurSheet(k){const r=s.recurring[k];if(!r)return;open(r.name+' · recurring',`<p>${fmt(r.amount)} each month from ${esc(aname(r.acct))}.</p><label>Each month<select id="recMode">${options([['mine','Just me'],...P().people.map(x=>['p:'+x,'Split with '+x])],r.mode==='split'?'p:'+r.person:'mine')}</select></label><label>My share (%)<input id="recPct" type="number" min="1" max="99" step="1" value="${r.mode==='split'?r.pct:P().out}"></label><label class="chk"><input type="checkbox" id="recOn" ${r.on?'checked':''}>Save automatically each month</label>${btn('Save','id="recSave"',true)} ${btn('Not recurring','id="recDel"')}`);
 $('recSave').onclick=()=>{const m=$('recMode').value,p=Number($('recPct').value);if(m!=='mine'&&(!Number.isInteger(p)||p<1||p>99))return toast('Enter a whole share from 1 to 99.');dlg.close();change(()=>Object.assign(r,m==='mine'?{mode:'mine',pct:100,person:''}:{mode:'split',pct:p,person:m.slice(2)},{on:$('recOn').checked}),r.name+' updated')};
 $('recDel').onclick=()=>{dlg.close();change(()=>{r.on=false;r.mode='mine';r.ignored=true},r.name+' will ask each time')}}
const form=(id,fn)=>$(id).addEventListener('submit',e=>{e.preventDefault();fn(new FormData(e.target),e.target)});
form('splitForm',f=>{const o=Number(f.get('out')),i=Number(f.get('in'));if(![o,i].every(v=>Number.isInteger(v)&&v>=1&&v<=99))return toast('Enter whole shares from 1 to 99.');change(()=>Object.assign(P(),{out:o,in:i,outPerson:f.get('outPerson'),inPerson:f.get('inPerson')}),'Split defaults saved')});
form('addPerson',(f,el)=>{const n=String(f.get('name')).trim();if(!n||P().people.length>=20||P().people.some(x=>x.toLowerCase()===n.toLowerCase()))return toast('Enter a unique name (up to 20 people).');el.reset();change(()=>P().people.push(n),'Person added')});
form('addCat',(f,el)=>{const n=String(f.get('label')).trim(),d=f.get('type');if(!n||s.cats.some(c=>c[2]===d&&c[1].toLowerCase()===n.toLowerCase()))return toast('Enter a unique category name.');el.reset();change(()=>s.cats.push(['c'+Date.now().toString(36),n,d,null]),'Category added')});
form('saveAccounts',f=>{const names=s.accts.map(a=>String(f.get('a-'+a[0])).trim());if(names.some(x=>!x)||new Set(names.map(x=>x.toLowerCase())).size!==names.length)return toast('Use unique account names.');
 for(const a of s.accts){const b=String(f.get('b-'+a[0])).trim(),c=String(f.get('c-'+a[0])).trim();if(b&&!/^\d{6}$/.test(b))return toast('Bank code must be 6 digits.');if(c&&!/^[0-9A-Za-z]{4,19}$/.test(c))return toast('Check the account number.')}
 change(()=>s.accts.forEach((a,i)=>{a[1]=names[i];a[2]=Number(f.get('n-'+a[0]))||0;a[3]=String(f.get('b-'+a[0])).trim();a[4]=String(f.get('c-'+a[0])).trim()}),'Accounts saved')});
form('addAccount',(f,el)=>{const n=String(f.get('label')).trim();if(!n||s.accts.some(a=>a[1].toLowerCase()===n.toLowerCase()))return toast('Enter a unique account name.');el.reset();change(()=>s.accts.push(['a'+Date.now().toString(36),n,Number(f.get('opening'))||0,'','']),'Account added')});
form('addRule',(f,el)=>{const type=f.get('type'),mode=f.get('mode'),pct=Number(f.get('pct')),match=type==='cat'?f.get('cat'):String(f.get('merchant')).trim();
 if(!match)return toast('Enter a merchant name.');if(mode!=='mine'&&(!Number.isInteger(pct)||pct<1||pct>99))return toast('Enter a whole share from 1 to 99.');if(s.autoRules.length>=30)return toast('You can save up to 30 rules.');if(s.autoRules.some(r=>r.type===type&&r.match.toLowerCase()===String(match).toLowerCase()))return toast('A rule for this already exists.');
 el.elements.merchant.value='';change(()=>s.autoRules.push(mode==='mine'?{type,match,mode:'mine',pct:100,person:''}:{type,match,mode:'split',pct,person:mode.slice(2)}),'Rule added · applies to new alerts')});
for(const n of ['type','cat','mode'])$('addRule').elements[n].addEventListener('change',ruleFields);$('addRule').elements.merchant.addEventListener('input',rulePreview);
$('pAsk').onchange=e=>change(()=>P().ask=e.target.checked,e.target.checked?'Bank alerts will offer a split':'Bank alerts will no longer offer a split');
$('pBudAl').onchange=e=>change(()=>P().budgetAlerts=e.target.checked,'Budget alerts '+(e.target.checked?'on':'off'));
$('pRecap').onchange=e=>change(()=>P().monthlyRecap=e.target.checked,'Monthly recap '+(e.target.checked?'on':'off'));
$('bankList').addEventListener('change',e=>{const pkg=e.target.dataset.source;if(!pkg)return;const v=e.target.value;change(()=>{if(v)s.sources[pkg]=v;else delete s.sources[pkg]},'Alert source updated')});
$('access').onclick=()=>A?.access();$('prompts').onclick=()=>A?.prompts();$('test').onclick=()=>{nativeSync();if(!snap.prompts)return toast('Turn on review prompts first.');A?.test()};
$('setBack').onclick=()=>showPage('');$('hideBal').onclick=()=>change(()=>P().hide=!P().hide);
$('autoClear').onclick=()=>change(()=>s.autoLog=[]);
for(const id of ['homeMonth','actMonth'])$(id).addEventListener('change',e=>{if(/^\d{4}-\d{2}$/.test(e.target.value)){month=e.target.value;render()}});
$('actSearch').addEventListener('input',renderLedger);$('fSrc').addEventListener('change',renderLedger);$('fCat').addEventListener('change',renderLedger);
for(const id of ['r8-ko','r8-ki','r8-pm','r8-pw'])$(id).addEventListener('change',renderInsights);
/* ===== Global clicks ===== */
document.addEventListener('click',e=>{const b=e.target.closest('button');
 if(!b){const row=e.target.closest('[data-alert-row]');if(row&&!e.target.closest('.acts')){const r=pending().find(x=>x.id===row.dataset.alertRow);if(r)sheet(null,r)}return}
 const d=b.dataset;
 if('add' in d)sheet();if(d.page)showPage(d.page);if(d.acct)goSettings('manageAccounts','a-'+d.acct);if(d.bud){budgetSheet(cat(d.bud))}
 if(d.edit){const t=s.tx.find(x=>x.id===d.edit);if(t)sheet(t)}
 if(d.review){const r=pending().find(x=>x.id===d.review);if(r)sheet(null,r)}
 if(d.quick){const r=pending().find(x=>x.id===d.quick);if(r&&!r.reviewOnly){let t;if(change(()=>{t=record({...r,decision:d.mode==='split'?'split':'mine',pct:d.mode==='split'?r.pct:100,person:d.mode==='split'?r.person:''});try{A?.cancel(r.id)}catch{}/* Retained for Undo; nativeSync cleans up. */;detectRecurring()},null,true)){checkBudget(t);persist();toast(`Saved ${t.name} · ${t.who?`Split ${t.pct}/${100-t.pct} with ${t.who}`:'Just me'}`,true)}}}
 if(d.personSettle)personSheet(d.personSettle);
 if(d.repay){const t=s.tx.find(x=>x.id===d.repay);if(t)repaySheet(t)}
 if(d.f){filter=d.f;qa('#actFilters [data-f]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderLedger()}
 if(d.drill){$('actSearch').value='';$('fSrc').value='';$('fCat').value=d.drill;filter='all';qa('#actFilters [data-f]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.f==='all')));$('r8-act').checked=true;renderLedger();window.scrollTo({top:0})}
 if(d.editBudget)budgetSheet(cat(d.editBudget));
 if(d.removeBudget){const c=cat(d.removeBudget);if(c)change(()=>c[3]=null,`${c[1]} ${c[2]==='out'?'budget':'target'} removed`,true)}
 if(d.person){if([P().outPerson,P().inPerson].includes(d.person))return toast('Choose a different default split person first.');change(()=>P().people=P().people.filter(x=>x!==d.person),'Person removed. Past splits are kept.')}
 if(d.ruleDel!==undefined)change(()=>s.autoRules.splice(Number(d.ruleDel),1),'Rule deleted',true);
 if(d.recur)recurSheet(d.recur);
 if(d.remove){const c=cat(d.remove);if(c&&confirm(`Delete ${c[1]}? Its transactions move to Uncategorized.`))change(()=>{s.tx.forEach(t=>{if(t.cat===c[0])t.cat=c[2]==='in'?'ui':'uo'});s.autoRules=s.autoRules.filter(r=>!(r.type==='cat'&&r.match===c[0]));for(const k of Object.keys(s.rules))if(s.rules[k]===c[0])delete s.rules[k];s.cats=s.cats.filter(z=>z!==c)},'Category deleted. Transactions kept.',true)}});
/* ===== Setup wizard ===== */
let draft=null;
function setup(step=0){if(step===0||!draft)draft={sources:{...s.sources},people:P().people.join(', '),out:P().out,in:P().in,outPerson:P().outPerson,inPerson:P().inPerson};
 const titles=['Welcome to Split Prompt','Allow notification access','Choose your banks','Default split'];let body='';
 if(step===0)body=`<p class="extra">Split Prompt reads your bank and wallet alerts, asks what each transaction was for, and keeps track of what you share with others. Everything stays on this phone.</p><div class="extra">${btn('Get started','id="stNext"',true)}${btn('Skip setup','id="stSkip"')}</div>`;
 if(step===1)body=`<p class="extra">Allow Split Prompt to read bank alerts and send review prompts. Android opens its settings page; come back here afterwards.</p><p class="mut extra" id="stHealth">${snap.connected?'Listener connected':'Listener not connected yet'} · Review prompts ${snap.prompts?'on':'off'}</p><div class="extra">${btn('Notification access','id="stAccess"',true)}${btn('Review prompts','id="stPrompts"')}${btn('Next','id="stNext"')}${btn('Back','id="stBack"')}</div>`;
 if(step===2){try{apps=A?JSON.parse(A.apps()):[]}catch{apps=[]}body=`<p class="extra">Link each bank or wallet app to its account. Leave unrelated apps off.</p>${[...apps].sort((a,b)=>a.name.localeCompare(b.name)).map(a=>`<label class="bind"><span>${esc(a.name)}</span><select data-setup-source="${esc(a.pkg)}">${options([['','Off'],...s.accts.map(x=>[x[0],x[1]])],draft.sources[a.pkg]||'')}</select></label>`).join('')||'<p class="mut">Installed apps appear here in the Android app.</p>'}<div class="extra">${btn('Next','id="stNext"',true)}${btn('Back','id="stBack"')}</div>`}
 if(step===3)body=`<form id="stForm"><label>People you split with (comma-separated)<input name="people" maxlength="300" value="${esc(draft.people)}"></label><label>Money out · my share (%)<input name="out" type="number" min="1" max="99" value="${draft.out}" required></label><label>Money out · usually split with<input name="outPerson" maxlength="35" value="${esc(draft.outPerson)}" required></label><label>Money in · my share (%)<input name="in" type="number" min="1" max="99" value="${draft.in}" required></label><label>Money in · usually split with<input name="inPerson" maxlength="35" value="${esc(draft.inPerson)}" required></label><button class="btn p">Finish</button> ${btn('Back','id="stBack"')}</form>`;
 dlg.innerHTML=`<p class="mut">Step ${step+1} of 4</p><h3 id="actionTitle">${titles[step]}</h3>${body}`;if(!dlg.open)dlg.showModal();
 const finish=()=>{dlg.close();draft=null;change(()=>P().setup=true,'Setup saved')};
 $('stSkip')&&($('stSkip').onclick=finish);$('stNext')&&($('stNext').onclick=()=>setup(step+1));$('stBack')&&($('stBack').onclick=()=>setup(step-1));
 if(step===1){$('stAccess').onclick=()=>A?.access();$('stPrompts').onclick=()=>A?.prompts()}
 if(step===2)qa('[data-setup-source]',dlg).forEach(el=>el.onchange=()=>{if(el.value)draft.sources[el.dataset.setupSource]=el.value;else delete draft.sources[el.dataset.setupSource]});
 if(step===3)$('stForm').onsubmit=e=>{e.preventDefault();const f=e.target.elements,op=f.outPerson.value.trim(),ip=f.inPerson.value.trim(),o=Number(f.out.value),i=Number(f.in.value),ppl=[];for(const p of [...f.people.value.split(','),op,ip].map(x=>x.trim()))if(p&&!ppl.some(x=>x.toLowerCase()===p.toLowerCase()))ppl.push(p);
  if(!op||!ip||![o,i].every(v=>Number.isInteger(v)&&v>=1&&v<=99))return toast('Enter both people and whole shares from 1 to 99.');if(ppl.length>20||ppl.some(p=>p.length>35))return toast('Use up to 20 names of 35 characters or fewer.');
  const canon=p=>ppl.find(x=>x.toLowerCase()===p.toLowerCase());s.sources=draft.sources;Object.assign(P(),{people:ppl,out:o,in:i,outPerson:canon(op),inPerson:canon(ip)});finish()}}
$('rerunSetup').onclick=()=>setup(0);
dlg.addEventListener('cancel',()=>{if(draft){draft=null;P().setup=true;persist()}});
/* ===== Lock and backup ===== */
const lockScr=$('lockScr');
window.onUnlocked=()=>{lockScr.hidden=true;nativeSync();if(!P().setup&&!dlg.open)setup(0)};window.onAppHidden=()=>{if(P().lock){lockScr.hidden=false;$('toast').hidden=true;if(dlg.open)dlg.close()}};
$('unlockBtn').onclick=()=>{if(A)A.unlock();else lockScr.hidden=true};
$('pLock').onchange=e=>{if(e.target.checked&&A&&!A.canLock()){e.target.checked=false;return toast('Set a screen lock in Android settings first.')}change(()=>P().lock=e.target.checked,e.target.checked?'App lock on':'App lock off')};
$('lockNow').onclick=()=>{if(!P().lock)return toast('Turn on the lock first.');window.onAppHidden()};
window.onFolder=name=>{change(()=>P().folder=name,'Backup folder saved')};
$('bkPick').onclick=()=>{if(A)A.pickFolder();else toast('Choosing a folder works in the Android app.')};
$('pAutoBk').onchange=e=>{if(e.target.checked&&!(snap.folder||P().folder)){e.target.checked=false;return toast('Choose a backup folder first.')}change(()=>P().autoBackup=e.target.checked,'Weekly backup '+(e.target.checked?'on':'off'))};
const backupJson=()=>JSON.stringify({format:'split-prompt',version:5,data:s});
function backupNow(quiet){if(!A){if(!quiet)toast('Automatic backup works in the Android app.');return}const r=A.backupTo(backupJson());if(r==='ok'){P().lastBackup=new Date().toISOString();persist();renderSettings();if(!quiet)toast('Backed up to '+(snap.folder||P().folder))}else if(!quiet)toast(r)}
$('bkNow').onclick=()=>backupNow(false);
$('backup').onclick=()=>{if(A){$('backupStatus').textContent='';A.exportData(backupJson());return}else{const u=URL.createObjectURL(new Blob([backupJson()],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='SplitPrompt_Backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)}$('backupStatus').textContent='Backup created.'};
window.onBackupExport=msg=>{$('backupStatus').textContent=msg};
$('restore').onclick=()=>$('backupFile').click();
function valid(v){const obj=x=>x&&typeof x==='object'&&!Array.isArray(x),str=(x,n)=>typeof x==='string'&&x.length<=n,num=x=>Number.isSafeInteger(x)&&Math.abs(x)<=1e12;
 if(!obj(v)||!Array.isArray(v.cats)||!Array.isArray(v.accts)||!Array.isArray(v.tx)||v.tx.length>50000||!obj(v.prefs))return false;
 if(!v.cats.every(c=>Array.isArray(c)&&/^[a-z0-9-]{1,40}$/.test(c[0])&&str(c[1],35)&&['in','out'].includes(c[2])&&(c[3]===null||num(c[3])&&c[3]>0)))return false;
 if(!v.accts.every(a=>Array.isArray(a)&&/^[a-z0-9-]{1,40}$/.test(a[0])&&str(a[1],35)&&num(Number(a[2]))))return false;
 const ac=x=>v.accts.some(a=>a[0]===x), unique=xs=>new Set(xs).size===xs.length;
 const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(dateOf(x).getTime())&&ymd(dateOf(x))===x;
 if(!unique(v.cats.map(c=>c[0]))||!unique(v.accts.map(a=>a[0]))||!ac('cash')||!v.cats.some(c=>c[0]==='uo'&&c[2]==='out')||!v.cats.some(c=>c[0]==='ui'&&c[2]==='in'))return false;
 for(const k of ['done','rules','picks','recurring','sources'])if(v[k]!==undefined&&!obj(v[k]))return false;
 if(v.autoLog!==undefined&&(!Array.isArray(v.autoLog)||!v.autoLog.every(validId)))return false;
 if(v.autoRules!==undefined&&(!Array.isArray(v.autoRules)||!v.autoRules.every(r=>obj(r)&&['cat','merchant'].includes(r.type)&&str(r.match,40)&&r.match.trim()&&['mine','split'].includes(r.mode)&&Number.isInteger(r.pct)&&r.pct>=1&&r.pct<=100&&str(r.person,35))))return false;
 if(v.prefs.people!==undefined&&(!Array.isArray(v.prefs.people)||!v.prefs.people.every(x=>str(x,35)&&x.trim())))return false;
 if(v.prefs.alerted!==undefined&&!obj(v.prefs.alerted))return false;
 if(v.recurring&&!Object.values(v.recurring).every(r=>obj(r)&&str(r.key,120)&&str(r.name,60)&&num(r.amount)&&r.amount<0&&ac(r.acct)&&['mine','split'].includes(r.mode)&&Number.isInteger(r.pct)&&r.pct>=1&&r.pct<=100&&str(r.person,35)))return false;
 const repaymentsOK=t=>{
  if(t.repayments===undefined)return true;
  if(!Array.isArray(t.repayments))return false;
  if(!t.repayments.length)return true;
  if(!personal(t)||!t.who)return false;
  const expected=theyOwe(t)?1:-1, max=t.payer?own(t):Math.abs(t.amount)-own(t);
  return t.repayments.every(p=>obj(p)&&ac(p.account)&&num(p.amount)&&Math.sign(p.amount)===expected&&(p.date==null||date(p.date)))&&t.repayments.reduce((n,p)=>n+Math.abs(p.amount),0)<=max;
 };
 return v.tx.every(t=>obj(t)&&validId(t.id)&&str(t.name,60)&&num(t.amount)&&t.amount!==0&&Number.isInteger(t.pct)&&t.pct>=1&&t.pct<=100&&ac(t.account)&&date(t.date)&&['expense','income','transfer','adjustment'].includes(t.kind)&&['who','payer','note','time','why'].every(k=>t[k]==null||typeof t[k]==='string')&&(!personal(t)||(t.kind==='expense')===(t.amount<0)&&v.cats.some(c=>c[0]===t.cat&&c[2]===dir(t.amount)))&&(t.kind!=='transfer'||t.amount<0&&ac(t.to)&&t.to!==t.account)&&repaymentsOK(t))&&unique(v.tx.map(t=>t.id))}
$('backupFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{if(f.size>8e6)throw 0;const v=JSON.parse(await f.text()),data=v.format==='split-prompt'?v.data:v.version===4?migrate(v.data):null;if(!data||!valid(data))throw 0;if(!confirm('Replace your current ledger and settings with this backup?'))return;if(!change(()=>{s=hydrate(data)},'Backup restored'))return;appearance();$('backupStatus').textContent='Backup restored.'}catch{$('backupStatus').textContent='This file is not a valid Split Prompt backup. Nothing changed.'}};
/* ===== Appearance and language ===== */
function appearance(){for(const k of ['theme','accent','hero']){const el=$('r8-'+P()[k]);if(el)el.checked=true}const r=$('r8');if(P().custom)r.style.setProperty('--acc',P().custom);else r.style.removeProperty('--acc');q('[data-h]').textContent=P().custom?'Custom '+P().custom.toUpperCase():({c1:'Blue',c2:'Teal',c3:'Violet',c4:'Coral',c5:'Amber',c6:'Rose'}[P().accent]);if(P().custom)q('[data-k]').value=P().custom}
for(const [k,n] of [['theme','r8t'],['accent','r8c'],['hero','r8h']])qa(`input[name=${n}]`).forEach(el=>el.addEventListener('change',()=>{P()[k]=el.id.slice(3);if(k==='accent')P().custom='';appearance();persist()}));
q('[data-k]').addEventListener('input',e=>{if(/^#[0-9a-f]{6}$/i.test(e.target.value)){P().custom=e.target.value;appearance();persist()}});
$('pLang').onchange=e=>change(()=>P().lang=e.target.value);
const VI={'Home':'Trang chủ','Activity':'Hoạt động','Insights':'Phân tích','Settings':'Cài đặt','Overview':'Tổng quan','Good morning':'Chào buổi sáng','Good afternoon':'Chào buổi chiều','Good evening':'Chào buổi tối','To review':'Cần xem lại','✓ All caught up':'✓ Đã xem hết','Total assets':'Tổng tài sản','Money in · my share':'Tiền vào · phần của tôi','Money out · my share':'Tiền ra · phần của tôi','Budget status':'Tình trạng ngân sách','Shared balances':'Số dư chia sẻ','Unsettled':'Chưa thanh toán','View shared transactions':'Xem giao dịch chia sẻ','Saved automatically':'Đã lưu tự động','Clear':'Xoá','Change':'Đổi','Just me':'Chỉ mình tôi','Settle up':'Thanh toán','Pay back':'Trả lại','+ Add':'+ Thêm','All':'Tất cả','Money in':'Tiền vào','Money out':'Tiền ra','Split':'Chia','Spending trend':'Xu hướng chi tiêu','Month':'Tháng','Week':'Tuần','Category contribution':'Cơ cấu theo danh mục','Spending':'Chi tiêu','Income':'Thu nhập','Spent':'Đã chi','Kept':'Giữ lại','Per day':'Mỗi ngày','This month':'Tháng này','This month so far':'Tháng này đến nay','What changed':'Điều gì thay đổi','Month-end forecast':'Dự báo cuối tháng','Shared fairness':'Mức công bằng khi chia','Last 3 months':'3 tháng gần nhất','Frequent small purchases':'Khoản chi nhỏ thường xuyên','Last 30 days':'30 ngày qua','Appearance':'Giao diện','Splitting':'Chia tiền','Categories':'Danh mục','Monthly budgets':'Ngân sách hằng tháng','Accounts':'Tài khoản','Notifications':'Thông báo','Backup and restore':'Sao lưu và khôi phục','Privacy and security':'Quyền riêng tư và bảo mật','Home-screen widget':'Tiện ích màn hình chính','Theme':'Chủ đề','Accent':'Màu nhấn','Balance card':'Thẻ số dư','Language':'Ngôn ngữ','Auto':'Tự động','Light':'Sáng','Dark':'Tối','Gradient':'Chuyển màu','Solid':'Đơn sắc','Groceries':'Thực phẩm','Dining':'Ăn uống','Transport':'Di chuyển','Shopping':'Mua sắm','Salary':'Lương','Side income':'Thu nhập phụ','Uncategorized':'Chưa phân loại','‹ Settings':'‹ Cài đặt','Close':'Đóng','Review':'Xem lại','Review transaction':'Xem lại giao dịch','Edit transaction':'Sửa giao dịch','Add transaction':'Thêm giao dịch','Category':'Danh mục','No budget':'Chưa đặt ngân sách','No target':'Chưa đặt mục tiêu','Automatic rules':'Quy tắc tự động','Recurring payments':'Thanh toán định kỳ','Add rule':'Thêm quy tắc','Delete':'Xoá','Edit':'Sửa','Share summary':'Chia sẻ tóm tắt','Copy message':'Sao chép tin nhắn','Record repayment':'Ghi nhận hoàn tiền','Record':'Ghi nhận','Run setup again':'Chạy lại thiết lập','Download backup':'Tải bản sao lưu','Restore backup':'Khôi phục bản sao lưu','Back up now':'Sao lưu ngay','Automatic backup':'Sao lưu tự động','Choose folder':'Chọn thư mục','Lock now':'Khoá ngay','People':'Mọi người','Add person':'Thêm người','Remove':'Gỡ','Add category':'Thêm danh mục','Add account':'Thêm tài khoản','Save split defaults':'Lưu mặc định chia','Save account changes':'Lưu thay đổi tài khoản','Undo':'Hoàn tác','Unlock':'Mở khoá','Split Prompt is locked':'Split Prompt đang khoá','Lock with fingerprint or face':'Khoá bằng vân tay hoặc khuôn mặt','Back up weekly':'Sao lưu hằng tuần','Backup folder':'Thư mục sao lưu','Monthly recap':'Tóm tắt hằng tháng','Alert me at 80% and 100%':'Báo khi đạt 80% và 100%','Ask to split new transactions':'Hỏi chia giao dịch mới','Bank and wallet apps':'Ứng dụng ngân hàng và ví','Notification access':'Quyền đọc thông báo','Review prompts':'Lời nhắc xem lại','Send test prompt':'Gửi thông báo thử','All sources':'Tất cả nguồn','All categories':'Tất cả danh mục','No matching transactions.':'Không có giao dịch phù hợp.','Tap a point to see its value.':'Chạm vào một điểm để xem giá trị.','Rule-based insights from your log · not AI':'Phân tích theo quy tắc từ dữ liệu của bạn · không dùng AI','Save':'Lưu','Add budget':'Thêm ngân sách','Edit budget':'Sửa ngân sách','Remove budget':'Xoá ngân sách','Save budget':'Lưu ngân sách','Add target':'Thêm mục tiêu','Edit target':'Sửa mục tiêu','Remove target':'Xoá mục tiêu','Save target':'Lưu mục tiêu','When':'Khi','Then':'Thì','My share (%)':'Phần của tôi (%)','Category is':'Danh mục là','Merchant contains':'Tên cửa hàng chứa','Merchant':'Cửa hàng','Ignore alert':'Bỏ qua thông báo','Delete transaction':'Xoá giao dịch','Type':'Loại','Date':'Ngày','Account':'Tài khoản','Note':'Ghi chú','Split with':'Chia với','Paid by':'Người trả','Me':'Tôi','Amount (₫)':'Số tiền (₫)','Get started':'Bắt đầu','Skip setup':'Bỏ qua thiết lập','Next':'Tiếp','Back':'Quay lại','Finish':'Hoàn tất','Not recurring':'Không định kỳ'};
const VIRX=[[/^Split (\d+)\/(\d+) · (.+)$/,'Chia $1/$2 · $3'],[/^Split (\d+)\/(\d+) with (.+)$/,'Chia $1/$2 với $3'],[/^Split with (.+)$/,'Chia với $1'],[/^(.+) owes you$/,'$1 nợ bạn'],[/^You owe (.+)$/,'Bạn nợ $1'],[/^(\d+) to review$/,'$1 cần xem lại'],[/^Settle up with (.+)$/,'Thanh toán với $1']];
const orig=new WeakMap(),r8=$('r8');let obs=null;
const okNode=n=>n.parentElement&&!n.parentElement.closest('script,style,textarea,svg,input');
function tr(n){if(!okNode(n))return;const v=n.nodeValue,t=v.trim();if(!t)return;let o=Object.prototype.hasOwnProperty.call(VI,t)?VI[t]:undefined;if(o==null)for(const [re,rp] of VIRX)if(re.test(t)){o=t.replace(re,rp);break}if(o==null||o===t)return;orig.set(n,v);n.nodeValue=v.replace(t,o)}
function walk(root,fn){const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while((n=w.nextNode()))fn(n)}
function applyLang(){document.documentElement.lang=P().lang;if(P().lang==='vi'){walk(r8,tr);if(!obs){obs=new MutationObserver(ms=>{for(const m of ms){if(m.type==='characterData')tr(m.target);else m.addedNodes.forEach(n=>n.nodeType===3?tr(n):n.nodeType===1&&walk(n,tr))}});obs.observe(r8,{subtree:true,childList:true,characterData:true})}}else{if(obs){obs.disconnect();obs=null}walk(r8,n=>{if(orig.has(n)){n.nodeValue=orig.get(n);orig.delete(n)}})}}
/* ===== Render and start ===== */
function render(){const a=$('fSrc').value,c=$('fCat').value;$('fSrc').innerHTML=options([['','All sources'],...s.accts.map(x=>[x[0],x[1]])],a);$('fCat').innerHTML=options([['','All categories'],...s.cats.map(x=>[x[0],x[1]+(x[0]==='uo'?' (out)':x[0]==='ui'?' (in)':'')])],c);
 $('homeMonth').value=$('actMonth').value=month;const short=monthName(month,{month:'short',year:'numeric'});$('homePeriod').textContent=short;$('actPeriod').textContent=monthName(month,{month:'short'})+' 1–'+dim(month);$('budgetPeriod').textContent=monthName(month,{month:'long'});
 renderHome();renderLedger();renderInsights();renderSettings();applyLang()}
if(P().lock)lockScr.hidden=false;
appearance();detectRecurring();persist();render();monthlyCheck();nativeSync();
if(P().lock&&A)A.unlock();
if(!P().setup&&lockScr.hidden&&!dlg.open)setup(0);
if(P().autoBackup&&(!P().lastBackup||Date.now()-Date.parse(P().lastBackup)>7*864e5))backupNow(true);
setInterval(()=>{if(!document.hidden)nativeSync();},2000);
