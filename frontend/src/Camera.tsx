import {useEffect,useState} from "react"
import {btnP,btnS} from "./uiStyles"

export function Camera({token,submit,disabled}:{token:string;submit:(file:File)=>void;disabled:boolean}){
  const [original,set]=useState<File>(),[scan,preview]=useState<File>(),[pending,wait]=useState(false)
  const [url,display]=useState("")
  useEffect(()=>{
    const file=scan||original
    if(!file)return
    const src=URL.createObjectURL(file)
    display(src)
    return ()=>URL.revokeObjectURL(src)
  },[scan,original])
  const close=()=>{set(undefined);preview(undefined);display("")}
  return <div className="text-center space-y-3">
    <label className={btnS}>Fotografiraj dokument<input hidden type="file" accept="image/*" capture="environment" disabled={disabled||pending} onChange={async e=>{
      const f=e.target.files?.[0];e.target.value=""
      if(!f)return
      if(f.size>50*1024*1024){alert("Največ 50 MB.");return}
      set(f);preview(undefined);wait(true)
      const form=new FormData();form.append("file",f)
      try{
        const r=await fetch("/api/scan/photo",{method:"POST",headers:{Authorization:"Bearer "+token},body:form})
        if(r.ok)preview(new File([await r.blob()],"sken-"+Date.now()+".jpg",{type:"image/jpeg"}))
      }catch{preview(undefined)}finally{wait(false)}
    }}/></label>
    {original&&<div className="space-y-2">
      {url&&<img src={url} alt="Predogled fotografije" className="max-h-80 mx-auto"/>}
      <p className="text-sm">{pending?"Pripravljam predogled …":scan?"Preverite robove, čitljivost in vse zneske.":"Samodejna obdelava ni uspela. Na voljo je original."}</p>
      <div className="flex flex-wrap gap-2 justify-center">
        {scan&&<button disabled={disabled} className={btnP} onClick={()=>{submit(scan);close()}}>Oddaj sken</button>}
        <button disabled={disabled||pending} className={btnS} onClick={()=>{submit(original);close()}}>Oddaj original</button>
        <button disabled={pending} className={btnS} onClick={close}>Prekliči</button>
      </div>
    </div>}
  </div>
}
