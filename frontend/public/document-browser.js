(function(){
"use strict";
function mount(root,opts){
 let dead=false,busy=false,state=null,ws=null,cid=null,fid=null,after=0,selected=new Set(),notice="";
 const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n;};
 const btn=(txt,fn,disabled=false)=>{const n=el("button",txt,"rd-button");n.type="button";n.disabled=busy||disabled;n.onclick=fn;return n;};
 async function req(path,options={},blob=false){
  const t=opts.token();if(dead||!t)throw Error("Prijava je potekla.");
  const r=await fetch(path,{...options,cache:"no-store",headers:{...(options.headers||{}),Authorization:"Bearer "+t}});
  if(dead||opts.token()!==t)throw Error("Prijava se je spremenila.");
  if(!r.ok){const j=await r.json().catch(()=>({}));if(r.status===401)opts.onUnauthorized?.();throw Error(typeof j.detail==="string"?j.detail:"Zahteva ni uspela.");}
  const d=await (blob?r.blob():r.json());if(dead||opts.token()!==t)throw Error("Prijava se je spremenila.");return d;
 }
 const path=()=>"/api/document-workspace/"+cid;
 const json=b=>({method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)});
 async function load(){if(cid==null){state=null;return;}state=await req(path()+"?"+new URLSearchParams({...(fid==null?{}:{folder_id:String(fid)}),after:String(after)}));}
 async function run(fn){if(dead||busy)return;busy=true;notice="";render();try{await fn();}catch(e){if(!dead)notice=e.message||"Napaka.";}finally{busy=false;if(!dead)render();}}
 function nav(id){run(async()=>{fid=id;after=0;selected.clear();state=null;await load();});}
 function download(blob,name){if(dead)return;const url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
 function choose(files){const entries=Array.from(files||[]);if(!entries.length)return;run(async()=>{let accepted=0,errors=[];for(const f of entries){if(dead)break;const body=new FormData();body.append("files",f);if(fid!=null)body.append("folder_id",String(fid));try{const [r]=await req(path()+"/upload",{method:"POST",body});if(r.error)errors.push(f.name+": "+r.error);else accepted++;}catch(e){errors.push(f.name+": "+e.message);}}if(dead)return;await load();notice="Oddanih dokumentov: "+accepted+(errors.length?"\n"+errors.join("\n"):"");});}
 function render(){
  if(dead)return;root.replaceChildren();root.classList.add("rd-browser");root.append(el("h2","Dokumenti strank","rd-title"));
  if(!ws){root.append(el("p",notice||"Nalaganje…"));if(!busy)root.append(btn("Poskusi znova",start));return;}
  if(!ws.companies.length){root.append(el("p","Ni dodeljenih podjetij. Administrator mora dodati poslovno stranko."));return;}
  if(!ws.portal){const label=el("label","Poslovna stranka"),sel=el("select");sel.disabled=busy;for(const c of ws.companies){const o=el("option",c.name);o.value=String(c.id);o.selected=c.id===cid;sel.append(o);}sel.onchange=()=>run(async()=>{cid=Number(sel.value);fid=null;after=0;selected.clear();state=null;await load();});label.append(sel);root.append(label);}
  const trail=el("div",null,"rd-toolbar");trail.append(btn("⌂ "+(ws.companies.find(c=>c.id===cid)?.name||"Podjetje"),()=>nav(null)));for(const f of state?.trail||[])trail.append(el("span","/"),btn(f.name,()=>nav(f.id)));trail.append(btn("Osveži",()=>run(load)));root.append(trail);
  if(ws.can_upload){
   const form=el("form",null,"rd-toolbar"),input=el("input");input.placeholder="Ime nove podmape";input.maxLength=120;input.required=true;input.disabled=busy;
   const submit=btn("Nova mapa",()=>{});submit.type="submit";form.append(input,submit);form.onsubmit=e=>{e.preventDefault();const name=input.value.trim();if(name)run(async()=>{await req(path()+"/folders",json({name,parent_id:fid}));await load();notice="Mapa ustvarjena.";});};root.append(form);
   const drop=el("div","Povleci dokumente sem ali izberi datoteke","rd-drop"),upload=el("input");upload.type="file";upload.multiple=true;upload.disabled=busy;upload.accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.tif,.tiff,.xml,.csv,.txt,.xlsx,.xls,.docx,.doc,.ods,.odt";upload.onchange=()=>choose(upload.files);drop.append(upload);drop.ondragover=e=>e.preventDefault();drop.ondrop=e=>{e.preventDefault();if(!busy)choose(e.dataTransfer.files);};root.append(drop);
   root.append(el("p","Originali do 50 MB. Brez samodejnega branja z AI.","rd-muted"));
  }
  if(notice){const p=el("p",notice,"rd-notice");p.setAttribute("role","status");root.append(p);}if(!state)return;
  const folders=el("div",null,"rd-toolbar");for(const f of state.folders)folders.append(btn("📁 "+f.name,()=>nav(f.id)));root.append(folders);
  const docs=state.documents,actions=el("div",null,"rd-toolbar");
  actions.append(btn(selected.size===docs.length&&docs.length?"Odstrani izbor":"Izberi vse na strani",()=>{selected=selected.size===docs.length?new Set():new Set(docs.map(x=>x.id));render();},!docs.length));
  actions.append(btn("Prenesi ZIP ("+selected.size+")",()=>run(async()=>download(await req(path()+"/zip",json({ids:[...selected]}),true),"dokumenti.zip")),!selected.size||selected.size>100));
  if(ws.can_mark)actions.append(btn("Označi kot preneseno v Minimax",()=>{if(confirm("Potrjuješ ročni prenos izbranih dokumentov v Minimax?"))run(async()=>{const r=await req(path()+"/mark",json({ids:[...selected]}));selected.clear();await load();notice="Označenih dokumentov: "+r.marked;});},!selected.size||selected.size>100));root.append(actions);
  for(const d of docs){const row=el("div",null,"rd-row"),check=el("input");check.type="checkbox";check.checked=selected.has(d.id);check.disabled=busy;check.setAttribute("aria-label","Izberi "+d.filename);check.onchange=()=>{check.checked?selected.add(d.id):selected.delete(d.id);render();};const info=el("div",null,"rd-info");info.append(el("strong",d.filename),el("small",(d.size/1024).toFixed(1)+" KB · "+new Date(d.created).toLocaleString("sl-SI")+" · "+(d.transferred?"Ročno prenesen":"Oddan")));row.append(check,info,btn("Prenesi",()=>run(async()=>download(await req(path()+"/files/"+d.id,{},true),d.filename))));root.append(row);}
  if(!docs.length)root.append(el("p","V tej mapi ni dokumentov.","rd-muted"));
  if(after>0||state.next){const p=el("div",null,"rd-toolbar");if(after>0)p.append(btn("Prva stran",()=>run(async()=>{after=0;selected.clear();await load();})));if(state.next)p.append(btn("Naslednja stran",()=>run(async()=>{after=state.next;selected.clear();await load();})));root.append(p);}
  if(!ws.portal)root.append(el("p","Prenesi originale, ZIP razširi in datoteke iz Raziskovalca povleci v Minimax. Oznaka prenosa ni potrditev knjiženja.","rd-muted"));
 }
 function start(){return run(async()=>{ws=await req("/api/document-workspace");cid=ws.companies.find(x=>x.id===Number(opts.initialCompany))?.id??ws.companies[0]?.id??null;await load();});}
 start();return()=>{dead=true;root.replaceChildren();};
}
window.RacunDocuments={mount};
})();