export async function onRequestPost({request,env}:any){
 const key=env.GEMINI_API_KEY; if(!key) return Response.json({error:'AI not configured. Add manually or try later.'});
 const b=await request.json().catch(()=>({}));
 const prompt='Extract transactions. Return ONLY JSON {"transactions":[{"date":"YYYY-MM-DD","description":"","amount":0,"type":"expense|income|transfer","transferIn":false,"category":"Other"}],"accountInfo":{"bankName":"","last4":""}}. Amount positive number. Use type transfer with category Transfer for credit card bill payments, card payments, BBPS payment received, payment received thank you and own-account transfers; transferIn true if money came into this account (e.g. payment received on a card), false if it left this account.';
 const parts:any[]=[{text:prompt}];
 if(b.image) parts.push({inlineData:{mimeType:b.mimeType||'image/jpeg',data:b.image}});
 else parts.push({text:String(b.csv||b.sms||'').slice(0,20000)});
 if(!b.image&&!b.csv&&!b.sms) return Response.json({error:'Nothing to analyze.'});
 for(const m of ['gemini-2.5-flash-lite','gemini-2.5-flash']){
  const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${key}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts}],generationConfig:{responseMimeType:'application/json'}})});
  if(r.ok){const d:any=await r.json();try{const j=JSON.parse(d.candidates?.[0]?.content?.parts?.[0]?.text||'{}');return Response.json({transactions:j.transactions||j.items||[],accountInfo:j.accountInfo||null,accounts:j.accounts||[]})}catch{return Response.json({error:'AI could not parse this. Try again.'})}}
 }
 return Response.json({error:'AI quota, try later.'});
}
