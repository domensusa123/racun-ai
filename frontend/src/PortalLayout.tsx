import type {ReactNode} from "react"
import {btnS} from "./uiStyles"

export function Wordmark(){
  return <strong className="whitespace-nowrap text-2xl font-bold tracking-tight text-[#102c49]">Račun <span className="text-teal-700">AI</span></strong>
}

export function PortalHeader({nav,identity,security,logout,busy}:{
  nav:ReactNode;identity?:string;security:()=>void;logout:()=>void;busy?:boolean
}){
  return <header className="portal-head">
    <div className="portal-width flex flex-wrap items-center justify-between gap-3">
      <Wordmark/>
      <nav aria-label="Glavna navigacija">{nav}</nav>
      <div className="flex items-center gap-2">
        {identity&&<span className="hidden max-w-36 truncate text-sm font-semibold xl:block">{identity}</span>}
        <button className={btnS} onClick={security}>Varnost<span className="hidden sm:inline">računa</span></button>
        <button className={btnS} disabled={busy} onClick={logout}>Odjava</button>
      </div>
    </div>
  </header>
}

export function Summary({label,title,action,stats,onStatClick}:{
  label:string;title:string;action?:ReactNode;stats:[string, number][];onStatClick?:(label:string)=>void
}){
  return <section className="portal-summary">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-lime-300 text-xs tracking-widest font-bold uppercase">{label}</p>
        <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight break-words">{title}</h1>
      </div>
      {action}
    </div>
    <dl>{stats.map(([name,value])=><div key={name}>
      {onStatClick?<><dt className="sr-only">{name}</dt><dd><button type="button" className="w-full text-left rounded-md hover:bg-white/10 focus-visible:outline focus-visible:outline-white" onClick={()=>onStatClick(name)}><span className="block text-sm">{name}</span><strong className="block text-2xl">{value.toLocaleString("sl-SI")} <span className="text-xs">→</span></strong></button></dd></>:<><dt>{name}</dt><dd>{value.toLocaleString("sl-SI")}</dd></>}
    </div>)}</dl>
  </section>
}

export function UploadMark(){
  return <svg aria-hidden="true" className="mx-auto" width="56" height="56" viewBox="0 0 56 56" fill="none">
    <rect x="3" y="3" width="50" height="50" rx="16" fill="#d9f4ed"/>
    <path d="M17 33v5h22v-5M28 32V16m-7 7 7-7 7 7" stroke="#0f766e" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
}
