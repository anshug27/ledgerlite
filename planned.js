// LedgerLite Planned Expenses + Salary Cycle (editable cycles, v20261225d)
(function(){
const CATS=['Food & Dining','Groceries','Shopping','Ecommerce','Transport','Utilities','Rent','EMI','Entertainment','Healthcare','Medical','Education','Fuel','Insurance','Investment','Subscriptions','Gifts','Other'];
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>'₹'+Math.round(Math.abs(n)).toLocaleString('en-IN');
function data(){try{return JSON.parse(localStorage.getItem('ll-data')||'{}')}catch{return{}}}
function planned(){try{return JSON.parse(localStorage.getItem('ll-planned')||'[]')}catch{return[]}}
function customCycles(){try{return JSON.parse(localStorage.getItem('ll-cycles')||'[]')}catch{return[]}}
function syncServer(){
 const d=data(),t=localStorage.getItem('ll-token');
 if(t&&Array.isArray(d.transactions)&&d.transactions.length)
  fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'save',token:t,accounts:d.accounts||[],transactions:d.transactions,plannedExpenses:planned(),salaryCycles:customCycles()})}).catch(()=>{});
}
function savePlanned(p){localStorage.setItem('ll-planned',JSON.stringify(p));syncServer()}
function saveCycles(c){localStorage.setItem('ll-cycles',JSON.stringify(c));syncServer()}
// Salary detection: Zscaler/Salary income, salary-size amount, credited last/second-last
// working day (day>=24). Excludes small Zscaler credits (reimbursement) and mid-month
// entries miscategorised as Salary. One salary per month: largest such credit.
function salaryDates(txns){
 const byMonth={};
 (txns||[]).forEach(t=>{
  if(t.type!=='income')return;
  if(!(String(t.category||'').toLowerCase()==='salary'||/zscaler/i.test(t.merchant||t.description||'')))return;
  const d=String(t.date).slice(0,10),amt=Math.abs(+t.amount||0);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||amt<75000||+d.slice(8,10)<24)return;
  const m=d.slice(0,7);
  if(!byMonth[m]||amt>byMonth[m].amt)byMonth[m]={d,amt};
 });
 return Object.values(byMonth).map(x=>x.d).sort();
}
function addDays(d,n){const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}
function autoCycles(txns){
 const s=salaryDates(txns);
 return s.map((start,i)=>({id:'auto:'+start,autoStart:start,start,end:s[i+1]?addDays(s[i+1],-1):addDays(start,32),name:'',auto:true}));
}
// Custom cycles override auto detection: entry with autoStart replaces that auto cycle
// (rename / edited dates); entry without autoStart is a manual cycle.
function cycles(txns){
 const custom=customCycles().filter(c=>c&&c.start&&c.end&&c.start<=c.end);
 const overridden=new Set(custom.map(c=>c.autoStart).filter(Boolean));
 const list=autoCycles(txns).filter(c=>!overridden.has(c.autoStart))
  .concat(custom.map(c=>({id:c.id,autoStart:c.autoStart||null,start:c.start,end:c.end,name:c.name||'',auto:false})));
 list.sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0);
 list.forEach(c=>{c.label=(c.name?c.name+' · ':'')+c.start+' → '+c.end});
 return list;
}
function inCycle(t,c){const d=String(t.date).slice(0,10);return d>=c.start&&d<=c.end}
function actualByCat(txns,c){const m={};(txns||[]).filter(t=>t.type==='expense'&&inCycle(t,c)).forEach(t=>{const k=t.categoryLabel||t.category||'Other';m[k]=(m[k]||0)+Math.abs(+t.amount||0)});return m}
window.LLPlanned={salaryDates,cycles,actualByCat,addDays};

