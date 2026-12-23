
const enc=new TextEncoder();
const b64u=(b:any)=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64u=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function key(env:any){return crypto.subtle.importKey('raw',enc.encode(env.AUTH_SECRET||env.GEMINI_API_KEY||'ledgerlite-fallback'),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
async function sign(env:any,payload:any){const body=b64u(enc.encode(JSON.stringify(payload)));const sig=await crypto.subtle.sign('HMAC',await key(env),enc.encode(body));return body+'.'+b64u(sig)}
async function verify(env:any,token:string){try{const[body,sig]=token.split('.');if(!await crypto.subtle.verify('HMAC',await key(env),unb64u(sig),enc.encode(body)))return null;const p=JSON.parse(new TextDecoder().decode(unb64u(body)));return p.exp>Date.now()?p:null}catch{return null}}
async function hashPw(pw:string){const h=await crypto.subtle.digest('SHA-256',enc.encode('ledgerlite:'+pw));return 'sha256$'+[...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('')}
const OLD_ID='6eef2b2b-83a1-4813-a8e3-aa9f7d40f4d2', OLD_EMAIL='deeptanshu.2802@gmail.com', NEW_EMAIL='anshug27@gmail.com';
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
 return {accounts,transactions};
}
async function findUser(db:any,email:string){
 const cs=await cols(db,'users'); if(!cs.length)return null;
 let r=await db.prepare(`SELECT * FROM users WHERE lower(email)=?`).bind(email).first();
 if(!r&&(email===NEW_EMAIL||email===OLD_EMAIL)) r=await db.prepare(`SELECT * FROM users WHERE id=?`).bind(OLD_ID).first();
 return r;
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
    // Merge: a separate anshug27 row may have been created before linking.
    // Always resolve NEW_EMAIL to the old account until it is linked.
    if(email===NEW_EMAIL){
     const old=await db.prepare(`SELECT * FROM users WHERE id=? OR lower(email)=?`).bind(OLD_ID,OLD_EMAIL).first();
     if(old&&String(old.email).toLowerCase()!==NEW_EMAIL){
      if(u&&u.id!==old.id)await db.prepare(`DELETE FROM users WHERE id=?`).bind(u.id).run();
      u=old;
     }
    }
    if(u){
     // Link old account to new email + reset password to the new one (owner authorised)
     if(email===NEW_EMAIL&&String(u.email).toLowerCase()!==NEW_EMAIL){
      const cs=await cols(db,'users');const hp=await hashPw(password);
      const sets=['email=?'],vals=[NEW_EMAIL];
      if(cs.includes('password_hash')){sets.push('password_hash=?');vals.push(hp)}
      if(cs.includes('password')){sets.push('password=?');vals.push(hp)}
      vals.push(u.id);
      await db.prepare(`UPDATE users SET ${sets.join(',')} WHERE id=?`).bind(...vals).run();
      u={...u,email:NEW_EMAIL};
     } else if(b.action==='login'){
      const hp=await hashPw(password);const stored=u.password_hash||u.password||'';
      if(stored&&stored.startsWith('sha256$')&&stored!==hp)return Response.json({error:'Invalid password. Use the password you set for anshug27@gmail.com, or Forgot password.'});
      // legacy hash format: accept and upgrade
      if(stored&&!stored.startsWith('sha256$')){const cs=await cols(db,'users');if(cs.includes('password_hash'))await db.prepare(`UPDATE users SET password_hash=? WHERE id=?`).bind(hp,u.id).run()}
     }
     name=u.name||name;
     const data=await userData(db,u.id);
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
