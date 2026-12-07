"use strict";
const $=id=>document.getElementById(id);
let token="",generation=0,uploading=false;
const msg=s=>{$("msg").textContent=s};
const statuses={ocr_caka:"Sprejet – čaka na branje",obdelava:"V obdelavi",pregled:"Pri računovodji",potrjen:"Pregledan",ocr_napaka:"Potreben ponovni pregled",arhiviran:"Arhiviran"};
async function api(path,options={}){
  const r=await fetch(path,{...options,cache:"no-store",headers:{...(options.headers||{}),...(token?{Authorization:"Bearer "+token}:{})}});
  if(!r.ok){const j=await r.json().catch(()=>({}));if(r.status===401&&token)logout();throw Error(typeof j.detail==="string"?j.detail:"Zahteva ni uspela.");}
  return r.json();
}
function logout(){generation++;token="";$("work").hidden=true;$("login").hidden=false;$("rows").replaceChildren();$("company").textContent="";$("pw").value="";$("files").value="";$("camera").value="";uploading=false;$("submit").disabled=false;msg("");}
async function refresh(){const g=generation;const d=await api("/api/portal");if(g!==generation||!token)return;$("company").textContent=d.company;const rows=$("rows");rows.replaceChildren();for(const x of d.documents){const li=document.createElement("li");const title=document.createElement("strong");title.textContent=x.filename;const p=document.createElement("p");p.className="muted";p.textContent=(statuses[x.status]||"V pregledu")+" · "+new Date(x.created+"Z").toLocaleString("sl-SI");li.append(title,p);rows.append(li);}if(!d.documents.length)rows.textContent="Ni oddanih dokumentov.";}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();const button=e.currentTarget.querySelector("button");button.disabled=true;msg("");try{const d=await api("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:$("email").value,password:$("pw").value})});$("pw").value="";if(d.role!=="stranka")throw Error("Uporabi prijavo za zaposlene.");token=d.token;generation++;await refresh();$("login").hidden=true;$("work").hidden=false;}catch(e){token="";msg(e.message);}finally{button.disabled=false;}});
$("uploadForm").addEventListener("submit",async e=>{e.preventDefault();if(uploading||!token)return;const files=[...$("files").files,...$("camera").files];if(!files.length||files.length>10){msg("Izberi od 1 do 10 dokumentov.");return;}const g=generation;uploading=true;$("submit").disabled=true;const errors=[];let done=0;try{for(const f of files){if(g!==generation)return;msg("Oddajam "+(done+errors.length+1)+" / "+files.length);const body=new FormData();body.append("files",f);try{const [r]=await api("/api/portal/upload",{method:"POST",body});if(r.error)errors.push(f.name+": "+r.error);else done++;}catch(e){errors.push(f.name+": "+e.message);}}if(g!==generation)return;$("files").value="";$("camera").value="";msg("Sprejetih: "+done+(errors.length?"\n"+errors.join("\n"):""));await refresh();}finally{if(g===generation){uploading=false;$("submit").disabled=false;}}});
$("refresh").addEventListener("click",()=>refresh().catch(e=>msg(e.message)));$("logout").addEventListener("click",logout);
setInterval(()=>{if(token&&!uploading&&document.visibilityState==="visible")refresh().catch(()=>{});},15000);