// ---- Edit cycles UI ----
function openCycleEditor(){
 let modal=$('#cycleEditor');
 if(!modal){
  modal=document.createElement('div');modal.id='cycleEditor';
  modal.className='fixed inset-0 z-[120] bg-black/70 flex items-center justify-center p-4';
  modal.innerHTML=`<div class="glass rounded-2xl p-5 w-full max-w-2xl max-h-[90vh] overflow-y-auto" style="background:#12122a">
   <div class="flex items-center justify-between mb-1"><h3 class="text-lg font-bold text-white">Edit Salary Cycles</h3>
   <button id="cycleClose" class="px-3 py-1 bg-white/10 rounded-lg text-sm">✕</button></div>
   <p class="text-gray-500 text-sm mb-4">Auto cycle Zscaler salary credit (month-end, salary amount) se banta hai. Yahan naam / start / end badlo to wohi chalega — auto detection override ho jayega. Manual cycle bhi add kar sakte ho.</p>
   <div id="cycleRows"></div>
   <button id="cycleAdd" class="mt-3 px-4 py-2 bg-white/10 rounded-lg text-sm font-semibold">+ Add manual cycle</button>
   <p id="cycleMsg" class="text-sm mt-3 text-emerald-400"></p></div>`;
  document.body.appendChild(modal);
  $('#cycleClose').onclick=()=>modal.classList.add('hidden');
  modal.addEventListener('click',e=>{if(e.target===modal)modal.classList.add('hidden')});
  $('#cycleAdd').onclick=()=>{
   const cs=cycles(data().transactions),last=cs[cs.length-1];
   const start=last?addDays(last.end,1):new Date().toISOString().slice(0,10);
   const c=customCycles();c.push({id:'c'+Date.now().toString(36),name:'',start,end:addDays(start,30)});
   saveCycles(c);renderCycleRows();refreshCycleUI();
  };
 }
 modal.classList.remove('hidden');renderCycleRows();
}
function renderCycleRows(){
 const box=$('#cycleRows');if(!box)return;
 const cs=cycles(data().transactions);
 box.innerHTML=cs.length?cs.map(c=>`<div class="flex flex-wrap gap-2 items-center border-b border-white/5 py-3" data-row="${esc(c.id)}">
  <input data-f="name" value="${esc(c.name||'')}" placeholder="Cycle name (optional)" class="px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-sm flex-1 min-w-[140px]">
  <input data-f="start" type="date" value="${c.start}" class="px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-sm">
  <span class="text-gray-500">→</span>
  <input data-f="end" type="date" value="${c.end}" class="px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-sm">
  <span class="text-xs text-gray-500">${c.auto?'auto (salary)':'manual/edited'}</span>
  <button data-save="${esc(c.id)}" class="px-3 py-2 bg-gradient-to-r from-indigo-500 to-emerald-500 text-white font-bold rounded-lg text-sm">Save</button>
  ${c.auto?'':`<button data-reset="${esc(c.id)}" class="px-3 py-2 bg-red-500/20 rounded-lg text-sm">${c.autoStart?'Reset to auto':'Delete'}</button>`}
 </div>`).join(''):'<p class="text-gray-500 py-4">No salary cycle yet. Manual cycle add karo.</p>';
 box.querySelectorAll('[data-save]').forEach(b=>b.onclick=()=>{
  const row=b.closest('[data-row]'),id=b.dataset.save;
  const name=row.querySelector('[data-f=name]').value.trim();
  const start=row.querySelector('[data-f=start]').value,end=row.querySelector('[data-f=end]').value;
  const msg=$('#cycleMsg');
  if(!start||!end||start>end){msg.textContent='⚠️ Start date end date se pehle honi chahiye.';msg.className='text-sm mt-3 text-red-400';return}
  let c=customCycles();
  const cur=cycles(data().transactions).find(x=>x.id===id);
  const entry={id:id.startsWith('auto:')?'c'+Date.now().toString(36):id,name,start,end};
  if(cur&&cur.autoStart)entry.autoStart=cur.autoStart;
  const i=c.findIndex(x=>x.id===id||(entry.autoStart&&x.autoStart===entry.autoStart));
  i>=0?c[i]=entry:c.push(entry);
  saveCycles(c);
  msg.textContent='✅ Cycle save ho gaya, server par sync ho raha hai.';msg.className='text-sm mt-3 text-emerald-400';
  renderCycleRows();refreshCycleUI(entry.id);
 });
 box.querySelectorAll('[data-reset]').forEach(b=>b.onclick=()=>{
  if(!confirm('Yeh cycle edit hata du?'))return;
  saveCycles(customCycles().filter(x=>x.id!==b.dataset.reset));
  renderCycleRows();refreshCycleUI();
 });
}
function refreshCycleUI(selectId){
 const sel=$('#globalCycleFilter');if(sel)sel.dataset.sig='';
 initCycleFilter(selectId);
 render();
}

