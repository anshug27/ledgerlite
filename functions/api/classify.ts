export async function onRequestPost({request,env}:any){
 const b=await request.json().catch(()=>({})); const tx=b.transactions||[];
 const fallback=()=>Response.json({classifications:tx.map((t:any)=>({id:t.id,category:t.category||'Other',confidence:'low'})),newCategories:[]});
 const key=env.GEMINI_API_KEY; if(!key||!tx.length) return fallback();
 const prompt='Classify each transaction into a sensible Indian expense category. Return ONLY JSON {"classifications":[{"id":"","category":"","confidence":"high|medium|low"}],"newCategories":[]}. Transactions: '+JSON.stringify(tx).slice(0,12000);
 for(const m of ['gemini-2.5-flash-lite','gemini-2.5-flash']){
  const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${key}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json'}})});
  if(r.ok){const d:any=await r.json();try{const j=JSON.parse(d.candidates?.[0]?.content?.parts?.[0]?.text||'{}');return Response.json({classifications:j.classifications||[],newCategories:j.newCategories||[]})}catch{return fallback()}}
 }
 return fallback();
}
