export async function onRequestPost({request,env}:any){
 const key=env.GEMINI_API_KEY; if(!key) return Response.json({error:"AI not configured"},{status:503});
 const {prompt}=await request.json(); if(!prompt||prompt.length>4000) return Response.json({error:"bad prompt"},{status:400});
 for(const m of ["gemini-2.5-flash-lite","gemini-2.5-flash"]){
  const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${key}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contents:[{parts:[{text:prompt}]}]})});
  if(r.ok){const d:any=await r.json();return Response.json({text:d.candidates?.[0]?.content?.parts?.[0]?.text||""})}
 }
 return Response.json({error:"AI quota, try later"},{status:429});
}