function render(){
 const el=$('#tab-planned');if(!el)return;const d=data(),cs=cycles(d.transactions),sel=$('#planCycle');
 const cur=sel&&sel.value?cs.find(c=>c.id===sel.value):cs[cs.length-1];
 if(sel){sel.innerHTML=cs.length?cs.map(c=>`<option value="${esc(c.id)}" ${cur&&c.id===cur.id?'selected':''}>Salary cycle ${esc(c.label)}</option>`).join(''):'<option>No salary credit found</option>'}
 const p=planned(),act=cur?actualByCat(d.transactions,cur):{};
 const totP=p.reduce((a,x)=>a+(+x.amount||0),0),totA=Object.values(act).reduce((a,b)=>a+b,0);
 $('#planSummary').innerHTML=cur?`Cycle <b>${esc(cur.label)}</b> · Planned ${fmt(totP)} · Actual expense ${fmt(totA)} · Left vs plan ${fmt(totP-totA)}`:'Salary credit (Zscaler / Salary category) mile to cycle auto banega, ya Edit cycles se manual banao.';
 $('#planList').innerHTML=p.length?p.map(x=>{const a=act[x.category]||0;return `<div class="flex flex-wrap gap-2 items-center justify-between border-b border-white/5 py-3"><div><b>${esc(x.name)}</b> <span class="text-gray-400 text-sm">${esc(x.category)} · due ${esc(x.dueDate||'-')}${x.recurring?' · monthly':''}</span><div class="text-sm text-gray-400">Planned ${fmt(x.amount)} · Actual (${esc(x.category)}) ${fmt(a)} · ${a<=x.amount?'✅ within':'⚠️ over by '+fmt(a-x.amount)}</div></div><div class="flex gap-2"><button data-edit="${x.id}" class="px-3 py-1 bg-white/10 rounded-lg text-sm">Edit</button><button data-del="${x.id}" class="px-3 py-1 bg-red-500/20 rounded-lg text-sm">Delete</button></div></div>`}).join(''):'<p class="text-gray-500 py-4">No planned expenses yet. Rent, EMI, SIP, bills add karo.</p>';
 el.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{if(confirm('Delete planned expense?')){savePlanned(planned().filter(x=>x.id!==b.dataset.del));render()}});
 el.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const x=planned().find(y=>y.id===b.dataset.edit);if(!x)return;$('#planId').value=x.id;$('#planName').value=x.name;$('#planAmount').value=x.amount;$('#planCat').value=x.category;$('#planDue').value=x.dueDate||'';$('#planRec').checked=!!x.recurring});
}
let pulled=false;
function pullServer(){
 const t=localStorage.getItem('ll-token');if(!t||pulled)return;pulled=true;
 fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'check',token:t})}).then(r=>r.json()).then(r=>{
  let push=false;
  if(Array.isArray(r.plannedExpenses)&&r.plannedExpenses.length)localStorage.setItem('ll-planned',JSON.stringify(r.plannedExpenses));
  else if(planned().length)push=true;
  if(Array.isArray(r.salaryCycles)&&r.salaryCycles.length)localStorage.setItem('ll-cycles',JSON.stringify(r.salaryCycles));
  else if(customCycles().length)push=true;
  if(push)syncServer();
  refreshCycleUI();
 }).catch(()=>{pulled=false});
}
function init(){
 const tabs=$('#mainTabs');if(!tabs||$('#tab-planned'))return;
 const btn=document.createElement('button');btn.className='tab-btn px-4 py-2 rounded-lg font-semibold text-sm cursor-pointer bg-white/5 border border-white/10 text-gray-300 transition-all';btn.dataset.tab='planned';btn.textContent='Planned';tabs.appendChild(btn);
 const pane=document.createElement('div');pane.id='tab-planned';pane.className='tab-pane hidden fade-in';
 pane.innerHTML=`<div class="glass rounded-2xl p-6"><h3 class="text-lg font-bold text-white mb-1">Planned Expenses</h3><p class="text-gray-500 text-sm mb-4">Month cycle salary credit date se start hota hai (last / second-last working day). Planned vs actual isi cycle me dikhega.</p>
 <div class="flex flex-wrap gap-2 items-center mb-3"><select id="planCycle" class="w-full sm:w-auto px-3 py-2 bg-white/5 border border-white/10 rounded-lg"></select>
 <button id="planEditCycles" class="px-3 py-2 bg-white/10 rounded-lg text-sm font-semibold">✏️ Edit cycles</button></div>
 <p id="planSummary" class="text-sm mb-4"></p>
 <form id="planForm" class="grid grid-cols-1 sm:grid-cols-6 gap-2 mb-4"><input type="hidden" id="planId"><input id="planName" required placeholder="Name (Rent, EMI...)" class="px-3 py-2 bg-white/5 border border-white/10 rounded-lg"><input id="planAmount" required type="number" min="1" placeholder="Amount ₹" class="px-3 py-2 bg-white/5 border border-white/10 rounded-lg"><select id="planCat" class="px-3 py-2 bg-white/5 border border-white/10 rounded-lg">${CATS.map(c=>`<option>${c}</option>`).join('')}</select><input id="planDue" type="date" class="px-3 py-2 bg-white/5 border border-white/10 rounded-lg"><label class="flex items-center gap-2 text-sm"><input id="planRec" type="checkbox"> Monthly</label><button class="px-4 py-2 bg-gradient-to-r from-indigo-500 to-emerald-500 text-white font-bold rounded-lg">Save Planned</button></form>
 <div id="planList"></div></div>`;
 const dash=$('#tab-dashboard');dash.parentNode.insertBefore(pane,dash.nextSibling);
 btn.onclick=()=>{document.querySelectorAll('.tab-pane').forEach(x=>x.classList.add('hidden'));pane.classList.remove('hidden');document.querySelectorAll('.tab-btn').forEach(x=>x.classList.remove('tab-active'));btn.classList.add('tab-active');render()};
 tabs.addEventListener('click',e=>{if(e.target.dataset&&e.target.dataset.tab&&e.target.dataset.tab!=='planned')pane.classList.add('hidden')});
 $('#planCycle').onchange=()=>{const g=$('#globalCycleFilter');if(g&&g.value!==$('#planCycle').value){g.value=$('#planCycle').value;g.dispatchEvent(new Event('change'))}render()};
 $('#planEditCycles').onclick=openCycleEditor;
 $('#planForm').onsubmit=e=>{e.preventDefault();const id=$('#planId').value||Date.now().toString(36);const item={id,name:$('#planName').value.trim(),amount:+$('#planAmount').value,category:$('#planCat').value,dueDate:$('#planDue').value,recurring:$('#planRec').checked};let p=planned();const i=p.findIndex(x=>x.id===id);i>=0?p[i]=item:p.push(item);savePlanned(p);e.target.reset();$('#planId').value='';render()};
 pullServer();
 setInterval(()=>{if(!pane.classList.contains('hidden'))render()},5000);render();
}

