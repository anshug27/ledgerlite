
const enc=new TextEncoder();
const b64u=(b:any)=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64u=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function key(env:any){return crypto.subtle.importKey('raw',enc.encode(env.AUTH_SECRET||env.GEMINI_API_KEY||'ledgerlite-fallback'),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
async function sign(env:any,payload:any){const body=b64u(enc.encode(JSON.stringify(payload)));const sig=await crypto.subtle.sign('HMAC',await key(env),enc.encode(body));return body+'.'+b64u(sig)}
async function verify(env:any,token:string){try{const[body,sig]=token.split('.');if(!await crypto.subtle.verify('HMAC',await key(env),unb64u(sig),enc.encode(body)))return null;const p=JSON.parse(new TextDecoder().decode(unb64u(body)));return p.exp>Date.now()?p:null}catch{return null}}
async function hashPw(pw:string){const h=await crypto.subtle.digest('SHA-256',enc.encode('ledgerlite:'+pw));return 'sha256$'+[...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('')}
const NEW_EMAIL='anshug27@gmail.com', R2_KEY='users/807e0a3a-d28d-4581-aa02-b0290a2c7bb1/data.json';
async function r2Data(env:any){try{const o=await env.DATA?.get(R2_KEY);if(!o)return{accounts:[],transactions:[],plannedExpenses:[],salaryCycles:[]};const d=await o.json();return{accounts:d.accounts||[],transactions:d.transactions||[],plannedExpenses:Array.isArray(d.plannedExpenses)?d.plannedExpenses:[],salaryCycles:Array.isArray(d.salaryCycles)?d.salaryCycles:[]}}catch{return{accounts:[],transactions:[],plannedExpenses:[],salaryCycles:[]}}}
async function settings(db:any,uid:string){try{await db.prepare(`CREATE TABLE IF NOT EXISTS ll_settings (user_id TEXT PRIMARY KEY, planned TEXT, cycles TEXT)`).run();const r=await db.prepare(`SELECT planned,cycles FROM ll_settings WHERE user_id=?`).bind(uid).first();return{plannedExpenses:r?.planned?JSON.parse(r.planned):[],salaryCycles:r?.cycles?JSON.parse(r.cycles):[]}}catch{return{plannedExpenses:[],salaryCycles:[]}}}
async function saveSettings(db:any,uid:string,b:any){try{const cur=await settings(db,uid);const planned=Array.isArray(b.plannedExpenses)?b.plannedExpenses:cur.plannedExpenses;const cycles=Array.isArray(b.salaryCycles)?b.salaryCycles:cur.salaryCycles;await db.prepare(`INSERT OR REPLACE INTO ll_settings (user_id,planned,cycles) VALUES (?,?,?)`).bind(uid,JSON.stringify(planned),JSON.stringify(cycles)).run()}catch{}}
async function cols(db:any,t:string){try{const r=await db.prepare(`PRAGMA table_info(${t})`).all();return (r.results||[]).map((x:any)=>x.name)}catch{return[]}}
function camel(o:any){const r:any={};for(const k in o){const c=k.replace(/_([a-z])/g,(_:any,x:string)=>x.toUpperCase());r[c]=o[k]}return r}
async function userData(db:any,uid:string){
 let accounts=[],transactions=[];
 for(const [t,out] of [['accounts','a'],['transactions','t']] as any){
  const cs=await cols(db,t); if(!cs.length)continue;
  const uc=cs.includes('user_id')?'user_id':cs.includes('userId')?'userId':null; if(!uc)continue;
  const r=await db.prepare(`SELECT * FROM ${t} WHERE ${uc}=?`).bind(uid).all();
  const rows=(r.results||[]).map((x:any)=>{const y=camel(x);delete y.userId;return y});
  if(out==='a')accounts=rows;else transactions=rows;
 }
 const st=await settings(db,uid);return {accounts,transactions,...st};
}
async function findUser(db:any,email:string){
 const cs=await cols(db,'users'); if(!cs.length)return null;
 return await db.prepare(`SELECT * FROM users WHERE lower(email)=?`).bind(email).first();
}
export async function onRequestPost({request,env}:any){
 let b:any;try{b=await request.json()}catch{return Response.json({error:'Invalid request'},{status:400})}
 const db=env.DB;
 if(b.action==='signup'||b.action==='login'){
  const email=String(b.email||'').trim().toLowerCase(),password=String(b.password||'');
  let name=String(b.name||email.split('@')[0]).trim();
  if(!email.includes('@')||password.length<4)return Response.json({error:'Enter valid email and password (min 4 characters).'});
  if(db){
   try{
    let u=await findUser(db,email);
    if(u){
     if(b.action==='signup'&&email!==NEW_EMAIL)return Response.json({error:'Account already exists. Login instead, or use Forgot password.'});
     if(b.action==='login'||email===NEW_EMAIL){
      const hp=await hashPw(password);const stored=u.password_hash||u.password||'';
      if(stored&&stored.startsWith('sha256$')&&stored!==hp)return Response.json({error:'Invalid password. Use the password you set for anshug27@gmail.com, or Forgot password.'});
      // legacy hash cannot be verified here: require a password reset instead of accepting any password
      if(stored&&!stored.startsWith('sha256$'))return Response.json({error:'Please use Forgot password to set a new password for this account.'});
     }
     name=u.name||name;
     const data=email===NEW_EMAIL?await r2Data(env):await userData(db,u.id);
     const token=await sign(env,{uid:u.id,name,email:u.email,exp:Date.now()+30*864e5});
     return Response.json({ok:true,token,user:{name,email:u.email},...data});
    }
    if(b.action==='signup'){
     const cs=await cols(db,'users');const id=crypto.randomUUID();const hp=await hashPw(password);
     const fields=['id','email'],vals=[id,email];
     if(cs.includes('name')){fields.push('name');vals.push(name)}
     if(cs.includes('password_hash')){fields.push('password_hash');vals.push(hp)}
     else if(cs.includes('password')){fields.push('password');vals.push(hp)}
     await db.prepare(`INSERT INTO users (${fields.join(',')}) VALUES (${fields.map(()=>'?').join(',')})`).bind(...vals).run();
     const token=await sign(env,{uid:id,name,email,exp:Date.now()+30*864e5});
     return Response.json({ok:true,token,user:{name,email},accounts:[],transactions:[]});
    }
    return Response.json({error:'Invalid email or password.'});
   }catch(e:any){return Response.json({error:'Database error: '+(e.message||e)})}
  }
  const token=await sign(env,{name,email,exp:Date.now()+30*864e5});
  return Response.json({ok:true,token,user:{name,email},accounts:[],transactions:[]});
 }
 if(['check','save','logout'].includes(b.action)){
  const p=await verify(env,String(b.token||''));if(!p)return Response.json({error:'Session expired. Login again.'});
  if(p.email===NEW_EMAIL&&env.DATA){
   try{
    if(b.action==='save'&&Array.isArray(b.accounts)&&Array.isArray(b.transactions)){
     const cur=await r2Data(env);
     if(!(b.transactions.length===0&&cur.transactions.length>0))
      await env.DATA.put(R2_KEY,JSON.stringify({accounts:b.accounts,transactions:b.transactions,plannedExpenses:Array.isArray(b.plannedExpenses)?b.plannedExpenses:(cur.plannedExpenses||[]),salaryCycles:Array.isArray(b.salaryCycles)?b.salaryCycles:(cur.salaryCycles||[])}),{httpMetadata:{contentType:'application/json'}});
    }
    const data=await r2Data(env);
    return Response.json({ok:true,user:{name:p.name,email:p.email},...data});
   }catch(e:any){return Response.json({error:'Storage error: '+(e.message||e)})}
  }
  if(db&&p.uid){
   try{
    if(b.action==='save'&&Array.isArray(b.accounts)&&Array.isArray(b.transactions)){
     // Only save if payload not empty-wipe of existing large data
     const cur=await userData(db,p.uid);
     if(!(b.transactions.length===0&&cur.transactions.length>0)){
      for(const [t,rows] of [['accounts',b.accounts],['transactions',b.transactions]] as any){
       const cs=await cols(db,t);if(!cs.length)continue;const uc=cs.includes('user_id')?'user_id':'userId';
       const stmts=[db.prepare(`DELETE FROM ${t} WHERE ${uc}=?`).bind(p.uid)];
       for(const row of rows){
        const snake:any={};for(const k in row)snake[k.replace(/[A-Z]/g,(x:string)=>'_'+x.toLowerCase())]=row[k];
        snake[uc]=p.uid;
        const fields=Object.keys(snake).filter(f=>cs.includes(f));
        if(fields.includes('id'))stmts.push(db.prepare(`INSERT OR REPLACE INTO ${t} (${fields.join(',')}) VALUES (${fields.map(()=>'?').join(',')})`).bind(...fields.map(f=>snake[f])));
       }
       await db.batch(stmts);
      }
      await saveSettings(db,p.uid,b);
     }
    }
    const data=await userData(db,p.uid);
    return Response.json({ok:true,user:{name:p.name,email:p.email},...data});
   }catch(e:any){return Response.json({error:'Database error: '+(e.message||e)})}
  }
  return Response.json({ok:true,user:{name:p.name,email:p.email},accounts:[],transactions:[]});
 }

 if(b.action==='forgot'){
  const email=String(b.email||'').trim().toLowerCase();
  if(!db)return Response.json({error:'Database not available.'});
  try{
   const u=await findUser(db,email);
   if(u){
    await db.prepare(`CREATE TABLE IF NOT EXISTS reset_tokens (token_hash TEXT PRIMARY KEY, user_id TEXT, email TEXT, expires_at INTEGER, used INTEGER DEFAULT 0)`).run();
    const token=crypto.randomUUID()+crypto.randomUUID();
    const th=await hashPw(token);
    await db.prepare(`INSERT INTO reset_tokens (token_hash,user_id,email,expires_at) VALUES (?,?,?,?)`).bind(th,u.id,u.email,Date.now()+3600e3).run();
    const link=`https://ledger.comparekaro.download/reset/?token=${token}&email=${encodeURIComponent(u.email)}`;
    if(env.RESEND_API_KEY){
     await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({from:env.MAIL_FROM||'LedgerLite <onboarding@resend.dev>',to:[u.email],subject:'Reset your LedgerLite password',html:`<p>Reset link (1 hour): <a href="${link}">${link}</a></p>`})});
    }
   }
   return Response.json({ok:true,message:'If account exists, reset link sent (email sender must be configured).'});
  }catch(e:any){return Response.json({error:'Database error: '+(e.message||e)})}
 }
 if(b.action==='reset'){
  const email=String(b.email||'').trim().toLowerCase(),token=String(b.token||''),password=String(b.password||'');
  if(!db||password.length<4)return Response.json({error:'Enter new password (min 4 characters).'});
  try{
   const th=await hashPw(token);
   const r=await db.prepare(`SELECT * FROM reset_tokens WHERE token_hash=? AND used=0 AND expires_at>?`).bind(th,Date.now()).first();
   if(!r||String(r.email).toLowerCase()!==email)return Response.json({error:'Reset link expired or invalid.'});
   const cs=await cols(db,'users');const hp=await hashPw(password);
   if(cs.includes('password_hash'))await db.prepare(`UPDATE users SET password_hash=? WHERE id=?`).bind(hp,r.user_id).run();
   if(cs.includes('password'))await db.prepare(`UPDATE users SET password=? WHERE id=?`).bind(hp,r.user_id).run();
   await db.prepare(`UPDATE reset_tokens SET used=1 WHERE token_hash=?`).bind(th).run();
   return Response.json({ok:true,message:'Password reset. Login now.'});
  }catch(e:any){return Response.json({error:'Database error: '+(e.message||e)})}
 }
 return Response.json({error:'Unknown action'});
}
