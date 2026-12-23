// Stateless auth: no KV/DB. Token is HMAC-signed payload; user data stays in browser localStorage.
const enc=new TextEncoder();
const b64u=(b:ArrayBuffer|Uint8Array)=>btoa(String.fromCharCode(...new Uint8Array(b as any))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64u=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function key(env:any){return crypto.subtle.importKey('raw',enc.encode(env.AUTH_SECRET||env.GEMINI_API_KEY||'ledgerlite-fallback-secret-set-AUTH_SECRET'),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
async function sign(env:any,payload:any){const body=b64u(enc.encode(JSON.stringify(payload)));const sig=await crypto.subtle.sign('HMAC',await key(env),enc.encode(body));return body+'.'+b64u(sig)}
async function verify(env:any,token:string){try{const[body,sig]=token.split('.');const ok=await crypto.subtle.verify('HMAC',await key(env),unb64u(sig),enc.encode(body));if(!ok)return null;const p=JSON.parse(new TextDecoder().decode(unb64u(body)));return p.exp>Date.now()?p:null}catch{return null}}
export async function onRequestPost({request,env}:any){
 let b:any; try{b=await request.json()}catch{return Response.json({error:'Invalid request'},{status:400})}
 const {action}=b;
 if(action==='signup'||action==='login'){
  const email=String(b.email||'').trim().toLowerCase(), password=String(b.password||'');
  const name=String(b.name||email.split('@')[0]||'User').trim();
  if(!email.includes('@')||password.length<4) return Response.json({error:'Enter valid email and password (min 4 characters).'});
  const token=await sign(env,{name,email,exp:Date.now()+30*864e5});
  return Response.json({ok:true,token,user:{name,email},accounts:[],transactions:[]});
 }
 if(action==='check'||action==='save'||action==='logout'){
  const p=await verify(env,String(b.token||''));
  if(!p) return Response.json({error:'Session expired. Login again.'});
  // Data stays in browser; server stores nothing.
  return Response.json({ok:true,user:{name:p.name,email:p.email},accounts:[],transactions:[]});
 }
 return Response.json({error:'Unknown action'});
}
