// LedgerLite Planned Expenses + Salary Cycle
(function(){
const CATS=['Food & Dining','Groceries','Shopping','Ecommerce','Transport','Utilities','Rent','EMI','Entertainment','Healthcare','Medical','Education','Fuel','Insurance','Investment','Subscriptions','Other'];
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>'₹'+Math.round(Math.abs(n)).toLocaleString('en-IN');
function data(){try{return JSON.parse(localStorage.getItem('ll-data')||'{}')}catch{return{}}}
function planned(){try{return JSON.parse(localStorage.getItem('ll-planned')||'[]')}catch{return[]}}
function savePlanned(p){localStorage.setItem('ll-planned',JSON.stringify(p));const d=data(),t=localStorage.getItem('ll-token');if(t&&d.transactions)fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'save',token:t,accounts:d.accounts||[],transactions:d.transactions||[],plannedExpenses:p})}).catch(()=>{})}
// Salary cycles: salary credit = income txn, category salary or merchant Zscaler
function salaryDates(txns){return [...new Set((txns||[]).filter(t=>t.type==='income'&&(String(t.category||'').toLowerCase()==='salary'||/zscaler/i.test(t.merchant||t.description||''))).map(t=>String(t.date).slice(0,10)))].sort()}
function cycles(txns){const s=salaryDates(txns);return s.map((start,i)=>({start,end:s[i+1]?addDays(s[i+1],-1):addDays(start,32),label:start+' → '+(s[i+1]?addDays(s[i+1],-1):'next salary')}))}
function addDays(d,n){const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}
function inCycle(t,c){const d=String(t.date).slice(0,10);return d>=c.start&&d<=c.end}
function actualByCat(txns,c){const m={};(txns||[]).filter(t=>t.type==='expense'&&inCycle(t,c)).forEach(t=>{const k=t.categoryLabel||t.category||'Other';m[k]=(m[k]||0)+Math.abs(+t.amount||0)});return m}
window.LLPlanned={salaryDates,cycles,actualByCat,addDays};
function render(){
 const el=$('#tab-planned');if(!el)return;const d=data(),cs=cycles(d.transactions),sel=$('#planCycle');
 const cur=sel&&sel.value?cs.find(c=>c.start===sel.value):cs[cs.length-1];
 if(sel){sel.innerHTML=cs.length?cs.map(c=>`<option value="${c.start}" ${cur&&c.start===cur.start?'selected':''}>Salary cycle ${c.label}</option>`).join(''):'<option>No salary credit found</option>'}
 const p=planned(),act=cur?actualByCat(d.transactions,cur):{};
 const totP=p.reduce((a,x)=>a+(+x.amount||0),0),totA=Object.values(act).reduce((a,b)=>a+b,0);
 $('#planSummary').innerHTML=cur?`Cycle <b>${cur.label}</b> · Planned ${fmt(totP)} · Actual expense ${fmt(totA)} · Left vs plan ${fmt(totP-totA)}`:'Salary credit (Zscaler / Salary category) mile to cycle auto banega.';
 $('#planList').innerHTML=p.length?p.map(x=>{const a=act[x.category]||0;return `<div class="flex flex-wrap gap-2 items-center justify-between border-b border-white/5 py-3"><div><b>${esc(x.name)}</b> <span class="text-gray-400 text-sm">${esc(x.category)} · due ${esc(x.dueDate||'-')}${x.recurring?' · monthly':''}</span><div class="text-sm text-gray-400">Planned ${fmt(x.amount)} · Actual (${esc(x.category)}) ${fmt(a)} · ${a<=x.amount?'✅ within':'⚠️ over by '+fmt(a-x.amount)}</div></div><div class="flex gap-2"><button data-edit="${x.id}" class="px-3 py-1 bg-white/10 rounded-lg text-sm">Edit</button><button data-del="${x.id}" class="px-3 py-1 bg-red-500/20 rounded-lg text-sm">Delete</button></div></div>`}).join(''):'<p class="text-gray-500 py-4">No planned expenses yet. Rent, EMI, SIP, bills add karo.</p>';
 el.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{if(confirm('Delete planned expense?')){savePlanned(planned().filter(x=>x.id!==b.dataset.del));render()}});
 el.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const x=planned().find(y=>y.id===b.dataset.edit);if(!x)return;$('#planId').value=x.id;$('#planName').value=x.name;$('#planAmount').value=x.amount;$('#planCat').value=x.category;$('#planDue').value=x.dueDate||'';$('#planRec').checked=!!x.recurring});
}
function init(){
 const tabs=$('#mainTabs');if(!tabs||$('#tab-planned'))return;
 const btn=document.createElement('button');btn.className='tab-btn px-4 py-2 rounded-lg font-semibold text-sm cursor-pointer bg-white/5 border border-white/10 text-gray-300 transition-all';btn.dataset.tab='planned';btn.textContent='Planned';tabs.appendChild(btn);
 const pane=document.createElement('div');pane.id='tab-planned';pane.className='tab-pane hidden fade-in';
 pane.innerHTML=`<div class="glass rounded-2xl p-6"><h3 class="text-lg font-bold text-white mb-1">Planned Expenses</h3><p class="text-gray-500 text-sm mb-4">Month cycle salary credit date se start hota hai (last / second-last working day). Planned vs actual isi cycle me dikhega.</p>
 <select id="planCycle" class="w-full sm:w-auto px-3 py-2 bg-white/5 border border-white/10 rounded-lg mb-3"></select>
 <p id="planSummary" class="text-sm mb-4"></p>
 <form id="planForm" class="grid grid-cols-1 sm:grid-cols-6 gap-2 mb-4"><input type="hidden" id="planId"><input id="planName" required placeholder="Name (Rent, EMI...)" class="px-3 py-2 bg-white/5 border border-white/10 rounded-lg"><input id="planAmount" required type="number" min="1" placeholder="Amount ₹" class="px-3 py-2 bg-white/5 border border-white/10 rounded-lg"><select id="planCat" class="px-3 py-2 bg-white/5 border border-white/10 rounded-lg">${CATS.map(c=>`<option>${c}</option>`).join('')}</select><input id="planDue" type="date" class="px-3 py-2 bg-white/5 border border-white/10 rounded-lg"><label class="flex items-center gap-2 text-sm"><input id="planRec" type="checkbox"> Monthly</label><button class="px-4 py-2 bg-gradient-to-r from-indigo-500 to-emerald-500 text-white font-bold rounded-lg">Save Planned</button></form>
 <div id="planList"></div></div>`;
 const dash=$('#tab-dashboard');dash.parentNode.insertBefore(pane,dash.nextSibling);
 btn.onclick=()=>{document.querySelectorAll('.tab-pane').forEach(x=>x.classList.add('hidden'));pane.classList.remove('hidden');document.querySelectorAll('.tab-btn').forEach(x=>x.classList.remove('tab-active'));btn.classList.add('tab-active');render()};
 tabs.addEventListener('click',e=>{if(e.target.dataset&&e.target.dataset.tab&&e.target.dataset.tab!=='planned')pane.classList.add('hidden')});
 $('#planCycle').onchange=render;
 $('#planForm').onsubmit=e=>{e.preventDefault();const id=$('#planId').value||Date.now().toString(36);const item={id,name:$('#planName').value.trim(),amount:+$('#planAmount').value,category:$('#planCat').value,dueDate:$('#planDue').value,recurring:$('#planRec').checked};let p=planned();const i=p.findIndex(x=>x.id===id);i>=0?p[i]=item:p.push(item);savePlanned(p);e.target.reset();$('#planId').value='';render()};
 // pull planned from server once
 const t=localStorage.getItem('ll-token');if(t)fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'check',token:t})}).then(r=>r.json()).then(r=>{if(Array.isArray(r.plannedExpenses)&&r.plannedExpenses.length)localStorage.setItem('ll-planned',JSON.stringify(r.plannedExpenses));render()}).catch(()=>{});
 setInterval(()=>{if(!pane.classList.contains('hidden'))render()},5000);render();
}

