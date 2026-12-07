import { useState, useRef, useEffect } from "react";

type Props={ disabled:boolean; onPDF:(pdf:File)=>void };
const PAGE_LIMIT=30;
const MAX_INPUT_BYTES=80*1024*1024;
const MAX_OUTPUT_BYTES=50*1024*1024;

async function pageJpeg(file:File):Promise<{bytes:Uint8Array;width:number;height:number}>{
  // Browser image decoder applies supported EXIF orientation. No original file is modified.
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();
    img.src=url;
    await img.decode();
    if(!img.naturalWidth||!img.naturalHeight)throw Error("Slike ni mogoče prebrati.");
    const scale=Math.min(1,2400/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    const ctx=canvas.getContext("2d");
    if(!ctx)throw Error("Priprava slike ni uspela.");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    const jpeg=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Priprava JPEG ni uspela.")),"image/jpeg",.9));
    const result={bytes:new Uint8Array(await jpeg.arrayBuffer()),width:canvas.width,height:canvas.height};
    canvas.width=0;canvas.height=0;
    return result;
  }finally{URL.revokeObjectURL(url);}
}

export default function MultiPageScan({disabled,onPDF}:Props){
  const [open,setOpen]=useState(false);
  const [pages,setPages]=useState<File[]>([]);
  const [busy,setBusy]=useState(false);
  const [msg,setMsg]=useState("");
  const active=useRef(true);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  const button="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm disabled:opacity-50";
  function add(files:FileList|null){
    if(!files||!files.length)return;
    const items=Array.from(files);
    if(items.some(f=>!f.type.startsWith("image/"))){setMsg("Izberi samo fotografije.");return;}
    if(pages.length+items.length>PAGE_LIMIT||[...pages,...items].reduce((n,f)=>n+f.size,0)>MAX_INPUT_BYTES){setMsg("Največ 30 strani in 80 MB fotografij.");return;}
    setPages([...pages,...items]);setMsg("");
  }
  function move(i:number,delta:number){
    const j=i+delta;if(j<0||j>=pages.length)return;
    setPages(old=>{const next=[...old];[next[i],next[j]]=[next[j],next[i]];return next;});
  }
  async function create(){
    if(!pages.length||busy||disabled)return;
    setBusy(true);setMsg("");
    try{
      const { PDFDocument }=await import("pdf-lib");
      const pdf=await PDFDocument.create();
      for(const f of pages){
        const image=await pageJpeg(f);
        const embedded=await pdf.embedJpg(image.bytes);
        const portrait=image.height>=image.width;
        const w=portrait?595.28:841.89,h=portrait?841.89:595.28;
        const p=pdf.addPage([w,h]);
        const ratio=Math.min((w-24)/image.width,(h-24)/image.height);
        const iw=image.width*ratio,ih=image.height*ratio;
        p.drawImage(embedded,{x:(w-iw)/2,y:(h-ih)/2,width:iw,height:ih});
      }
      const bytes=await pdf.save();
      if(bytes.byteLength>MAX_OUTPUT_BYTES)throw Error("PDF je večji od 50 MB. Razdeli sken.");
      const copy=new Uint8Array(bytes.byteLength);copy.set(bytes);
      const name="sken_"+new Date().toISOString().replace(/[:.]/g,"-")+".pdf";
      const file=new File([copy.buffer],name,{type:"application/pdf"});
      if(active.current){onPDF(file);setPages([]);setOpen(false);}
    }catch(error){setMsg(error instanceof Error?error.message:"Izdelava PDF ni uspela.");}
    finally{setBusy(false);}
  }
  return <div className="mt-4">
    <button type="button" className={button} disabled={disabled||busy} onClick={()=>setOpen(!open)}>{open?"Zapri večstranski sken":"Večstranski sken v en PDF"}</button>
    {open&&<div className="mt-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-left space-y-3">
      <p className="text-sm">Fotografiraj posamezne strani istega računa. Vrstni red lahko popraviš, nato jih združi v en PDF. Samodejni obrez ni vključen.</p>
      <div className="flex flex-wrap gap-2">
        <label className={button}>Dodaj fotografijo<input type="file" accept="image/*" capture="environment" hidden disabled={disabled||busy} onChange={e=>{add(e.currentTarget.files);e.currentTarget.value="";}}/></label>
        <label className={button}>Izberi več slik<input type="file" accept="image/*" multiple hidden disabled={disabled||busy} onChange={e=>{add(e.currentTarget.files);e.currentTarget.value="";}}/></label>
      </div>
      {pages.map((f,i)=><div key={i} className="flex flex-wrap gap-1 items-center text-sm border-b pb-2">
        <span className="flex-1 break-all">{i+1}. {f.name}</span>
        <button type="button" aria-label="Premakni stran višje" className={button} disabled={busy||i===0} onClick={()=>move(i,-1)}>↑</button>
        <button type="button" aria-label="Premakni stran nižje" className={button} disabled={busy||i===pages.length-1} onClick={()=>move(i,1)}>↓</button>
        <button type="button" className={button} disabled={busy} onClick={()=>setPages(old=>old.filter((_,n)=>n!==i))}>Odstrani</button>
      </div>)}
      <button type="button" className="rounded-lg bg-[#102c49] text-white px-4 py-3 disabled:opacity-50" disabled={disabled||busy||!pages.length} onClick={create}>{busy?"Sestavljam PDF…":`Združi in naloži (${pages.length} strani)`}</button>
      {msg&&<p role="status" className="text-sm text-red-600">{msg}</p>}
    </div>}
  </div>;
}
