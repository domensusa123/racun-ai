"use strict";
const $=id=>document.getElementById(id);
let token="",generation=0,uploading=false,stopDocuments=null;
const msg=s=>{$("msg").textContent=s};
const statuses={ocr_caka:"Sprejet – čaka na branje",obdelava:"V obdelavi",pregled:"Pri računovodji",potrjen:"Pregledan",ocr_napaka:"Potreben ponovni pregled",arhiviran:"Arhiviran"};
async function api(path,options={}){
  const r=await fetch(path,{...options,cache:"no-store",headers:{...(options.headers||{}),...(token?{Authorization:"Bearer "+token}:{})}});
  if(!r.ok){const j=await r.json().catch(()=>({}));if(r.status===401&&token)logout();throw Error(typeof j.detail==="string"?j.detail:"Zahteva ni uspela.");}
  return r.json();
}
function logout(){stopDocuments?.();stopDocuments=null;generation++;token="";$("work").hidden=true;$("login").hidden=false;$("rows").replaceChildren();$("company").textContent="";$("pw").value="";$("loginOtp").value="";$("securityPassword").value="";$("securityOtp").value="";$("setupKey").hidden=true;$("setupKey").textContent="";$("recoveryCodes").hidden=true;$("recoveryCodes").replaceChildren();$("files").value="";$("camera").value="";uploading=false;$("submit").disabled=false;msg("");}
async function refresh(){const g=generation;const d=await api("/api/portal");if(g!==generation||!token)return;$("company").textContent=d.company;const rows=$("rows");rows.replaceChildren();for(const x of d.documents){const li=document.createElement("li");const title=document.createElement("strong");title.textContent=x.filename;const p=document.createElement("p");p.className="muted";p.textContent=(statuses[x.status]||"V pregledu")+" · "+new Date(x.created+"Z").toLocaleString("sl-SI");li.append(title,p);rows.append(li);}if(!d.documents.length)rows.textContent="Ni oddanih dokumentov.";}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();const button=e.currentTarget.querySelector("button");button.disabled=true;msg("");try{const d=await api("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:$("email").value,password:$("pw").value,otp:$("loginOtp").value})});$("pw").value="";$("loginOtp").value="";if(d.role!=="stranka")throw Error("Uporabi prijavo za zaposlene.");token=d.token;generation++;await refresh();$("login").hidden=true;$("work").hidden=false;stopDocuments?.();stopDocuments=window.RacunDocuments.mount($("documentWorkspace"),{token:()=>token,onUnauthorized:logout});securityStatus().catch(e=>msg(e.message));}catch(e){token="";msg(e.message);}finally{button.disabled=false;}});
$("uploadForm").addEventListener("submit",async e=>{e.preventDefault();if(uploading||!token)return;const files=[...$("files").files,...$("camera").files];if(!files.length||files.length>10){msg("Izberi od 1 do 10 dokumentov.");return;}const g=generation;uploading=true;$("submit").disabled=true;const errors=[];let done=0;try{for(const f of files){if(g!==generation)return;msg("Oddajam "+(done+errors.length+1)+" / "+files.length);const body=new FormData();body.append("files",f);try{const [r]=await api("/api/portal/upload",{method:"POST",body});if(r.error)errors.push(f.name+": "+r.error);else done++;}catch(e){errors.push(f.name+": "+e.message);}}if(g!==generation)return;$("files").value="";$("camera").value="";msg("Sprejetih: "+done+(errors.length?"\n"+errors.join("\n"):""));await refresh();}catch(e){if(g===generation)msg(e.message);}finally{if(g===generation){uploading=false;$("submit").disabled=false;}}});
$("refresh").addEventListener("click",()=>refresh().catch(e=>msg(e.message)));$("logout").addEventListener("click",logout);
setInterval(()=>{if(token&&!uploading&&document.visibilityState==="visible")refresh().catch(()=>{});},15000);

async function securityStatus(){
 const g=generation;const d=await api("/api/security");if(g!==generation)return;
 $("securityState").textContent=d.enabled?"2FA je vključena. Preostale obnovitvene kode: "+d.recovery_remaining:"2FA ni vključena.";
 $("setup2fa").hidden=d.enabled;$("disable2fa").hidden=!d.enabled;$("enable2fa").hidden=true;
}
let securityBusy=false;
async function securityAction(path){
 if(securityBusy||!token)return;
 if(path==="disable"&&!confirm("Izključiš dvofaktorsko prijavo?"))return;
 if(path==="logout-all"&&!confirm("Odjavi vse naprave?"))return;
 if(!$("securityPassword").value){msg("Vnesi trenutno geslo.");return;}
 securityBusy=true;const g=generation;
 try{
 const d=await api("/api/security/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:$("securityPassword").value,otp:$("securityOtp").value})});
 if(g!==generation)return;
 if(path==="setup"){$("setupKey").hidden=false;$("setupKey").textContent="V avtentikatorju ročno dodaj časovno osnovan 6-mestni račun (30 s). Ključ: "+d.secret;$("enable2fa").hidden=false;msg("Ključ velja 10 minut.");return;}
 if(path==="logout-all"){logout();return;}
 token=d.token;$("setupKey").hidden=true;$("setupKey").textContent="";$("securityPassword").value="";$("securityOtp").value="";
 const recovery=$("recoveryCodes");recovery.replaceChildren();recovery.hidden=true;
 if(d.recovery_codes){recovery.hidden=false;const p=document.createElement("p");p.textContent="Shrani obnovitvene kode na varno; vsaka velja enkrat.";recovery.append(p);for(const code of d.recovery_codes){const item=document.createElement("p");item.textContent=code;recovery.append(item);}const button=document.createElement("button");button.textContent="Kode sem shranil";button.onclick=()=>{recovery.replaceChildren();recovery.hidden=true;};recovery.append(button);}
 await securityStatus();msg("Varnostne nastavitve shranjene.");
 }catch(e){if(g===generation)msg(e.message);}finally{securityBusy=false;}
}
for(const [id,path] of [["setup2fa","setup"],["enable2fa","enable"],["disable2fa","disable"],["logoutAll","logout-all"]])$(id).addEventListener("click",()=>securityAction(path));
