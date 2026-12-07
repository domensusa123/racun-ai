import { useEffect,useRef,useState } from "react";
type Props={token:string;initialCompany?:string;onUnauthorized:()=>void};
let loading:Promise<any>|null=null;
function loadBrowser(){
 if((window as any).RacunDocuments)return Promise.resolve((window as any).RacunDocuments);
 if(!loading)loading=new Promise((resolve,reject)=>{
  if(!document.getElementById("rd-style")){const link=document.createElement("link");link.id="rd-style";link.rel="stylesheet";link.href="/document-browser.css";document.head.append(link);}
  const script=document.createElement("script");script.src="/document-browser.js";script.onload=()=>resolve((window as any).RacunDocuments);script.onerror=()=>{script.remove();loading=null;reject(Error("Nalaganje dokumentnega sistema ni uspelo."));};document.head.append(script);
 });return loading;
}
export default function DocumentBrowser({token,initialCompany,onUnauthorized}:Props){
 const ref=useRef<HTMLDivElement>(null),[error,setError]=useState("");const cb=useRef(onUnauthorized);cb.current=onUnauthorized;
 useEffect(()=>{let active=true,stop:(()=>void)|undefined;setError("");loadBrowser().then(api=>{if(active&&ref.current)stop=api.mount(ref.current,{token:()=>active?token:"",initialCompany,onUnauthorized:()=>cb.current()});}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;stop?.();};},[token,initialCompany]);
 return <section className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-6">{error&&<p role="alert">{error}</p>}<div ref={ref}/></section>;
}