// Salary cycle filter — global, replaces month selection for all tabs
function initCycleFilter(){
 if($('#globalCycleFilter'))return true;
 const fm=$('#filterMonth'),tabs=$('#mainTabs'); if(!fm||!tabs)return false;
 const d=data(),cs=cycles(d.transactions); if(!cs.length)return false;
 // Hide month selector entirely
 const monthWrap=fm.closest('div'); if(monthWrap)monthWrap.style.display='none'; fm.value='';
 const bar=document.createElement('div');bar.className='flex flex-wrap items-center gap-2 mb-4';
 bar.innerHTML='<label class="text-xs text-gray-500">Salary cycle</label>';
 const sel=document.createElement('select');sel.id='globalCycleFilter';
 sel.className='px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-sm text-gray-200 dark-input focus:outline-none focus:border-indigo-500 cursor-pointer';
 sel.innerHTML='<option value="all">All cycles</option>'+cs.map(c=>`<option value="${c.start}">Salary cycle ${c.label}</option>`).join('');
 bar.appendChild(sel); tabs.parentNode.insertBefore(bar,tabs);
 const apply=v=>{
   const c=cs.find(x=>x.start===v); window.LLCycle=c||null; sel.value=v;
   const pc=$('#planCycle'); if(pc){pc.value=c?c.start:cs[cs.length-1].start; pc.dispatchEvent(new Event('change'))}
   fm.value=''; fm.dispatchEvent(new Event('change')); // refresh dashboard + transactions
   const ms=$('#merchantSearch'); if(ms)ms.dispatchEvent(new Event('input')); // refresh merchants
 };
 sel.onchange=()=>apply(sel.value);
 const pc=$('#planCycle'); if(pc)pc.addEventListener('change',()=>{if(pc.value&&pc.value!==sel.value)apply(pc.value)});
 apply(cs[cs.length-1].start); // default current salary cycle
 return true;
}
let cycleTries=0;const cycleTimer=setInterval(()=>{if(initCycleFilter()||++cycleTries>40)clearInterval(cycleTimer)},500);

document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init):init();
})();