// Salary cycle filter — global, replaces month selection for all tabs (v20261225d)
function initCycleFilter(selectId){
 const fm=$('#filterMonth'),tabs=$('#mainTabs'); if(!tabs)return false;
 if(fm){const w=fm.closest('div'); if(w&&fm.type!=='hidden')w.style.display='none';}
 let sel=$('#globalCycleFilter');
 if(!sel){
  const bar=document.createElement('div');bar.className='flex flex-wrap items-center gap-2 mb-4';
  bar.innerHTML='<label class="text-xs text-gray-500">Salary cycle</label>';
  sel=document.createElement('select');sel.id='globalCycleFilter';
  sel.className='px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-sm text-gray-200 dark-input focus:outline-none focus:border-indigo-500 cursor-pointer';
  bar.appendChild(sel);
  const eb=document.createElement('button');eb.id='editCyclesBtn';eb.textContent='✏️ Edit cycles';
  eb.className='px-3 py-2 bg-white/10 rounded-lg text-sm font-semibold cursor-pointer';
  eb.onclick=openCycleEditor;bar.appendChild(eb);
  tabs.parentNode.insertBefore(bar,tabs);
  sel.onchange=()=>applyCycle(sel.value);
 }
 const cs=cycles(data().transactions);
 const sig=cs.map(c=>c.id+'|'+c.start+'|'+c.end+'|'+(c.name||'')).join(',');
 if(sel.dataset.sig!==sig){
  const prev=selectId||sel.value;
  sel.innerHTML='<option value="all">All cycles</option>'+cs.map(c=>`<option value="${esc(c.id)}">Salary cycle ${esc(c.label)}</option>`).join('');
  sel.dataset.sig=sig;
  applyCycle(cs.some(c=>c.id===prev)?prev:(cs.length?cs[cs.length-1].id:'all'));
 }
 return cs.length>0;
 function applyCycle(v){
  const cs2=cycles(data().transactions),c=cs2.find(x=>x.id===v);
  window.LLCycle=c||null; if(sel.value!==v)sel.value=v;
  const pc=$('#planCycle'); if(pc&&c&&pc.value!==c.id){pc.value=c.id; render()}
  if(fm){fm.value=''; fm.dispatchEvent(new Event('change'))}
  const ms=$('#merchantSearch'); if(ms)ms.dispatchEvent(new Event('input'));
 }
}
let cycleTries=0;const cycleTimer=setInterval(()=>{pullServer();initCycleFilter();if(++cycleTries>240)clearInterval(cycleTimer)},500);

document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init):init();
})();
