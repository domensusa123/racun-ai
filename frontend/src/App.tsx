import {Work} from "./Work"
import {Landing,Inbox,PlanInquiries,SubscriptionSettings,Support} from "./SaaS"
import AccountSecurity from "./AccountSecurity";
import { inp, btnP, btnS, card } from "./uiStyles";
import { useCallback, useEffect, useState, useRef } from "react";
import {Wordmark,PortalHeader,Summary,UploadMark} from "./PortalLayout"
import MultiPageScan from "./MultiPageScan";

const MAX_BATCH = 50;
type UploadItem = {
  file: File;
  client: string;
  state: "waiting" | "reading" | "done" | "failed";
  error?: string;
  saved?: Inv;
};

type Inv = { id: number; revision: number; client_id: number | null; user_id: number; user_name?: string; reviewer?: string; created: string; mime: string; filename: string; status: string; stanje: string; vrsta: string; data: any; warnings: string[]; napaka?: string | null; minimax_id?: string | null; suggested_client?: {id:number;name:string;tax:string;kind:string}|null };

const ICON: Record<string, string> = {
  upload: "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M12 12v9m4-4-4-4-4 4",
  camera: "M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8",
  check: "M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4 12 14.01l-3-3",
  alert: "M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01",
  download: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
  trash: "M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  link: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71",
  chart: "M3 3v18h18M7 15l4-4 4 4 5-6",
  refresh: "M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5",
  x: "M18 6 6 18M6 6l12 12",
  save: "M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8",
  send: "m22 2-7 20-4-9-9-4zM22 2 11 13",
};
const Ico = ({ n, c = "w-5 h-5" }: { n: string; c?: string }) => (
  <svg className={c} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[n]} /></svg>
);

const FIELDS: [string, string][] = [
  ["dobavitelj.naziv", "Dobavitelj"], ["dobavitelj.davcna_stevilka", "Davčna številka"], ["dobavitelj.iban", "IBAN"],
  ["stevilka_racuna", "Številka računa"], ["datum_racuna", "Datum računa"], ["datum_storitve", "Datum storitve"],
  ["datum_zapadlosti", "Zapadlost"], ["datum_dobave", "Datum dobave"], ["datum_prejema", "Datum prejema"],
  ["dobavitelj.naslov", "Naslov dobavitelja"], ["dobavitelj.posta", "Pošta"], ["dobavitelj.kraj", "Kraj"], ["dobavitelj.drzava", "Država"], ["dobavitelj.id_ddv", "ID za DDV"], ["dobavitelj.maticna_stevilka", "Matična številka"], ["dobavitelj.bic", "BIC/SWIFT"],
  ["kupec.naziv", "Kupec"], ["kupec.davcna_stevilka", "Davčna številka kupca"], ["kupec.maticna_stevilka", "Matična številka kupca"], ["kupec.naslov", "Naslov kupca"], ["kupec.posta", "Pošta kupca"], ["kupec.kraj", "Kraj kupca"], ["kupec.drzava", "Država kupca"], ["kupec.id_ddv", "ID za DDV kupca"], ["valuta", "Valuta"], ["nacin_placila", "Način plačila"], ["sklic", "Sklic"], ["popust", "Popust"], ["stroski", "Dodatni stroški"], ["oprostitev_ddv", "Oprostitev DDV"],
];
const AMOUNTS: [string, string][] = [["skupaj_neto", "Neto"], ["skupaj_ddv", "DDV"], ["skupaj_bruto", "Skupaj"]];
const CHIP: Record<string, [string, string]> = {
  "Čaka na pregled": ["bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20", "bg-amber-500"],
  "Pripravljen za prenos": ["bg-teal-50 text-teal-700 ring-teal-600/20 dark:bg-teal-500/10 dark:text-teal-300 dark:ring-teal-400/20", "bg-teal-500"],
  "Osnutek v Minimaxu": ["bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20", "bg-emerald-500"],
  "Napaka": ["bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-400/20", "bg-red-500"],
};
const get = (o: any, p: string) => p.split(".").reduce((a, k) => a?.[k], o) ?? "";
const set = (o: any, p: string, v: string) => {
  const c = structuredClone(o ?? {}); const ks = p.split("."); let t = c;
  ks.slice(0, -1).forEach(k => (t = t[k] ??= {})); t[ks[ks.length - 1]] = v === "" ? null : v; return c;
};
const eur = (v: any) => { const n = Number(String(v).replace(",", ".")); return v === "" || v == null || isNaN(n) ? "—" : n.toLocaleString("sl-SI", { style: "currency", currency: "EUR" }); };
const ini = (s: string) => (String(s || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("") || "?").toUpperCase();

const lbl = "block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5";

const Chip = ({ s }: { s: string }) => {
  const [c, d] = CHIP[s] || ["", "bg-slate-400"];
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap ${c}`}><span className={`h-1.5 w-1.5 rounded-full ${d}`} />{s}</span>;
};
const Logo = Wordmark
const Footer = () => (
  <footer className="py-6 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400"><Support/>Program je v lasti družbe Računovodski servis Domen © 2026</footer>
);
const Banner = ({ msg, onClose }: { msg: string; onClose: () => void }) => {
  const ok = msg.startsWith("✔");
  return (
    <div className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${ok ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200" : "border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200"}`}>
      <Ico n={ok ? "check" : "alert"} c="w-5 h-5 mt-0.5 shrink-0" />
      <div className="flex-1 whitespace-pre-line">{ok ? msg.slice(1).trim() : msg}</div>
      <button onClick={onClose} aria-label="Zapri" className="opacity-60 hover:opacity-100"><Ico n="x" c="w-4 h-4" /></button>
    </div>);
};

const statementFields = [
  ["stevilka","Številka izpiska"],["iban","IBAN"],["valuta","Valuta"],
  ["datum","Datum izpiska"],["od","Obdobje od"],["do","Obdobje do"],
  ["zacetno_stanje","Začetno stanje"],["koncno_stanje","Končno stanje"],
  ["stevilo_transakcij","Število transakcij na izvirniku"],
];
const transactionFields = [
  ["datum","Datum knjiženja"],["datum_valute","Datum valute"],["opis","Opis"],["sklic","Sklic"],["znesek","Znesek (+ priliv, − odliv)"],
];

const processingLabels = [
  ["processed","Obdelani računi"],["today","Danes"],["week","Ta teden"],["month","Ta mesec"],
  ["year","Letos"],["total","Naloženi dokumenti"],["waiting","Čakajo na OCR"],
  ["review","Za pregled"],["confirmed","Potrjeni računi"],["failed","Napaka OCR"],["archived","Arhivirani"],
];

function ProcessingOverview({clients,team,load}:{clients:any[];team:any[];load:(query:string)=>Promise<any>}) {
  const [company,setCompany]=useState("");
  const [user,setUser]=useState("");
  const [stats,setStats]=useState<any>(null);
  const [error,setError]=useState("");
  useEffect(()=>{
    let active=true;
    const params=new URLSearchParams();
    if(company)params.set("client_id",company);
    if(user)params.set("user_id",user);
    const refresh=()=>load(params.toString()).then(row=>{if(active){setStats(row);setError("");}})
      .catch(()=>{if(active)setError("Stanja ni mogoče naložiti.");});
    setStats(null);setError("");void refresh();
    const timer=window.setInterval(refresh,30000);
    return ()=>{active=false;window.clearInterval(timer);};
  },[company,user,load]);
  return <section className={`${card} space-y-4 p-5`}>
    <h2 className="font-semibold">Stanje dokumentov</h2>
    <div className="flex flex-wrap gap-3">
      <label className="text-sm">Podjetje<select className={inp} value={company} onChange={e=>setCompany(e.target.value)}>
        <option value="">Vsa podjetja</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
      </select></label>
      <label className="text-sm">Naložil<select className={inp} value={user} onChange={e=>setUser(e.target.value)}>
        <option value="">Vsi uporabniki</option>{team.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}
      </select></label>
    </div>
    {error&&<p role="alert">{error}</p>}
    {stats?<><dl className="grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-6">
      {processingLabels.map(([key,label])=><div key={key} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
        <dt className="text-xs text-slate-500">{label}</dt><dd className="text-xl font-semibold tabular-nums">{stats[key]}</dd>
      </div>)}
    </dl><p className="text-sm text-slate-500">Zadnja aktivnost {stats.last_activity?new Date(stats.last_activity).toLocaleString("sl-SI",{timeZone:"Europe/Ljubljana"}):"—"}</p></>:!error&&<p role="status">Pridobivam stanje …</p>}
  </section>;
}

function StatementEditor({value,disabled,onChange}:{value:any;disabled:boolean;onChange:(value:any)=>void}) {
  const statement=value || {};
  const rows=Array.isArray(statement.transakcije)?statement.transakcije:[];
  return <section className="space-y-3">
    <h3 className="font-semibold">Podatki izpiska</h3>
    <div className="grid gap-3 sm:grid-cols-3">
      {statementFields.map(([key,label])=><label className="text-sm" key={key}>{label}
        <input className={inp} disabled={disabled} value={statement[key]??""}
          inputMode={key==="stevilo_transakcij"?"numeric":undefined}
          onChange={e=>{const val=e.target.value;onChange({...statement,transakcije:rows,
            [key]:key==="stevilo_transakcij"&&/^\d+$/.test(val)?Number(val):val});}}/>
      </label>)}
    </div>
    {rows.map((row:any,index:number)=><fieldset className="grid gap-2 rounded-lg border p-3 sm:grid-cols-3" key={index}>
      <legend className="px-1 text-sm">Transakcija {index+1}</legend>
      {transactionFields.map(([key,label])=><label className="text-sm" key={key}>{label}
        <input className={inp} value={row?.[key]??""} disabled={disabled} onChange={e=>onChange({...statement,
          transakcije:rows.map((item:any,n:number)=>n===index?{...item,[key]:e.target.value}:item)})}/>
      </label>)}
      {!disabled&&<button className={btnS} onClick={()=>onChange({...statement,transakcije:rows.filter((_:any,n:number)=>n!==index)})}>Odstrani transakcijo</button>}
    </fieldset>)}
    {!disabled&&<button className={btnS} onClick={()=>onChange({...statement,transakcije:[...rows,{}]})}>Dodaj transakcijo</button>}
  </section>;
}

export default function App() {
  const [tok, setTok] = useState(localStorage.getItem("tok"));
  const [tab, setTab] = useState<"racuni" | "minimax" | "dashboard" | "clients" | "employees">("dashboard");
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [downloading, setDownloading] = useState(false);
  const [exportResult, setExportResult] = useState<{id: number | null; href?: string; filename?: string; message?: string; error?: boolean} | null>(null);
  const exportUrl = exportResult?.href;
  useEffect(() => () => { if (exportUrl) URL.revokeObjectURL(exportUrl); }, [exportUrl]);
  const [page,setPage]=useState(0), [order,setOrder]=useState("latest");
  const [bulkKind, setBulkKind] = useState("");
  const [list, setList] = useState<Inv[]>([]);
  const [sel, setSel] = useState<Inv | null>(null);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false); const [over, setOver] = useState(false);
  const [batch, setBatch] = useState<UploadItem[]>([]);
  const batchGeneration = useRef(0);
  const processing = useRef(false);
  const [em, setEm] = useState(""); const [pw, setPw] = useState(""); const [code, setCode] = useState("");
  const [prev, setPrev] = useState<any>(null);
  const [choice, setChoice] = useState<{ create: boolean; id: number | null }>({ create: false, id: null });
  const [dash, setDash] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [ownName, setOwnName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [clients, setClients] = useState<any[]>([]);
  const [duplicates, setDuplicates] = useState<{id:number;filename:string;status:string}[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [team, setTeam] = useState<{id:number;name:string}[]>([]);
  const [syncTime,setSyncTime]=useState("");
  const [syncError,setSyncError]=useState(false);
  const [dbType,setDbType]=useState("");
  const [dirty,setDirty]=useState(false);
  const syncGeneration=useRef(0);
  const [userSearch, setUserSearch] = useState("");
  const [userStatus, setUserStatus] = useState("");
  const [overview, setOverview] = useState<any>(null);
  const [clientId, setClientId] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [month, setMonth] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [docUrl, setDocUrl] = useState("");
  const [suggestion,setSuggestion]=useState<{id:number;name:string;tax:string;kind:string;invoiceId:number}|null>(null);
  const [kindFilter,setKindFilter]=useState("");
  const [hints,setHints]=useState<{field:string;value:string;samples:number;invoiceId:number;revision:number}[]>([]);
  const [backgroundOCR,setBackgroundOCR]=useState(true);
  const [companyForm, setCompanyForm] = useState<any>({name:"",tax:"",registration:"",address:"",contact:"",minimax_org:""});
  const [onboarding,setOnboarding] = useState({mode:"company",accountId:"",email:"",name:"",password:""});
  const [savingCompany,setSavingCompany] = useState(false);
  const [employeeForm, setEmployeeForm] = useState<any>({email:"",display_name:"",password:"",role:"zaposleni",active:true,clients:[]});
  const [nameEdit, setNameEdit] = useState<{id:number;value:string}|null>(null);
  const admin = profile?.role === "admin";
  const scanner = profile?.role === "zaposleni" || (profile?.role === "racunovodja" && !profile.shared_access);
  const canApprove = admin;
  const canConfirm = !!profile?.can_confirm;
  const canMinimax = !!profile?.minimax_access;
  const [mappingClient,setMappingClient]=useState("");
  const [mappingOrg,setMappingOrg]=useState("");
  const [mappingBusy,setMappingBusy]=useState(false);
  const canEdit = admin || profile?.role==="racunovodja" || profile?.role==="zaposleni";
  const [security,setSecurity]=useState(false);
  const [otpNeeded,setOtpNeeded]=useState(false);
  const [otp,setOtp]=useState("");
  const [challenge,setChallenge]=useState("");
  const [newPassword,setNewPassword]=useState("");
  useEffect(()=>{if(scanner)setTab("racuni");},[scanner]);


  const logout = () => { setExportResult(null); setSecurity(false);setPw("");setOtp("");setOtpNeeded(false);setChallenge("");setNewPassword(""); batchGeneration.current++; processing.current = false; setBatch([]); localStorage.removeItem("tok"); setTok(null); setChecked(new Set()); setList([]); setSel(null); setPrev(null); setProfile(null); setOwnName(""); setClients([]); setEmployees([]); setTeam([]); setSyncTime(""); setSyncError(false); setDbType(""); setDirty(false); setEmployeeFilter(""); syncGeneration.current++; setUserSearch(""); setUserStatus(""); setNameEdit(null); setOverview(null); setDash(null); setMappingClient(""); setMappingOrg(""); setClientId(""); setKindFilter(""); setSuggestion(null); setTab("dashboard"); };
  const api = async (path: string, opt: RequestInit = {}) => {
    const r = await fetch("/api" + path, { ...opt, headers: { ...(opt.headers || {}), ...(tok ? { Authorization: "Bearer " + tok } : {}) } });
    if (r.status === 428) setSecurity(true);
    if (r.status === 401 && tok && localStorage.getItem("tok")===tok) logout();
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.statusText);
    return r;
  };
  const jpost = (path: string, body: any, method = "POST") =>
    api(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const loadProcessing = useCallback(async (query:string) => {
    const response = await fetch(`/api/processing-statistics?${query}`,{headers:{Authorization:`Bearer ${tok}`}});
    if(!response.ok)throw new Error("Napaka pri pridobivanju stanja.");
    return response.json();
  },[tok]);
  const load = async () => { const generation=++syncGeneration.current; const rows=await (await api("/invoices",{cache:"no-store"})).json(); if(generation===syncGeneration.current)setList(rows); };
  const loadDash = async () => {
    try {
      const [st, stats, hist] = await Promise.all([api("/minimax/status"), api("/minimax/stats"), api("/minimax/history")].map(p => p.then(r => r.json())));
      setDash({ st, stats, hist });
    } catch (e: any) { setMsg(e.message); }
  };
  const saveMinimaxMapping = async () => {
    if(!admin || !mappingClient || !mappingOrg || mappingBusy)return;
    const company=clients.find(c=>String(c.id)===mappingClient);
    const organization=dash?.st?.organizacije?.find((o:any)=>String(o.id)===mappingOrg);
    if(!company||!organization||!window.confirm("Poveži "+company.name+" z organizacijo "+organization.ime+"? Pred potrditvijo preveri, da gre za isto podjetje."))return;
    setMappingBusy(true);setMsg("");
    try { await jpost("/minimax/companies/"+mappingClient,{organization_id:mappingOrg},"PUT");await refreshWorkspace();await loadDash();setMsg("Povezava podjetja je shranjena."); }
    catch(e:any){setMsg(e.message);}finally{setMappingBusy(false);}
  };
  const getJson = async (path: string) => (await api(path)).json();
  const refreshWorkspace = async () => { const p = await getJson("/me"); setProfile(p);setClients(await getJson("/clients")); };
  const saveOwnName = async () => { if (!ownName.trim() || savingName) return; setSavingName(true);setMsg("");try { const p = await (await jpost("/me/name",{display_name:ownName},"PUT")).json();setProfile(p);setOwnName("");await load(); } catch(e:any) {setMsg(e.message);} finally {setSavingName(false);} };
  useEffect(() => {
    if(!tok || busy)return;
    let cancelled=false,running=false,version="";
    const refresh=async()=>{
      if(cancelled || running || document.visibilityState!=="visible")return;
      running=true; const generation=++syncGeneration.current;
      try {
        const path=`/workspace?since=${version}&view=${tab}`;
        const w=await (await api(path,{cache:"no-store"})).json();
        if(cancelled || generation!==syncGeneration.current)return;
        version=w.version||""
        if(w.unchanged){setSyncTime(new Date().toLocaleTimeString("sl-SI"));setSyncError(false);return}
        setProfile(w.profile);setClients(w.clients);setList(w.invoices);setSel(old=>old&&!w.invoices.some((i:Inv)=>i.id===old.id)?null:old);setOverview(w.overview);setTeam(w.team||[]);setDbType(w.database_type||"");
        if(w.minimax)setDash((old:any)=>({st:old?.st||{povezano:false,sporocilo:"Preverjanje povezave…"},...w.minimax}));
        setSyncTime(new Date().toLocaleTimeString("sl-SI"));setSyncError(false);
      }catch{if(!cancelled)setSyncError(true);}finally{running=false;}
    };
    refresh();const timer=window.setInterval(refresh,10000);
    document.addEventListener("visibilitychange",refresh);window.addEventListener("focus",refresh);
    return()=>{cancelled=true;window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh);window.removeEventListener("focus",refresh);};
  },[tok,tab,busy]);
  useEffect(()=>{
    if(!sel || busy)return;
    const current=list.find(i=>i.id===sel.id);
    if(!current)return;
    if(!dirty && (current.revision>sel.revision || (current.revision===sel.revision && (current.stanje!==sel.stanje || current.user_name!==sel.user_name)))){setSel(current);setPrev(null);}
  },[list,sel,busy,dirty]);
  useEffect(() => {
    if (!tok || !profile?.id) return;
    const ping = () => { if (document.visibilityState === "visible") api("/me/presence", {method:"POST"}).catch(()=>{}); };
    ping(); const timer = window.setInterval(ping, 60000);
    document.addEventListener("visibilitychange",ping);
    return () => {window.clearInterval(timer);document.removeEventListener("visibilitychange",ping);};
  },[tok,profile?.id]);
  useEffect(() => {
    if (!tok || !admin || (tab!=="employees" && tab!=="clients")) return;
    let cancelled=false;
    const refresh=async()=>{try{const rows=await getJson("/employees");if(!cancelled)setEmployees(rows);}catch(e:any){if(!cancelled)setMsg(e.message);}};
    refresh();const timer=window.setInterval(refresh,30000);
    return ()=>{cancelled=true;window.clearInterval(timer);};
  },[tok,admin,tab]);
  useEffect(() => { setDocUrl(""); if(!sel || !tok) return; let active=true; let url=""; api(`/invoices/${sel.id}/document`).then(r=>r.blob()).then(b=>{ if(active){url=URL.createObjectURL(b);setDocUrl(url);} }).catch(e=>{if(active)setMsg(e.message);});return ()=>{active=false;if(url)URL.revokeObjectURL(url);}; },[sel?.id,tok]);
  useEffect(()=>{
    setDuplicates([]);
    if (!tok || !sel?.id || dirty) return;
    let active = true;
    getJson(`/invoices/${sel.id}/duplicates`).then(rows=>{if(active)setDuplicates(rows);}).catch(()=>{});
    return ()=>{active=false;};
  },[tok,sel?.id,sel?.revision,dirty,list]);
  const editPortalAccount = (account:any) => {
    setEmployeeForm({...account,password:""});
    setTab("employees");
    requestAnimationFrame(()=>document.getElementById("account-editor")?.scrollIntoView({block:"start"}));
  };
  const saveCompany = async () => {
    if(savingCompany)return;
    const mode=companyForm.id?"company":onboarding.mode;
    if(mode==="existing"&&!onboarding.accountId){setMsg("Izberi račun stranke.");return;}
    setSavingCompany(true);
    try {
      if(mode==="company"){
        await jpost(companyForm.id?`/clients/${companyForm.id}`:"/clients",companyForm,companyForm.id?"PUT":"POST");
      } else {
        const account=mode==="existing"?{account_id:Number(onboarding.accountId)}:{
          email:onboarding.email,display_name:onboarding.name,password:onboarding.password,
        };
        await jpost("/clients/onboard",{company:{...companyForm,name:companyForm.name.trim()},...account});
        setEmployees(await getJson("/employees"));
      }
      await refreshWorkspace();
      setCompanyForm({name:"",tax:"",registration:"",address:"",contact:"",minimax_org:""});
      setOnboarding({mode:"company",accountId:"",email:"",name:"",password:""});
      setMsg(mode==="company"?"✔ Podjetje shranjeno.":"✔ Podjetje in dostop do portala sta pripravljena.");
    } catch(e:any){setMsg(e.message);}
    finally{setSavingCompany(false);}
  };

  const saveEmployee = async () => { try { await jpost(employeeForm.id?`/employees/${employeeForm.id}`:"/employees",employeeForm,employeeForm.id?"PUT":"POST");setEmployees(await getJson("/employees"));await refreshWorkspace();await load();setEmployeeForm({email:"",display_name:"",password:"",role:"zaposleni",active:true,clients:[]});setMsg(employeeForm.role==="stranka" ? "✔ Račun stranke shranjen." : "✔ Zaposleni shranjen."); } catch(e:any){setMsg(e.message);} };
  const changeSharedAccess=async(ids:number[],enabled:boolean)=>{
    if(!ids.length)return;
    if(enabled&&!window.confirm("Izbrani uporabniki bodo imeli dostop do vseh poslovnih strank in računov. Nadaljujem?"))return;
    try{await jpost("/employees/shared-access",{user_ids:ids,enabled},"PUT");setEmployees(await getJson("/employees"));setMsg("✔ Skupni dostop posodobljen.");}catch(e:any){setMsg(e.message);}
  };
  const showUserInvoices=(id:number)=>{if(dirty&&!window.confirm("Zavrzi neshranjene spremembe?"))return;setEmployeeFilter(String(id));setClientId("");setMonth("");setSearch("");setStatusFilter("");setSel(null);setPrev(null);setDirty(false);setTab("racuni");};
  const openCompanyFolder=(id:number)=>{if(dirty&&!window.confirm("Zavrzi neshranjene spremembe?"))return;setClientId(String(id));setEmployeeFilter("");setMonth("");setSearch("");setStatusFilter("");setKindFilter("");setChecked(new Set());setSel(null);setPrev(null);setDirty(false);setPage(0);setTab("racuni");};
  const removePortalAccount=async(account:any)=>{
    if(!window.confirm(`Odstranim dostop stranke ${account.requested_company||account.email}? Prijava in nalaganje ne bosta več mogoča. Vsi obstoječi dokumenti ostanejo shranjeni.`))return;
    try{await api(`/portal/accounts/${account.id}`,{method:"DELETE"});setEmployees(await getJson("/employees"));await refreshWorkspace();setMsg("✔ Dostop stranke je odstranjen. Dokumenti so ohranjeni.");}
    catch(e:any){setMsg(e.message);}
  };
  const openDashboardStat=(label:string)=>{
    if(label==="Poslovne stranke"){setTab("clients");return;}
    setClientId("");setEmployeeFilter("");setMonth("");setSearch("");setKindFilter("");setChecked(new Set());
    setStatusFilter(label==="V pregledu"?"Čaka na pregled":label==="Pripravljeni za prenos"?"Pripravljen za prenos":label==="Osnutki v Minimaxu"?"Osnutek v Minimaxu":"");setTab("racuni");
  };
  const saveEmployeeName = async () => { if (!nameEdit) return; try { await jpost(`/employees/${nameEdit.id}/name`,{display_name:nameEdit.value},"PUT");setNameEdit(null);setEmployees(await getJson("/employees"));await refreshWorkspace();await load();setMsg("✔ Ime zaposlenega shranjeno."); } catch(e:any){setMsg(e.message);} };
  const downloadCsv = async () => { try { const b=await (await api("/invoices-xlsx")).blob();const url=URL.createObjectURL(b); const a=document.createElement("a");a.href=url;a.download="racuni.xlsx";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000); } catch(e:any){setMsg(e.message);} };
  const invoiceAction = async (action:string) => {if(!sel)return;setBusy(true);try {setSel(await (await api(`/invoices/${sel.id}/${action}?revision=${sel.revision}`,{method:"POST"})).json());setPrev(null);setDirty(false);await load();}catch(e:any){setMsg(e.message);}finally{setBusy(false);}};

  useEffect(() => { if (tok && canMinimax && tab === "minimax") loadDash(); }, [tab, tok, canMinimax]);

  useEffect(()=>{
    let active=true; setSuggestion(null);
    if(tok && sel && !sel.client_id && sel.status==="pregled" && !dirty)
      api(`/invoices/${sel.id}/client-suggestion`).then(r=>r.json()).then(r=>{if(active)setSuggestion(r.suggestion?{...r.suggestion,invoiceId:sel.id}:null);}).catch(()=>{});
    return ()=>{active=false;};
  },[tok,sel?.id,sel?.revision,sel?.status,dirty]);

  useEffect(()=>{
    let active=true;setHints([]);
    if(tok&&sel&&sel.client_id&&!dirty&&["pregled","potrjen"].includes(sel.status))
      api(`/invoices/${sel.id}/review-hints`).then(r=>r.json()).then(r=>{if(active)setHints(r.hints.map((h:any)=>({...h,invoiceId:sel.id,revision:sel.revision})));}).catch(()=>{});
    return()=>{active=false;};
  },[tok,sel?.id,sel?.revision,sel?.client_id,dirty]);

  const auth = async (kind: "login" | "register") => {
    try {
      const endpoint=challenge?"change-initial-password":kind;
      const body=challenge?{challenge,password:newPassword}:{email:em,password:pw,code,second_factor:otp};
      const response=await fetch(`/api/auth/${endpoint}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const result=await response.json();
      if(!response.ok)throw new Error(typeof result.detail==="string"?result.detail:"Preveri vnesene podatke.");
      if(result.second_factor){setOtpNeeded(true);setMsg("");return;}
      if(result.password_change){setChallenge(result.challenge);setPw("");setOtp("");setOtpNeeded(false);setMsg("");return;}
      setChallenge("");setNewPassword("");setPw("");setOtp("");setOtpNeeded(false);
      if(result.role==="stranka"){
        localStorage.removeItem("tok");sessionStorage.setItem("portalToken",result.token);
        window.location.assign("/?portal");return;
      }
      localStorage.setItem("tok",result.token);setTok(result.token);setMsg("");
    } catch (error) {setMsg((error as Error).message);}
  };
  const processBatch = async (items: UploadItem[], indexes: number[]) => {
    if (processing.current || !canEdit) return;
    processing.current = true;
    const generation = ++batchGeneration.current;
    const active = () => generation === batchGeneration.current && localStorage.getItem("tok") === tok;
    setBatch(items);
    setMsg("");
    const update = (index: number, patch: Partial<UploadItem>) => {
      setBatch(rows => rows.map((row, i) => i === index ? { ...row, ...patch } : row));
    };
    try {
      for (const index of indexes) {
        if (!active()) break;
        const item = items[index];
        update(index, { state: "reading", error: undefined });
        try {
          let invoice: Inv;
          if (item.saved) {
            const path = `/invoices/${item.saved.id}/retry?revision=${item.saved.revision}`;
            invoice = await (await api(path, { method: "POST" })).json();
          } else {
            const body = new FormData();
            if (item.client) body.append("client_id", item.client);
            body.append("files", item.file);
            if(backgroundOCR) body.append("defer_ocr","true");
            const [result] = await (await api("/invoices", { method: "POST", body })).json();
            if (result.error) throw new Error(result.error);
            invoice = result;
          }
          if (!active()) break;
          syncGeneration.current++;
          setList(rows => {
            const existing = rows.find(row => row.id === invoice.id);
            if (existing && existing.revision > invoice.revision) return rows;
            return [invoice, ...rows.filter(row => row.id !== invoice.id)].sort((a,b) => b.id - a.id);
          });
          if (invoice.status === "ocr_napaka") {
            update(index, { state: "failed", saved: invoice, error: invoice.warnings.join(" ") || "Branje ni uspelo." });
          } else {
            update(index, { state: "done", saved: invoice });
            setSel(current => current ?? invoice);
          }
        } catch (error) {
          if (active()) update(index, { state: "failed", error: error instanceof Error ? error.message : "Nalaganje ni uspelo." });
        }
      }
    } finally {
      if (generation === batchGeneration.current) processing.current = false;
    }
  };
  const upload = (files: FileList | File[] | null) => {
    if (!files?.length || processing.current || !canEdit) return;
    if (files.length > MAX_BATCH) {
      setMsg(`Izberite največ ${MAX_BATCH} datotek naenkrat.`);
      return;
    }
    const items: UploadItem[] = Array.from(files, file => ({ file, client: clientId, state: "waiting" }));
    return processBatch(items, items.map((_, index) => index));
  };
  const batchActive = batch.some(item => item.state === "waiting" || item.state === "reading");
  // A background upload is accepted before OCR finishes. Reuse the workspace poll
  // to follow the saved invoice rather than count the upload as successful OCR.
  const batchInvoices = batch.length ? new Map(list.map(invoice => [invoice.id, invoice])) : new Map<number, Inv>();
  const batchResults = batch.map(item => {
    const current = item.saved ? batchInvoices.get(item.saved.id) : undefined;
    const saved = current && item.saved && current.revision >= item.saved.revision ? current : item.saved;
    if (item.state !== "done" || !saved) return { ...item, saved, ocr: item.state };
    const ocr = saved.status === "ocr_napaka" ? "failed"
      : saved.status === "obdelava" ? "reading"
      : saved.status === "ocr_caka" ? "waiting" : "done";
    return { ...item, saved, ocr, error: ocr === "failed" ? saved.warnings.join(" ") || "Branje ni uspelo." : undefined };
  });
  const batchRead = batchResults.filter(item => item.ocr === "done").length;
  const batchFailed = batchResults.filter(item => item.ocr === "failed").length;
  const batchPending = batch.length - batchRead - batchFailed;
  const save = async (confirmIt: boolean) => {
    if (!sel) return null;
    const u = await (await jpost(`/invoices/${sel.id}`, { data: sel.data, confirm: confirmIt, revision: sel.revision, acknowledge: confirmIt }, "PUT")).json();
    setSel(u); setDirty(false); await load(); return u as Inv;
  };
  const pick = (i: Inv) => { if(dirty && !window.confirm("Zavrzi neshranjene spremembe?"))return; setDirty(false);setSel(i); setPrev(null); setChoice({ create: false, id: null }); setMsg(""); };
  const deliverExport = (id: number | null, file: Blob, filename: string, message?: string) => {
    if (!file.size) throw new Error("Strežnik je vrnil prazno datoteko. Poskusi ponovno.");
    const href = URL.createObjectURL(file);
    setExportResult({id, href, filename, message});
    // Keep a visible link as well: some browsers block the automatic download after a network request.
    const link = document.createElement("a");
    link.href = href;
    link.download = filename;
    document.body.append(link);
    try { link.click(); } finally { link.remove(); }
  };
  const exportZip = async () => {
    if (!sel || dirty || downloading || busy) return;
    const {id, filename} = sel;
    setExportResult(null);
    setDownloading(true);
    try {
      const response = await api(`/invoices/${id}/export?include_json=false`);
      const file = await response.blob();
      if (localStorage.getItem("tok") !== tok) return;
      const name = filename.replace(/\.[^.]+$/, "") + (file.type === "application/pdf" ? ".pdf" : "_minimax.zip");
      deliverExport(id, file, name);
    } catch (error) {
      if (localStorage.getItem("tok") === tok) setExportResult({id, error: true, message: error instanceof Error ? error.message : "Prenos dokumenta ni uspel."});
    } finally { setDownloading(false); }
  };
  const remove = async () => { if (sel && window.confirm("Arhiviram račun? Original ostane shranjen.")) { await api(`/invoices/${sel.id}?revision=${sel.revision}`, { method: "DELETE" }); setSel(null); setPrev(null); setDirty(false); await load(); } };
  const openPreview = async () => {
    if (!sel) return; setBusy(true); setMsg("");
    try { const u = await save(false); setPrev(await (await api(`/invoices/${(u || sel).id}/minimax/preview`, { method: "POST" })).json()); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  const push = async () => {
    if (!sel || stale || !window.confirm("Potrjujem, da sem preveril original, podatke in opozorila. Prenesi osnutek v Minimax?")) return; setBusy(true); setMsg("");
    try {
      const approved=await save(true);
      const r = await (await jpost(`/invoices/${sel.id}/minimax`, { customer_id: choice.id, create_partner: choice.create, revision:approved?.revision })).json();
      if (r.ok) { setMsg("✔ " + r.sporocilo); setPrev(null); }
      else { setMsg(r.sporocilo); if (r.koda === "stranka_ni") setPrev((p: any) => ({ ...p, stranka: { match: null, customer: null, kandidati: r.kandidati || [] } })); }
      await load(); const cur = (await (await api("/invoices")).json() as Inv[]).find(x => x.id === sel.id); if (cur) setSel(cur);
    } catch (e: any) { setMsg(e.message); await load(); } finally { setBusy(false); }
  };

  const sendInbox = async () => {
    if(!sel||stale||!canMinimax||busy||!window.confirm("Potrjujem pregled originala in podatkov. Pošljem PDF v nabiralnik povezanega podjetja v Minimaxu?"))return;
    setBusy(true);setMsg("");
    try{
      const approved=await save(true);
      if(!approved)return;
      await jpost("/invoices/"+approved.id+"/minimax/inbox",{revision:approved.revision});
      setMsg("Račun je poslan v nabiralnik Minimax.");setPrev(null);
    }catch(e:any){setMsg(e.message);}
    finally{
      try {await load();const rows=await getJson("/invoices") as Inv[];const current=rows.find(i=>i.id===sel.id);if(current)setSel(current);}catch{}
      setBusy(false);
    }
  };

  /* ---------- prijava ---------- */
  if (security&&tok) return <main className="mx-auto max-w-3xl p-5">
    <AccountSecurity token={tok} onToken={next=>{localStorage.setItem("tok",next);setTok(next);}} onClose={()=>setSecurity(false)}/>
  </main>;

  if (!tok && !new URLSearchParams(location.search).has("login")) return <Landing />
  if (!tok) return (
    <div className="portal flex flex-col">
      <div className="flex-1 grid md:grid-cols-2">
        <aside className="hidden md:flex flex-col justify-between bg-[#102c49] rounded-3xl m-6 p-12 text-white">
          <div className="flex items-center gap-2.5"><div className="grid h-9 w-9 place-items-center rounded-xl bg-white/15"><Ico n="file" /></div><span className="text-lg font-bold tracking-tight">Račun AI</span></div>
          <div className="space-y-6">
            <h2 className="text-4xl font-bold leading-tight tracking-tight">Računi na enem mestu,<br />brez ročnega vnosa.</h2>
            <ul className="space-y-3 text-slate-200">
              {["Samodejno branje PDF računov in fotografij", "Preverjanje zneskov, DDV in davčne številke", "Izvoz PDF in eSLOG XML"].map(t => (
                <li key={t} className="flex items-center gap-3"><span className="grid h-6 w-6 place-items-center rounded-full bg-white/15"><Ico n="check" c="w-3.5 h-3.5" /></span>{t}</li>))}
            </ul>
          </div>
          <p className="text-xs text-slate-300">Program je v lasti družbe Računovodski servis Domen © 2026</p>
        </aside>
        <main className="flex items-center justify-center p-6">
          <form className="w-full max-w-md space-y-5 bg-white dark:bg-slate-900 sm:p-8 p-5 rounded-3xl border" onSubmit={event=>{event.preventDefault();void auth("login");}}>
            <div className="flex items-center justify-between gap-3"><a href="/" className="inline-block"><Logo /></a><a href="/" className="text-sm underline">Na začetno stran</a></div>
            <div><h1 className="text-2xl font-bold tracking-tight">Dobrodošli</h1><p className="text-sm text-slate-500 mt-1">Prijavite se v svoj delovni prostor.</p></div>
            {challenge ? <label className="block">Novo geslo (vsaj 10 znakov)
              <input className={inp} type="password" autoComplete="new-password" minLength={10} maxLength={256} required value={newPassword} onChange={e=>setNewPassword(e.target.value)}/>
            </label> : <div className="space-y-3">
              <label className="block">E-naslov<input className={inp} type="email" autoComplete="username" required value={em} onChange={e=>{setEm(e.target.value);setOtpNeeded(false);setOtp("");}}/></label>
              <label className="block">Geslo<input className={inp} type="password" autoComplete="current-password" required value={pw} onChange={e=>setPw(e.target.value)}/></label>
              {otpNeeded ? <label className="block">Koda iz avtentikatorja ali obnovitvena koda<input className={inp} autoComplete="one-time-code" maxLength={40} required value={otp} onChange={e=>setOtp(e.target.value)}/></label>
                : <details><summary className="cursor-pointer text-sm">Registracija s povabilom</summary>
                  <label className="block">Koda za registracijo<input className={inp} value={code} onChange={e=>setCode(e.target.value)}/></label>
                  <button type="button" className={btnS} disabled={!code||!pw||!em} onClick={()=>auth("register")}>Registracija</button>
                </details>}
            </div>}
            {msg && <Banner msg={msg} onClose={() => setMsg("")} />}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={btnP}>{challenge?"Spremeni geslo in nadaljuj":"Prijava"}</button>
              <a className={btnS} href="/?recover">Pozabljeno geslo</a>
              {challenge&&<button type="button" className={btnS} onClick={()=>{setChallenge("");setNewPassword("");setMsg("");}}>Nazaj na prijavo</button>}
            </div>
            <nav aria-label="Povezave" className="flex flex-wrap gap-3 border-t pt-4 text-sm text-teal-700"><a className="underline" href="/#cenik">Paketi</a><a className="underline" href="/?portal">Portal za stranke</a><a className="underline" href="/#faq">Pomoč</a></nav>
            <Support/>
          </form>
        </main>
      </div>
      <div className="md:hidden"><Footer /></div>
    </div>);

  if (!profile || !profile.display_name?.trim()) return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className={`${card} w-full max-w-md p-6 space-y-4`}>
        <Logo />
        {!profile ? <><h1 className="text-xl font-bold">Nalaganje profila</h1><button className={btnS} onClick={() => refreshWorkspace().catch(e=>setMsg(e.message))}>Poskusi znova</button></> : <>
          <h1 className="text-2xl font-bold">Kako ti je ime?</h1>
          <p className="text-sm text-slate-500">Vnesi prikazno ime, ki bo uporabljeno pri računih in v zgodovini. E-pošta in geslo ostaneta enaka.</p>
          <form className="space-y-3" onSubmit={e=>{e.preventDefault();void saveOwnName();}}>
            <label htmlFor="own-display-name" className={lbl}>Prikazno ime</label>
            <input id="own-display-name" className={inp} placeholder="Npr. Mirko ali Maja" autoComplete="name" maxLength={120} required value={ownName} onChange={e=>setOwnName(e.target.value)} />
            <button type="submit" className={`${btnP} w-full`} disabled={savingName || !ownName.trim()}>{savingName?"Shranjevanje…":"Shrani in nadaljuj"}</button>
          </form>
        </>}
        {msg && <Banner msg={msg} onClose={()=>setMsg("")} />}
        <button className={btnS} onClick={logout}>Odjava</button>
      </div>
    </main>);

  const d = sel?.data || {};
  const documentKind = d.vrsta_dokumenta || "racun";
  const typeNames: Record<string,string> = {racun:"Račun",dokument:"Dokument",bancni_izpisek:"Bančni izpisek",neznano:"Neznana vrsta"};
  const stranka = prev?.stranka;
  const blocked = !!prev?.podvojen || prev?.vrsta !== "prejeti" || !prev?.povezano;
  const needPartner = prev && !stranka?.customer;
  const canPush = canMinimax && !!prev && !blocked && (!needPartner || choice.create || !!choice.id);
  const latest = sel ? list.find(i=>i.id===sel.id) : undefined;
  const stale = !!(sel && latest && (latest.revision>sel.revision || (latest.revision===sel.revision && latest.stanje!==sel.stanje)));
  const locked = stale || !canEdit || ["Osnutek v Minimaxu","V nabiralniku Minimax","Preveri prenos","Arhiviran","V obdelavi","Čaka na OCR"].includes(sel?.stanje || "");
  const filtered = list.filter(i => (!kindFilter || i.vrsta===kindFilter) && (!clientId || String(i.client_id)===clientId) && (!statusFilter || i.stanje===statusFilter) && (!month || i.created.startsWith(month)) && (!employeeFilter || String(i.user_id)===employeeFilter) && (!search || [i.filename,get(i.data,"dobavitelj.naziv"),get(i.data,"kupec.naziv"),get(i.data,"stevilka_racuna")].join(" ").toLowerCase().includes(search.toLowerCase())));
  if(order==="name")filtered.sort((a,b)=>a.filename.localeCompare(b.filename,"sl"));
  if(order==="old")filtered.reverse();
  const lastPage=Math.max(0,Math.ceil(filtered.length/30)-1), currentPage=Math.min(page,lastPage);
  const selectedDocuments = filtered.filter(invoice => checked.has(invoice.id));
  const allVisibleChecked = filtered.length > 0 && selectedDocuments.length === filtered.length;
  const toggleVisibleDocuments = () => {
    setChecked(previous => {
      const next = new Set(previous);
      for (const invoice of filtered) {
        if (allVisibleChecked) next.delete(invoice.id);
        else next.add(invoice.id);
      }
      return next;
    });
  };
  const changeSelectedKind = async () => {
    if (!canEdit || dirty || busy || downloading || !bulkKind || !selectedDocuments.length) return;
    setBusy(true);
    setMsg("");
    try {
      const documents = selectedDocuments.map(({id, revision, created}) => ({id, revision, created}));
      const result = await (await jpost("/invoices/document-kind", {kind: bulkKind, documents})).json() as {changed: number[]; skipped: number[]};
      if (localStorage.getItem("tok") !== tok) return;
      if (sel && result.changed.includes(sel.id)) {
        setSel(null);
        setPrev(null);
      }
      setBulkKind("");
      const skipped = result.skipped.length
        ? ` Zaklenjeni ali v obdelavi: ${result.skipped.map(id => "#" + id).join(", ")}.`
        : "";
      setMsg(`${skipped ? "" : "✔ "}Vrsta spremenjena pri ${result.changed.length} dokumentih.${skipped}`);
      await load();
    } catch (error) {
      if (localStorage.getItem("tok") === tok) setMsg(error instanceof Error ? error.message : "Sprememba vrste ni uspela.");
    } finally {
      setBusy(false);
    }
  };

  const deleteSelected = async () => {
    if (!canApprove || busy || downloading || batchActive || !selectedDocuments.length) return;
    if (!window.confirm(`Trajno izbrišem izbrane dokumente (število: ${selectedDocuments.length})? Izvirniki in prebrani podatki bodo odstranjeni iz Račun AI. Izbrisa ni mogoče razveljaviti.`)) return;
    setBusy(true);
    setMsg("");
    try {
      const documents = selectedDocuments.map(({ id, revision, created }) => ({ id, revision, created }));
      await jpost("/invoices/permanent-delete", documents);
      if (localStorage.getItem("tok") !== tok) return;
      const removed = new Set(documents.map(doc => doc.id));
      syncGeneration.current++;
      setList(rows => rows.filter(row => !removed.has(row.id)));
      setChecked(previous => new Set([...previous].filter(id => !removed.has(id))));
      setBatch(rows => rows.filter(row => !row.saved || !removed.has(row.saved.id)));
      setSel(current => current && removed.has(current.id) ? null : current);
      if (sel && removed.has(sel.id)) { setPrev(null); setDirty(false); }
      setMsg(`Trajno izbrisani dokumenti: ${removed.size}.`);
    } catch (error) {
      if (localStorage.getItem("tok") === tok) setMsg(error instanceof Error ? error.message : "Izbris ni uspel.");
    } finally {
      setBusy(false);
    }
  };
  const exportNotice = (id: number | null) => exportResult && exportResult.id === id && !scanner && (
    <div className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700" role={exportResult.error ? "alert" : "status"}>
      {exportResult.message && <p className={exportResult.error ? "text-red-700 dark:text-red-400" : "text-slate-600 dark:text-slate-300"}>{exportResult.message}</p>}
      {exportResult.href && <><p>Datoteka je pripravljena. Če se ni prenesla samodejno, klikni spodaj.</p>
        <a className={btnS} href={exportResult.href} download={exportResult.filename}>{exportResult.filename?.endsWith(".pdf") ? "Prenesi pripravljeni PDF" : "Prenesi pripravljeni ZIP"}</a></>}
    </div>
  );
  const downloadSelected = async () => {
    if (downloading || busy || !selectedDocuments.length) return;
    setExportResult(null);
    setDownloading(true);
    setMsg("");
    try {
      const response = await jpost("/invoices/export-batch", {ids:selectedDocuments.map(document=>document.id)});
      const archive = await response.blob();
      if (localStorage.getItem("tok") !== tok) return;
      const exported = Number(response.headers.get("X-Exported-Documents") ?? selectedDocuments.length);
      const message = exported < selectedDocuments.length
        ? `Izvoženih je ${exported} od ${selectedDocuments.length} izbranih dokumentov. Razlogi za manjkajoče datoteke so v opozorila.txt v ZIP-u.`
        : undefined;
      deliverExport(null, archive, "izbrani_dokumenti.zip", message);
    } catch (error) {
      if (localStorage.getItem("tok") === tok) setExportResult({id:null, error:true, message:error instanceof Error ? error.message : "Prenos dokumentov ni uspel."});
    } finally {
      setDownloading(false);
    }
  };


  return (
    <div className="portal flex flex-col">
      <PortalHeader identity={profile.display_name||profile.email} logout={logout} security={()=>setSecurity(true)}
        nav={<>{([["dashboard","Pregled"],["racuni","Računi"],["clients","Stranke"],["employees","Sodelavci"],["minimax","Minimax"]] as const)
          .filter(([t])=>(!scanner||t==="racuni")&&(t!=="employees"||admin)&&(t!=="minimax"||canMinimax))
          .map(([t,label])=><button key={t} aria-current={tab===t?"page":undefined} onClick={()=>setTab(t)}>{label}</button>)}</>}/>
      <main className="portal-width flex-1 space-y-5 py-5 lg:py-8">
        {tab==="dashboard"&&<Summary label="Računovodstvo" title={"Pozdravljeni, "+profile.display_name}
          action={<button className="portal-cta" onClick={()=>setTab("racuni")}>+ Naloži dokumente</button>}
          onStatClick={openDashboardStat} stats={[["Naloženi računi",overview?.total??list.length],["V pregledu",list.filter(i=>i.stanje==="Čaka na pregled").length],
            ["Pripravljeni za prenos",list.filter(i=>i.stanje==="Pripravljen za prenos").length],
            ["Osnutki v Minimaxu",list.filter(i=>i.stanje==="Osnutek v Minimaxu").length],["Poslovne stranke",clients.length]]}/>}
        <div className="flex flex-wrap gap-3 justify-between items-center">
          {tab!=="racuni"&&<form className="flex gap-2 flex-1 max-w-md" onSubmit={e=>{e.preventDefault();setTab("racuni");}}><input className={inp} aria-label="Išči račune" placeholder="Išči račune, dobavitelje, stranke …" value={search} onChange={e=>setSearch(e.target.value)}/><button className={btnS} type="submit">Išči</button></form>}
          <div className="text-xs text-slate-500 flex flex-wrap gap-2">
            <span className={syncError?"text-red-600":"text-teal-700"}>{syncError?"Sinhronizacija ni uspela":syncTime?`● Sinhronizirano ob ${syncTime}`:"Povezovanje…"}</span>
            <span>{profile.shared_access?"Skupno delovno okolje":"Dodeljeni in lastni računi"}</span>
            {admin&&dbType==="sqlite"&&<span className="text-amber-700">SQLite: preveri trajno shranjevanje na Renderju.</span>}
          </div>
        </div>
        {tab==="employees"&&admin&&<details className={card+" p-5"}><summary className="cursor-pointer font-semibold">Nastavitve naročnine</summary><SubscriptionSettings key={tok} token={tok} admin={admin}/></details>}
        {tab==="dashboard"&&admin&&<PlanInquiries token={tok}/>}
        <Work key={"work-"+tok} token={tok} companies={clients} docs={list} admin={admin}/>
        {tab==="clients"&&admin&&<Inbox key={"inbox-"+tok} token={tok} accounts={employees}/> }
        {msg && <Banner msg={msg} onClose={() => setMsg("")} />}
        {tab === "dashboard" && <section className="space-y-5">
          <div className="grid gap-4 xl:grid-cols-3">
            <div className={`${card} p-4`}><div className="drop h-full min-h-[220px] border-2 border-dashed border-teal-300 rounded-lg flex flex-col items-center justify-center text-center p-4 gap-3 bg-teal-50/40 dark:bg-slate-800" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!canEdit||batchActive)return;if(clientId){setMsg("Pred nalaganjem preverite izbrano stranko v zavihku Računi.");setTab("racuni");return;}upload(e.dataTransfer.files);setTab("racuni");}}><UploadMark/><h2 className="font-bold text-lg">Naložite račune</h2><p className="text-sm text-slate-500">PDF, JPG, PNG ali WEBP · do {MAX_BATCH} datotek</p><button className={btnP} onClick={()=>setTab("racuni")}>Izberi datoteke</button></div></div>
            <div className={`${card} p-5`}><h2 className="font-semibold mb-5">Računi po mesecih</h2><div className="flex gap-2 items-end h-36 empty:hidden">{Object.entries(overview?.months||{}).sort().slice(-6).map(([m,n])=><div key={m} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full gap-1"><span className="text-xs">{String(n)}</span><div className="w-full max-w-10 bg-teal-600 rounded-t" style={{height:`${100*Number(n)/Math.max(1,...Object.values(overview?.months||{}).map(Number))}%`}}/><span className="text-[10px] text-slate-500 truncate max-w-full">{m}</span></div>)}</div>{!Object.keys(overview?.months||{}).length&&<p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">Po prvem nalaganju se bo tukaj prikazal mesečni pregled.</p>}</div>
            <div className={`${card} p-5 space-y-3`}><h2 className="font-semibold">Status računov</h2>{Object.entries(overview?.statuses||{}).map(([label,n])=><div key={label}><div className="flex justify-between gap-2 text-xs"><span>{label}</span><b>{String(n)}</b></div><div className="h-2 mt-1 rounded bg-slate-100 dark:bg-slate-800"><div className="h-full rounded bg-teal-600" style={{width:`${Math.min(100,100*Number(n)/Math.max(1,overview?.total||0))}%`}}/></div></div>)}{!Object.keys(overview?.statuses||{}).length&&<p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">Tu boste videli, koliko računov čaka na pregled ali prenos.</p>}</div>
          </div>
          {admin&&<ProcessingOverview clients={clients} team={team} load={loadProcessing}/> }
          <div className={`${card} overflow-hidden`}><div className="flex flex-wrap items-center justify-between gap-2 p-5"><h2 className="text-lg font-bold">Zadnji naloženi računi</h2><button className={btnS} onClick={()=>setTab("racuni")}>Odpri vse račune</button></div><div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="bg-slate-100 dark:bg-slate-800 text-slate-500"><tr>{["Dobavitelj","Številka računa","Datum","Znesek","Status","Naložil"].map(x=><th key={x} className="px-4 py-3 font-medium whitespace-nowrap">{x}</th>)}</tr></thead><tbody>{[...list].sort((a,b)=>b.created.localeCompare(a.created)).slice(0,8).map(i=><tr key={i.id} className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"><td className="px-4 py-3"><button className="flex items-center gap-2 text-left font-semibold hover:underline" onClick={()=>{pick(i);setTab("racuni");}}><Ico n="file" c="w-5 h-5 text-red-600 shrink-0"/>{get(i.data,"dobavitelj.naziv")||i.filename}</button></td><td className="px-4 py-3">{get(i.data,"stevilka_racuna")||"—"}</td><td className="px-4 py-3 whitespace-nowrap">{get(i.data,"datum_racuna")||"—"}</td><td className="px-4 py-3 whitespace-nowrap font-medium">{eur(get(i.data,"skupaj_bruto"))}</td><td className="px-4 py-3"><Chip s={i.stanje}/></td><td className="px-4 py-3 whitespace-nowrap">{i.user_name||`Uporabnik #${i.user_id}`}{i.reviewer&&" · Pregledal "+i.reviewer}</td></tr>)}</tbody></table>{!list.length&&<p className="p-8 text-center text-sm text-slate-500">Ni še naloženih računov.</p>}</div></div>
        </section>}
        {tab === "clients" && <section className="space-y-4"><h1 className="text-2xl font-bold">Poslovne stranke</h1>{admin&&<div className={`${card} p-5 space-y-3`}>
          <h2 className="font-semibold">Dostop do portala</h2>
          {employees.filter(account=>account.role==="stranka").map(account=>{
            const assigned=clients.find(client=>client.id===account.clients[0]);
            return <div key={account.id} className="flex flex-wrap justify-between gap-2 border-t pt-2">
              <div><p className="font-medium">{assigned?.name || account.requested_company || account.email}</p>
                <p className="text-sm text-slate-500">{account.email} · {account.active?(assigned?"Aktiven portal":"Manjka naziv podjetja"):"Dostop izklopljen"}</p></div>
              <div className="flex flex-wrap gap-2"><button className={btnS} onClick={()=>editPortalAccount(account)}>Uredi dostop</button><button className={btnS+" text-red-700"} onClick={()=>removePortalAccount(account)}>Odstrani iz portala</button></div>
            </div>;
          })}
          {!employees.some(account=>account.role==="stranka")&&<p className="text-sm text-slate-500">Ni registriranih strank.</p>}
        </div>}{admin&&<div className={`${card} p-5 space-y-3`}><h2 className="font-semibold">{companyForm.id?"Uredi stranko":"Nova stranka"}</h2><div className="grid sm:grid-cols-2 gap-3">{[["name","Naziv"],["tax","Davčna številka"],["registration","Matična številka"],["address","Naslov"],["contact","Kontakt"],["minimax_org","ID organizacije Minimax"]].map(([k,l])=><label key={k} className="text-sm">{l}<input className={inp} value={companyForm[k]||""} onChange={e=>setCompanyForm({...companyForm,[k]:e.target.value})}/></label>)}</div>{!companyForm.id&&<fieldset className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <legend className="px-1 text-sm font-semibold">Dostop do portala</legend>
            <label className="block text-sm">Uporabniški račun<select className={inp} value={onboarding.mode} onChange={e=>setOnboarding({mode:e.target.value,accountId:"",email:"",name:"",password:""})}>
              <option value="company">Samo dodaj podjetje</option><option value="new">Ustvari račun za stranko</option>
            </select></label>
            {onboarding.mode==="new"&&<div className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm">Ime in priimek<input className={inp} autoComplete="off" maxLength={120} value={onboarding.name} onChange={e=>setOnboarding({...onboarding,name:e.target.value})}/></label>
              <label className="text-sm">E-pošta<input className={inp} type="email" autoComplete="off" value={onboarding.email} onChange={e=>setOnboarding({...onboarding,email:e.target.value})}/></label>
              <label className="text-sm">Začasno geslo (vsaj 10 znakov)<input className={inp} type="password" autoComplete="new-password" maxLength={256} value={onboarding.password} onChange={e=>setOnboarding({...onboarding,password:e.target.value})}/></label>
            </div>}
          </fieldset>}
          <button className={btnP} disabled={savingCompany} onClick={saveCompany}>{savingCompany?"Shranjujem …":!companyForm.id&&onboarding.mode!=="company"?"Shrani podjetje in dostop":"Shrani stranko"}</button></div>}<div className="grid sm:grid-cols-2 gap-3">{clients.map(c=><div key={c.id} className={`${card} p-4 space-y-2`}><button className="flex items-center gap-3 text-left w-full rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 p-2" onClick={()=>openCompanyFolder(c.id)}><span className="text-2xl" aria-hidden="true">📁</span><span className="min-w-0"><span className="block font-bold break-words">{c.name}</span><span className="block text-sm text-slate-500">{list.filter(i=>i.client_id===c.id).length} dokumentov</span></span></button><p className="text-sm text-slate-500">Davčna: {c.tax||"ni vnesena"} · Minimax: {c.minimax_org||"ni nastavljen"}</p><p className="text-sm">{c.address} {c.contact}</p><button className={btnS} onClick={()=>openCompanyFolder(c.id)}>Odpri mapo</button>{admin&&<button className={btnS} onClick={()=>setCompanyForm({...c})}>Uredi</button>}</div>)}</div></section>}
        {tab === "employees" && admin && <section className="space-y-4"><div><h1 className="text-2xl font-bold">Uporabniki</h1><p className="text-sm text-slate-500">Vsi registrirani uporabniki, njihove pravice in nedavna aktivnost. Seznam se osveži vsakih 30 sekund.</p></div><div className={`${card} p-4 space-y-2`}><h2 className="font-bold">Skupno delovno okolje</h2><p className="text-sm text-slate-500">Skupni dostop omogoči samo zaposlenim, ki smejo videti vse račune in stranke. Vloge za urejanje in potrjevanje ostanejo enake.</p><button className={btnP} onClick={()=>changeSharedAccess(employees.filter(e=>e.active&&e.may_share&&!e.shared_access).map(e=>e.id),true)} disabled={!employees.some(e=>e.active&&e.may_share&&!e.shared_access)}>Omogoči skupni dostop vsem aktivnim sodelavcem</button></div><div className="grid grid-cols-2 md:grid-cols-4 gap-3">{[["Vsi uporabniki",employees.length],["Omogočeni",employees.filter(e=>e.active).length],["Nedavno aktivni",employees.filter(e=>e.recently_active).length],["Deaktivirani",employees.filter(e=>!e.active).length]].map(([label,n])=><div key={String(label)} className={`${card} p-4`}><p className="text-sm text-slate-500">{label}</p><p className="text-2xl font-bold">{n}</p></div>)}</div><div className={`${card} p-4 grid sm:grid-cols-2 gap-3`}><input className={inp} placeholder="Išči po imenu ali e-naslovu" value={userSearch} onChange={e=>setUserSearch(e.target.value)}/><select className={inp} value={userStatus} onChange={e=>setUserStatus(e.target.value)}><option value="">Vsi uporabniki</option><option value="recent">Nedavno aktivni</option><option value="enabled">Omogočeni</option><option value="disabled">Deaktivirani</option></select><p className="text-xs text-slate-500 sm:col-span-2">Nedavno aktiven pomeni zaznano aktivnost v zadnjih 2 minutah, ne nujno trenutno prijavljen. Stare prijave niso bile zabeležene.</p></div><div id="account-editor" className={`${card} scroll-mt-4 p-5 space-y-3`}><h2 className="font-bold">{employeeForm.role==="stranka" ? (employeeForm.id ? "Uredi dostop stranke" : "Nov račun za stranko") : (employeeForm.id ? "Uredi zaposlenega" : "Nov uporabnik")}</h2><input className={inp} placeholder="Ime in priimek" maxLength={120} value={employeeForm.display_name||""} onChange={e=>setEmployeeForm({...employeeForm,display_name:e.target.value})}/><input className={inp} placeholder="E-naslov" value={employeeForm.email} onChange={e=>setEmployeeForm({...employeeForm,email:e.target.value})}/><input className={inp} type="password" placeholder="Začetno ali novo začasno geslo (pusti prazno brez ponastavitve)" value={employeeForm.password} onChange={e=>setEmployeeForm({...employeeForm,password:e.target.value})}/><select className={inp} aria-label="Vloga uporabnika" value={employeeForm.role} disabled={!!employeeForm.id && employeeForm.role==="stranka"} onChange={e=>setEmployeeForm({...employeeForm,role:e.target.value,...(e.target.value==="stranka"?{clients:[],shared_access:false}:{})})}>{(profile.org_id===1?["racunovodja","pregledovalec","zaposleni","stranka"]:["admin","racunovodja","pregledovalec","zaposleni","stranka"]).map(r=><option key={r}>{r}</option>)}</select><label className="flex gap-2"><input type="checkbox" checked={employeeForm.active} onChange={e=>setEmployeeForm({...employeeForm,active:e.target.checked})}/>Aktiven</label>{employeeForm.role==="stranka" ? <>
              {employeeForm.requested_company&&<p className="text-sm">Naziv ob registraciji: <strong>{employeeForm.requested_company}</strong></p>}
              <label className="block text-sm font-semibold">Podjetje stranke
                <select className={inp} value={employeeForm.clients[0] ?? ""}
                  disabled={!!employees.find(account=>account.id===employeeForm.id)?.clients.length}
                  onChange={e=>setEmployeeForm({...employeeForm,clients:e.target.value?[Number(e.target.value)]:[]})}>
                  <option value="">Izberi podjetje</option>
                  {clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              {!clients.length&&<p className="text-sm">Najprej dodaj podjetje v zavihku Stranke.</p>}
            </> : <>
              {(employeeForm.role==="pregledovalec" || (employeeForm.role==="racunovodja"&&employeeForm.may_share))&&<label className="flex gap-2"><input type="checkbox" checked={!!employeeForm.shared_access} onChange={e=>setEmployeeForm({...employeeForm,shared_access:e.target.checked})}/>Skupni dostop do vseh računov in strank</label>}
              <p className="font-semibold text-sm">Dodeljene stranke</p>
              {clients.map(c=><label key={c.id} className="flex gap-2 text-sm"><input type="checkbox" checked={employeeForm.clients.includes(c.id)} onChange={e=>setEmployeeForm({...employeeForm,clients:e.target.checked?[...employeeForm.clients,c.id]:employeeForm.clients.filter((x:number)=>x!==c.id)})}/>{c.name}</label>)}
            </>}
            <button className={btnP} onClick={saveEmployee}>{employeeForm.role==="stranka"?"Shrani dostop stranke":"Shrani uporabnika"}</button>{employeeForm.role==="stranka"&&<a href="/?portal" target="_blank" rel="noopener noreferrer" className="text-sm underline block">Odpri ločen portal za stranke</a>}</div>{employees.filter(e=>(`${e.display_name||""} ${e.email}`.toLowerCase().includes(userSearch.trim().toLowerCase())) && (!userStatus || (userStatus==="recent"?e.recently_active:userStatus==="enabled"?e.active:!e.active))).map(e=><div key={e.id} className={`${card} p-4 flex justify-between items-center`}><div><b>{e.display_name || e.email}</b>{e.role==="stranka"&&e.requested_company&&<p className="text-sm text-slate-500">{e.clients.length ? "Prijavljeno podjetje" : "Čaka na povezavo"} · {e.requested_company}</p>}{e.display_name&&<p className="text-sm text-slate-500">{e.email}</p>}<p className="text-sm text-slate-500">{e.role} · {e.active?"Omogočen":"Deaktiviran"} · {e.shared_access?"Skupni dostop":"Omejen dostop"}</p><p className="text-sm font-medium">Naloženih računov: {list.filter(i=>i.user_id===e.id).length}</p><p className="text-sm mt-1"><span className={e.recently_active?"text-emerald-600 font-medium":"text-slate-500"}>{e.recently_active?"● Nedavno aktiven":"○ Ni nedavne aktivnosti"}</span></p><p className="text-xs text-slate-500">Zadnja prijava: {e.last_login?new Date(e.last_login).toLocaleString("sl-SI"):"Ni zabeležena"}</p><p className="text-xs text-slate-500">Zadnja aktivnost: {e.last_seen?new Date(e.last_seen).toLocaleString("sl-SI"):"Ni zabeležena"}</p>{nameEdit&&nameEdit.id===e.id&&<div className="mt-2 flex flex-wrap gap-2"><input className={inp} aria-label="Ime in priimek" maxLength={120} value={nameEdit.value} onChange={ev=>setNameEdit({id:e.id,value:ev.target.value})}/><button className={btnP} onClick={saveEmployeeName}>Shrani ime</button><button className={btnS} onClick={()=>setNameEdit(null)}>Prekliči</button></div>}</div><div className="flex flex-wrap gap-2"><button className={btnP} onClick={()=>showUserInvoices(e.id)}>Računi</button>{e.may_share&&e.active&&<button className={btnS} onClick={()=>changeSharedAccess([e.id],!e.shared_access)}>{e.shared_access?"Omeji dostop":"Omogoči skupni dostop"}</button>}<button className={btnS} onClick={()=>setNameEdit({id:e.id,value:e.display_name||""})}>Uredi ime</button>{e.id!==profile.id&&<button className={btnS} onClick={()=>{
              setEmployeeForm({...e,password:""});
              requestAnimationFrame(()=>document.getElementById("account-editor")?.scrollIntoView({block:"start"}));
            }}>{e.role==="stranka"?"Uredi dostop stranke":"Uredi"}</button>}</div></div>)}</section>}
        {tab === "minimax" && canMinimax && (
          <section className="space-y-6">
            <div><h1 className="text-2xl font-bold tracking-tight">Minimax</h1><p className="text-sm text-slate-500 mt-1">Stanje povezave, povezovanje podjetij in pregled prenosov.</p></div>
            <div className={`${card} p-5 flex flex-wrap items-center justify-between gap-4`}>
              <div className="flex items-start gap-3">
                <span className={`mt-1.5 h-2.5 w-2.5 rounded-full ${!dash ? "bg-slate-300" : dash.st.povezano ? "bg-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.2)]" : "bg-amber-500 shadow-[0_0_0_4px_rgba(245,158,11,0.2)]"}`} />
                <div className="space-y-1">
                  <div className="font-semibold">Povezava z Minimaxom</div>
                  <div className="text-sm text-slate-600 dark:text-slate-400">
                    {!dash ? "Preverjam …" : dash.st.povezano ? `Povezano${dash.st.organizacija ? ": " + dash.st.organizacija : ""}` : dash.st.sporocilo || "Ni povezano"}
                  </div>
                  {dash?.st?.sporocilo && dash.st.povezano && <div className="text-sm text-amber-600">{dash.st.sporocilo}</div>}
                  {dash?.st?.povezano&&<p className="text-sm">Povezanih podjetij: {dash.st.povezanih_podjetij??0}</p>}
                  {admin&&dash?.st?.manjkajo?.length>0&&<div className="text-sm space-y-1"><p>V Render → Environment dodaj manjkajoče poverilnice:</p><ul>{dash.st.manjkajo.map((k:string)=><li key={k}><code>{k}</code></li>)}</ul><a href="https://dashboard.render.com/web/srv-dc7snhp7lnhs7387la1g" target="_blank" rel="noopener noreferrer" className="underline">Odpri Render</a></div>}
                  {!admin&&dash&&!dash.st.povezano&&<p className="text-sm">Za nastavitev povezave se obrni na Domna.</p>}
                </div>
              </div>
              <button className={btnS} onClick={loadDash}><Ico n="refresh" c="w-4 h-4" />Preveri povezavo</button>
            </div>
            <div className={card+" p-5 space-y-3"}>
              <h2 className="font-semibold">Podjetja in organizacije Minimax</h2>
              {admin&&<><p className="text-sm text-slate-500">Poveži podjetje s pravo organizacijo. Enkratna nastavitev ne zahteva povezovanja uporabnikov portala.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm">Podjetje v Račun AI<select className={inp} value={mappingClient} onChange={e=>{setMappingClient(e.target.value);setMappingOrg(clients.find(c=>String(c.id)===e.target.value)?.minimax_org||"");}}><option value="">Izberi podjetje</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                <label className="text-sm">Organizacija v Minimaxu<select className={inp} value={mappingOrg} disabled={!dash?.st?.povezano} onChange={e=>setMappingOrg(e.target.value)}><option value="">Izberi organizacijo</option>{(dash?.st?.organizacije||[]).map((o:any)=><option key={o.id} value={o.id}>{o.ime} (ID {o.id})</option>)}</select></label>
              </div><button className={btnP} disabled={!dash?.st?.povezano||!mappingClient||!mappingOrg||mappingBusy} onClick={saveMinimaxMapping}>{mappingBusy?"Povezujem …":"Poveži podjetje"}</button></>}
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">{clients.map(c=><div key={c.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm"><span>{c.name}</span><span className={c.minimax_org?"text-teal-700 dark:text-teal-400":"text-slate-500"}>{c.minimax_org?"Povezava nastavljena · ID "+c.minimax_org:"Ni povezano"}</span></div>)}</div>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {dash && ([["Prepoznani računi", "prepoznani", "file", "text-teal-600 bg-teal-50 dark:bg-teal-500/10 dark:text-teal-300"], ["Prejeti", "prejeti", "download", "text-indigo-600 bg-indigo-50 dark:bg-indigo-500/10 dark:text-indigo-300"],
                ["Izdani", "izdani", "upload", "text-violet-600 bg-violet-50 dark:bg-violet-500/10 dark:text-violet-300"], ["Preneseni osnutki", "knjizeni", "check", "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-300"],
                ["V nabiralniku", "nabiralnik", "send", "text-teal-600 bg-teal-50 dark:bg-teal-500/10 dark:text-teal-300"], ["Čakajo na potrditev", "cakajo", "refresh", "text-amber-600 bg-amber-50 dark:bg-amber-500/10 dark:text-amber-300"], ["Neuspešni prenosi", "neuspesni", "alert", "text-red-600 bg-red-50 dark:bg-red-500/10 dark:text-red-300"]] as const).map(([l, k, ic, tone]) => (
                <div key={k} className={`${card} p-4 flex items-center gap-4`}>
                  <div className={`grid h-11 w-11 place-items-center rounded-xl ${tone}`}><Ico n={ic} /></div>
                  <div><div className="text-2xl font-bold leading-none tracking-tight">{dash.stats[k]}</div><div className="mt-1 text-xs text-slate-500">{l}</div></div>
                </div>))}
            </div>
            <div className={`${card} overflow-hidden`}>
              <div className="border-b border-slate-200/80 dark:border-slate-800 px-5 py-3.5 font-semibold">Zgodovina prenosov</div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800/50"><th className="px-5 py-2.5 font-semibold">Čas</th><th className="px-3 font-semibold">Račun</th><th className="px-3 font-semibold">Stanje</th><th className="px-3 font-semibold">Opomba</th></tr></thead>
                  <tbody>{(dash?.hist || []).map((h: any) => (
                    <tr key={h.id} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="whitespace-nowrap px-5 py-3 text-slate-600 dark:text-slate-400">{new Date(h.cas + "Z").toLocaleString("sl-SI")}</td>
                      <td className="px-3 break-all">{h.racun}</td>
                      <td className="px-3"><Chip s={h.status === "ok" ? (h.kind==="nabiralnik"?"V nabiralniku Minimax":"Osnutek v Minimaxu") : h.status==="pending"||h.status==="unknown"?"Preveri prenos":"Napaka"} /></td>
                      <td className="px-3 break-words text-slate-600 dark:text-slate-400">{h.napaka || (h.minimax_id ? `Minimax ID ${h.minimax_id}` : "")}</td></tr>))}
                  </tbody>
                </table>
                {dash && !dash.hist.length && <p className="px-5 py-8 text-center text-sm text-slate-500">Prenosov še ni.</p>}
              </div>
            </div>
          </section>)}

        {tab === "racuni" && (<>
          <div><h1 className="text-2xl font-bold tracking-tight">{clientId?"📁 "+(clients.find(c=>String(c.id)===clientId)?.name||"Mapa podjetja"):"Računi"}</h1><p className="text-sm text-slate-500 mt-1">Naložite dokumente, preverite prebrane podatke in pripravite izvoz.</p>{clientId&&<button type="button" className="text-sm text-teal-700 underline mt-2" onClick={()=>{setClientId("");setChecked(new Set());setSel(null);setPrev(null);setDirty(false);}}>Prikaži vse račune</button>}</div>
          <section
            onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={e => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}
            className={`${card} drop border-2 border-dashed p-8 text-center transition ${over ? "border-teal-500 bg-teal-50/60 dark:bg-teal-500/5" : "border-slate-300 dark:border-slate-700"}`}>
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-teal-50 text-teal-600 dark:bg-teal-500/10 dark:text-teal-300"><Ico n="upload" c="w-7 h-7" /></div>
            <p className="mt-4 font-semibold">{batchPending > 0 ? "Obdelava računov …" : "Povlecite račune sem ali jih izberite"}</p>
            <p className="mt-1 text-sm text-slate-500">Do {MAX_BATCH} datotek naenkrat · PDF, JPG, PNG ali WEBP · do 50 MB na datoteko</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <label className={btnP}><Ico n="file" c="w-4 h-4" />Izberi datoteke<input hidden type="file" multiple accept="application/pdf,image/*" disabled={batchActive || !canEdit} onChange={e => { upload(e.currentTarget.files); e.currentTarget.value = ""; }} /></label>
              <label className={btnS}><Ico n="camera" c="w-4 h-4" />Fotografiraj<input hidden type="file" accept="image/*" capture="environment" disabled={batchActive || !canEdit} onChange={e => { upload(e.currentTarget.files); e.currentTarget.value = ""; }} /></label>
            </div>
            {canEdit&&<div className="flex justify-center gap-2 flex-wrap mt-3">
              <label className={btnS}>Uvozi ZIP<input type="file" hidden accept=".zip" disabled={busy||batchActive} onChange={async e=>{
                const file=e.target.files?.[0];e.target.value=""
                if(!file)return
                const body=new FormData()
                body.append("file",file)
                if(clientId)body.append("client_id",clientId)
                setBusy(true)
                try{
                  const rows=await (await api("/invoices/archive",{method:"POST",body})).json()
                  setMsg("V čakalni vrsti: "+rows.filter((r:any)=>r.id).length+" / "+rows.length)
                  await load()
                }catch(e){setMsg(String(e))}finally{setBusy(false)}
              }}/></label>
              <label className={btnS}>Razdeli PDF<input hidden type="file" accept=".pdf" disabled={busy||batchActive} onChange={async e=>{
                const f=e.target.files?.[0];e.target.value=""
                if(!f)return
                try{
                  if(f.size>50*1024*1024)throw Error("Največ 50 MB.")
                  const {PDFDocument}=await import("pdf-lib")
                  const source=await PDFDocument.load(await f.arrayBuffer())
                  const total=source.getPageCount()
                  const body=new FormData()
                  body.append("file",f)
                  let pagesFound:number[]=[]
                  try{pagesFound=(await (await api("/scan/pdf",{method:"POST",body})).json()).pages}catch{/* manual fallback */}
                  const cuts=prompt("PDF ima "+total+" strani. Preveri predlagane začetne strani drugih računov ali vpiši svoje (npr. 3,5).",pagesFound.join(","))
                  if(!cuts)return
                  const pages=[1,...cuts.split(",").map(Number),total+1]
                  if(pages.length>MAX_BATCH+1||pages.some((p,i)=>!Number.isInteger(p)||(i>0&&p<=pages[i-1])))throw Error("Neveljavne meje računov.")
                  const files:File[]=[]
                  let bytes=0
                  for(let j=1;j<pages.length;j++){
                    const pdf=await PDFDocument.create()
                    const indices=Array.from({length:pages[j]-pages[j-1]},(_,k)=>pages[j-1]-1+k)
                    for(const page of await pdf.copyPages(source,indices))pdf.addPage(page)
                    const data=await pdf.save()
                    bytes+=data.length
                    if(bytes>100*1024*1024)throw Error("Skupaj največ 100 MB.")
                    files.push(new File([new Uint8Array(data)],f.name.slice(0,-4)+"-"+j+".pdf",{type:"application/pdf"}))
                  }
                  if(localStorage.getItem("tok")===tok)upload(files)
                }catch(e){setMsg(String(e))}
              }}/></label>
            </div>}
            {canEdit&&<MultiPageScan key={tok} disabled={batchActive||!canEdit} onPDF={pdf=>{if(localStorage.getItem("tok")===tok&&!processing.current)upload([pdf]);}}/>}
            <label className="mt-4 inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={backgroundOCR} disabled={batchActive} onChange={e=>setBackgroundOCR(e.target.checked)}/> OCR na strežniku po nalaganju</label>
            {backgroundOCR&&<p className="text-xs text-slate-500 mt-1">Ko so vsi dokumenti sprejeti, lahko zapreš brskalnik. Rezultati se prikažejo v seznamu računov.</p>}
            {batch.length > 0 && <div className="mx-auto mt-4 max-w-md rounded-xl border border-slate-200 p-3 text-left text-sm dark:border-slate-700">
              <div role="status">
                <p className="font-semibold tabular-nums">Prebrano {batchRead} od {batch.length}</p>
                {batchPending > 0 && <span className="text-slate-500">V čakanju ali obdelavi: {batchPending}</span>}
                {batchFailed > 0 && <span className="ml-2 text-red-700 dark:text-red-400">Neuspešno: {batchFailed}</span>}
              </div>
              <progress aria-label="Prebrani dokumenti v tem paketu" value={batchRead} max={batch.length} className="mt-2 block h-2 w-full accent-teal-600" />
              {batchActive && <p className="mt-2 text-xs text-slate-500">Med nalaganjem pustite zavihek odprt.</p>}
              {batchResults.map((item, index) => item.ocr === "failed" && <div key={index} className="mt-2 break-words">
                <span>{item.file.name} · {item.error}</span>{" "}
                <button className={btnS} disabled={batchActive || !canEdit} onClick={() => processBatch(batch.map((row, i) => i === index ? {...row, saved: item.saved} : row), [index])}>Poskusi ponovno</button>
              </div>)}
            </div>}
          </section>

          <div className={`${card} p-4 grid sm:grid-cols-3 gap-3`}><input className={inp} aria-label="Išči račune" placeholder="Išči račun, kupca, dobavitelja" value={search} onChange={e=>setSearch(e.target.value)}/><select className={inp} value={clientId} onChange={e=>setClientId(e.target.value)}><option value="">Vse stranke / samodejni predlog</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><select className={inp} value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">Vsi statusi</option>{Array.from(new Set(list.map(i=>i.stanje))).map(x=><option key={x}>{x}</option>)}</select><input className={inp} type="month" value={month} onChange={e=>setMonth(e.target.value)}/><select className={inp} value={employeeFilter} onChange={e=>setEmployeeFilter(e.target.value)}><option value="">Vsi zaposleni</option>{team.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select><select aria-label="Vrsta računa" className={inp} value={kindFilter} onChange={e=>setKindFilter(e.target.value)}><option value="">Vse vrste računov</option><option value="prejeti">Prejeti</option><option value="izdani">Izdani</option><option value="dokument">Drugi dokumenti</option><option value="bancni_izpisek">Bančni izpiski</option><option value="neznano">Nejasna vrsta</option><option value="neznan">Nerazvrščeni</option></select><button className={btnS} onClick={downloadCsv}>Izvoz Excel (.xlsx)</button></div>
          <nav className="flex flex-wrap gap-2" aria-label="Kategorije dokumentov">
            {[["","Vsi"],["prejeti","Prejeti računi"],["izdani","Izdani računi"],["bancni_izpisek","Bančni izpiski"],["dokument","Drugi dokumenti"],["neznan","Neopredeljeni računi"],["neznano","Neznana vrsta"]].map(([value,label])=><button key={value} className={value===kindFilter?btnP:btnS} onClick={()=>{setKindFilter(value);setPage(0)}}>{label}</button>)}
          </nav>
          <div className="grid items-start gap-6 lg:grid-cols-[16rem_1fr]">
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={btnS} disabled={busy || downloading || !filtered.length} onClick={toggleVisibleDocuments}>
                  {allVisibleChecked ? "Odstrani vse kljukice" : "Izberi vse dokumente"}
                </button>
                {!scanner&&<button type="button" className={btnP} disabled={busy || downloading || !selectedDocuments.length} onClick={downloadSelected}>
                <Ico n="download" c="w-4 h-4" />{downloading ? "Pripravljam ZIP …" : `Prenesi izbrane dokumente (${selectedDocuments.length})`}
                </button>}
                {canApprove && <button type="button" className={`${btnS} text-red-700 dark:text-red-400`} disabled={busy || downloading || batchActive || !selectedDocuments.length} onClick={deleteSelected}>
                  Trajno izbriši izbrane
                </button>}
              </div>
              {exportNotice(null)}
              {canEdit && selectedDocuments.length > 0 && (
                <div className="space-y-2">
                  <label className={lbl} htmlFor="bulk-document-kind">Vrsta izbranih dokumentov</label>
                  <select id="bulk-document-kind" className={inp} value={bulkKind} disabled={busy || downloading} onChange={e=>setBulkKind(e.target.value)}>
                    <option value="">Izberi vrsto</option>
                    {Object.entries(typeNames).map(([key,label])=><option key={key} value={key}>{label}</option>)}
                  </select>
                  <button type="button" className={btnS} disabled={busy || downloading || dirty || !bulkKind} onClick={changeSelectedKind}>
                    Nastavi vrsto ({selectedDocuments.length})
                  </button>
                  {admin&&<button className={btnS} disabled={busy||dirty} onClick={async()=>{
                    const rows=selectedDocuments.filter(i=>i.status==="pregled"&&!i.warnings.length&&(!i.data.vrsta_dokumenta||i.data.vrsta_dokumenta==="racun"))
                    if(!rows.length||!confirm("Potrdi izbrane račune brez opozoril ("+rows.length+")?"))return
                    setBusy(true)
                    let done=0
                    try{
                      for(const i of rows){
                        if(localStorage.getItem("tok")!==tok)break
                        try{await jpost("/invoices/"+i.id,{data:i.data,revision:i.revision,confirm:true,acknowledge:false},"PUT");done++}
                        catch{continue}
                      }
                      await load()
                      setMsg("Potrjeno "+done+" od "+selectedDocuments.length+". Preostale preverite posamično.")
                    }finally{setBusy(false)}
                  }}>Potrdi brez opozoril</button>}
                  {dirty && <p className="text-xs text-slate-500">Najprej shrani ali zavrzi odprte spremembe.</p>}
                </div>
              )}
            <ul className="space-y-2">
              <li className="flex items-center flex-wrap gap-2 text-sm">
                <select aria-label="Razvrsti" value={order} onChange={e=>{setOrder(e.target.value);setPage(0)}}>
                  <option value="latest">Najnovejši</option><option value="old">Najstarejši</option><option value="name">Ime datoteke</option>
                </select>
                <button className={btnS} disabled={!currentPage} onClick={()=>setPage(currentPage-1)}>←</button>
                {currentPage+1} / {lastPage+1}
                <button className={btnS} disabled={currentPage>=lastPage} onClick={()=>setPage(currentPage+1)}>→</button>
              </li>
              {!filtered.length && <li className={`${card} p-6 text-center text-sm text-slate-500`}>Za izbrane filtre ni računov.</li>}
              {filtered.slice(currentPage*30,currentPage*30+30).map(i => (
                <li key={i.id} className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 shrink-0" aria-label={`Izberi dokument ${i.filename} (#${i.id})`} checked={checked.has(i.id)} disabled={busy || downloading} onChange={e => {
                  const selected = e.currentTarget.checked;
                  setChecked(previous => {
                    const next = new Set(previous);
                    if (selected) next.add(i.id); else next.delete(i.id);
                    return next;
                  });
                }} /><button onClick={() => pick(i)} className={`flex w-full items-center gap-3 rounded-2xl border bg-white p-3.5 text-left shadow-sm transition hover:shadow dark:bg-slate-900 ${sel?.id === i.id ? "border-teal-500 ring-2 ring-teal-500/20" : "border-slate-200/80 dark:border-slate-800"}`}>
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-sm font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{ini(get(i.data, "dobavitelj.naziv"))}</div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{get(i.data, "dobavitelj.naziv") || i.filename}</div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-slate-500"><span className="truncate">{get(i.data, "stevilka_racuna") || "brez številke"}</span><span className="font-medium text-slate-700 dark:text-slate-300">{eur(get(i.data, "skupaj_bruto"))}</span></div>
                    <p className="text-xs text-slate-500 mt-1">Naložil: {i.user_name||`Uporabnik #${i.user_id}`}{i.reviewer&&" · Pregledal "+i.reviewer}</p>{!i.client_id&&i.suggested_client&&<p className="text-xs text-teal-700 dark:text-teal-300">Predlog stranke: {i.suggested_client.name}</p>}<div className="mt-2"><Chip s={i.stanje} /></div>
                  </div>
                </button></li>))}
            </ul>
            </div>

            {sel ? (
              <section className={`${card} space-y-5 p-5 sm:p-6`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0"><h2 className="text-lg font-bold tracking-tight">{get(d, "dobavitelj.naziv") || typeNames[documentKind]}</h2><p className="mt-0.5 break-all text-xs text-slate-500">{sel.filename} · Naložil: {sel.user_name||`Uporabnik #${sel.user_id}`}</p></div>
                  <Chip s={sel.stanje} />
                </div>
                {stale&&<div className="rounded-xl bg-amber-50 p-3 text-amber-800 text-sm">Sodelavec je medtem spremenil račun. Tvoje spremembe niso prepisane. <button className={btnS} onClick={()=>{if(latest&&(!dirty||window.confirm("Zavrzi svoje neshranjene spremembe in naloži trenutno verzijo?"))){setDirty(false);setSel(latest);setPrev(null);}}}>Naloži zadnjo verzijo</button></div>}
                {duplicates.length>0&&<div role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                  <strong>Možen dvojnik</strong>
                  <p>Isti dobavitelj in številka računa sta tudi na: {duplicates.map(item=>`#${item.id} ${item.filename}${item.status==="arhiviran"?" (arhiviran)":""}`).join(", ")}.</p>
                </div>}
                {sel.napaka && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">Zadnja napaka: {sel.napaka}</div>}
                {sel.warnings.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    <div className="mb-1 flex items-center gap-2 font-semibold"><Ico n="alert" c="w-4 h-4" />Za pregled</div>
                    <ul className="list-disc space-y-0.5 pl-5">{sel.warnings.map(w => <li key={w}>{w}</li>)}</ul>
                  </div>)}
                {canEdit && !sel.client_id && !locked && !dirty && suggestion && suggestion.invoiceId===sel.id && <div className="rounded-lg border border-teal-200 bg-teal-50 text-teal-900 p-3 space-y-2"><p className="font-semibold">Predlagana poslovna stranka: {suggestion.name}</p><p className="text-sm">Davčna številka: {suggestion.tax}. Pred dodelitvijo preveri original in kupca/dobavitelja.</p><button className={btnP} disabled={busy} onClick={async()=>{if(!window.confirm("Potrjuješ dodelitev dokumenta tej stranki?"))return;setBusy(true);try{const result=await (await jpost(`/invoices/${sel.id}/assign`,{client_id:suggestion.id,revision:sel.revision})).json();setSel(result);setSuggestion(null);await load();}catch(e:any){setMsg(e.message);}finally{setBusy(false);}}}>Potrdi predlagano stranko</button></div>}
                {admin && !sel.client_id && !locked && clients.length>0 && <select className={inp} defaultValue="" onChange={async e=>{if(!e.target.value)return;try{setSel(await (await jpost(`/invoices/${sel.id}/assign`,{client_id:Number(e.target.value),revision:sel.revision})).json());await load();}catch(e:any){setMsg(e.message);}}}><option value="">Dodeli obstoječi račun poslovni stranki</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}
                {documentKind==="racun"&&canConfirm&&sel.client_id&&<div className="rounded-lg border border-slate-200 p-3 space-y-2 dark:border-slate-700"><label className={lbl}>Interni predlog konta (ni knjiženje)</label><input className={inp} inputMode="numeric" maxLength={12} value={String(d.interni_konto||"")} disabled={locked||busy} onChange={e=>{setDirty(true);setSel({...sel,data:set(d,"interni_konto",e.target.value.replace(/[^0-9]/g,""))});setPrev(null);}}/><p className="text-xs text-slate-500">Ročni računovodski predlog za ta račun. Ne pošilja se v Minimax.</p></div>}
                {documentKind==="racun"&&canEdit&&!locked&&hints.some(h=>h.invoiceId===sel.id&&h.revision===sel.revision)&&<div className="rounded-lg border border-teal-200 p-3 space-y-2"><h3 className="font-semibold">Predlogi iz potrjenih računov istega dobavitelja</h3><p className="text-xs text-slate-500">Predlog ni dokaz za trenutni račun. Preveri original; nič se ne spremeni samodejno.</p>{hints.filter(h=>h.invoiceId===sel.id&&h.revision===sel.revision&&(h.field!=="interni_konto"||canConfirm)).map(h=><div key={h.field} className="flex flex-wrap gap-2 items-center text-sm"><span>{FIELDS.find(([p])=>p===h.field)?.[1]||"Interni konto"}: <b>{h.value}</b> · {h.samples} potrjenih računov</span><button className={btnS} disabled={busy} onClick={()=>{setSel({...sel,data:set(d,h.field,h.value)});setDirty(true);setPrev(null);setHints(old=>old.filter(x=>x.field!==h.field));}}>Uporabi predlog</button></div>)}</div>}
                <label className="block max-w-xs">Vrsta dokumenta
                  <select className={inp} value={documentKind} disabled={locked||busy} onChange={e=>{
                    setSel({...sel,data:{...d,vrsta_dokumenta:e.target.value}});
                    setDirty(true);setPrev(null);
                  }}>{Object.entries(typeNames).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
                </label>
                <div className="grid gap-4 xl:grid-cols-2 items-start">
                {docUrl&&<div className="rounded-xl overflow-hidden border border-slate-200"><p className="p-2 text-sm font-semibold">Originalni dokument</p>{sel.mime==="application/pdf"?<iframe title="Originalni račun" src={docUrl} className="w-full h-[620px]"/>:<img src={docUrl} alt="Originalni račun" className="max-h-[450px] w-full object-contain"/>}</div>}
                {documentKind==="racun"&&<div className="grid gap-4 sm:grid-cols-2">
                  {FIELDS.map(([p, l]) => (
                    <div key={p}><label className={lbl}>{l}</label>
                      <input className={inp+(["nizko","low","srednje"].includes(d.ocr_polja?.[p]?.zaupanje)?" ring-2 ring-amber-400":"")} value={String(get(d, p))} disabled={locked||busy} onChange={e => {setDirty(true);setPrev(null);setSel({ ...sel, data: set(sel.data, p, e.target.value) });}} />{d.ocr_polja?.[p]&&<p className="text-xs text-slate-500">AI ocena: {d.ocr_polja[p].zaupanje} · stran {d.ocr_polja[p].stran||"?"}{d.ocr_polja[p].izvor && <span className="block break-words">Vir po oceni AI: {String(d.ocr_polja[p].izvor)}</span>}</p>}</div>))}
                </div>}
                </div>
                {documentKind==="racun"&&<>
                <div className="grid gap-3 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/50 sm:grid-cols-3">
                  {AMOUNTS.map(([p, l]) => (
                    <div key={p}><label className={lbl}>{l}</label>
                      <input className={`${inp} font-semibold tabular-nums`} value={String(get(d, p))} disabled={locked||busy} onChange={e => {setDirty(true);setPrev(null);setSel({ ...sel, data: set(sel.data, p, e.target.value) });}} /></div>))}
                </div>
                {[["ddv_razclenitev",["stopnja","osnova","ddv"]],["postavke",["opis","kolicina","cena","znesek","ddv_stopnja"]]].map(([key,fields])=>{const k=key as string;const fs=fields as string[];return <div key={k} className="space-y-2"><h3 className="font-bold">{k==="postavke"?"Postavke računa":"Razčlenitev DDV"}</h3>{(d[k]||[]).map((r:any,n:number)=><div key={n} className="grid sm:grid-cols-2 gap-2 border rounded-xl p-2">{fs.map(f=><label key={f} className="text-xs">{f}<input className={inp} disabled={locked||busy} value={r[f]??""} onChange={e=>{const a=structuredClone(d[k]);a[n][f]=e.target.value;setDirty(true);setSel({...sel,data:{...d,[k]:a}});setPrev(null);}}/></label>)}{!locked&&<button className={btnS} onClick={()=>{setDirty(true);setSel({...sel,data:{...d,[k]:d[k].filter((_:any,j:number)=>j!==n)}});setPrev(null);}}>Odstrani vrstico</button>}</div>)}{!locked&&<button className={btnS} onClick={()=>{setDirty(true);setSel({...sel,data:{...d,[k]:[...(d[k]||[]),{}]}});setPrev(null);}}>Dodaj vrstico</button>}</div>;})}
                </>}
                {documentKind==="bancni_izpisek"&&<StatementEditor value={d.izpisek} disabled={locked||busy} onChange={value=>{
                  setDirty(true);setSel({...sel,data:{...d,izpisek:value}});
                }}/>}
                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <button className={btnS} disabled={locked||busy} onClick={() => save(false).catch(e => setMsg(e.message))}><Ico n="save" c="w-4 h-4" />Shrani</button>
                  {documentKind==="racun" && !locked && canMinimax && <button className={btnP} disabled={busy} onClick={openPreview}><Ico n="send" c="w-4 h-4" />Pregled pred prenosom v Minimax</button>}
                  {documentKind==="racun"&&!locked&&canMinimax&&sel.vrsta==="prejeti"&&clients.some(c=>c.id===sel.client_id&&c.minimax_org)&&<button className={btnS} disabled={busy||dirty} onClick={sendInbox}><Ico n="send" c="w-4 h-4"/>Potrdi in pošlji v nabiralnik Minimax</button>}
                  {!locked&&<button className={btnS} disabled={busy} onClick={()=>{if(window.confirm("Ponovni OCR prepiše trenutne podatke. Nadaljujem?"))invoiceAction("retry");}}>Ponovni OCR</button>}
                  {documentKind==="racun"&&!locked&&canConfirm&&<button className={btnS} onClick={()=>{if(window.confirm("Potrjujem pregled originala, podatkov in opozoril."))save(true).catch(e=>setMsg(e.message));}}>Potrdi račun</button>}
                  {!scanner&&<button className={btnS} disabled={dirty || busy || downloading} onClick={exportZip}><Ico n="download" c="w-4 h-4" />{downloading?"Pripravljam prenos …":documentKind==="dokument"?"Prenesi PDF":"Izvozi PDF in XML"}</button>}
                  {canApprove&&sel.status==="arhiviran"?<button className={btnS} onClick={()=>invoiceAction("restore")}>Obnovi</button>:canApprove&&<button className="ml-auto inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10" onClick={()=>remove().catch(e=>setMsg(e.message))}><Ico n="trash" c="w-4 h-4" />Arhiviraj</button>}
                </div>

                {!dirty && exportNotice(sel.id)}
                {!scanner && dirty && documentKind==="bancni_izpisek" && <p className="text-sm text-slate-500">Pred izvozom shrani spremembe izpiska.</p>}

                {prev && canMinimax && (
                  <div className="space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 dark:border-indigo-500/30 dark:bg-indigo-500/5">
                    <div className="flex items-center gap-2 font-semibold"><Ico n="link" c="w-5 h-5 text-indigo-600" />Pregled pred prenosom</div>
                    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                      {([["Vrsta računa", prev.vrsta], ["Dobavitelj", get(d, "dobavitelj.naziv")], ["Številka", get(d, "stevilka_racuna")],
                        ["Datum / zapadlost", `${get(d, "datum_racuna")} / ${get(d, "datum_zapadlosti") || "—"}`], ["Neto", eur(get(d, "skupaj_neto"))],
                        ["DDV", eur(get(d, "skupaj_ddv"))], ["Skupaj", eur(get(d, "skupaj_bruto"))],
                        ["Stranka v Minimaxu", stranka?.customer ? `najdena (${stranka.customer.Name})` : stranka ? "ni najdena" : "—"]] as [string, string][]).map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-3 border-b border-indigo-100 py-1.5 dark:border-indigo-500/10"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium">{v}</dd></div>))}
                    </dl>
                    {prev.akcija && <p className="text-sm text-slate-700 dark:text-slate-300">Predvidena akcija: {prev.akcija}</p>}
                    {prev.podvojen && <div className="flex gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300"><Ico n="alert" c="w-4 h-4 mt-0.5 shrink-0" />{prev.podvojen}</div>}
                    {prev.opozorila?.map((o: string) => <div key={o} className="flex gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200"><Ico n="alert" c="w-4 h-4 mt-0.5 shrink-0" />{o}</div>)}
                    {needPartner && !blocked && (
                      <div className="space-y-2">
                        {(stranka?.kandidati || []).map((c: any) => (
                          <label key={c.CustomerId} className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-3 text-sm dark:bg-slate-900 ${choice.id === c.CustomerId ? "border-teal-500 ring-2 ring-teal-500/20" : "border-slate-200 dark:border-slate-700"}`}>
                            <input type="radio" name="st" className="mt-1" checked={choice.id === c.CustomerId} onChange={() => setChoice({ create: false, id: c.CustomerId })} />
                            <span>Uporabi obstoječo: <b>{c.Name}</b> <span className="text-slate-500">({c.TaxNumber || "brez dav. št."}, {c.City})</span></span></label>))}
                        <label className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-3 text-sm dark:bg-slate-900 ${choice.create ? "border-teal-500 ring-2 ring-teal-500/20" : "border-slate-200 dark:border-slate-700"}`}>
                          <input type="radio" name="st" className="mt-1" checked={choice.create} onChange={() => setChoice({ create: true, id: null })} />
                          <span>Ustvari novo stranko v Minimaxu <span className="text-slate-500">(po davčni številki)</span></span></label>
                      </div>)}
                    <p className="text-xs text-slate-500">Račun se v Minimaxu ustvari kot osnutek. Vrstice, konte in DDV nastavitve dopolni računovodja.</p>
                    <div className="flex flex-wrap gap-2">
                      <button className={btnP} disabled={!canPush || busy} onClick={push}><Ico n="check" c="w-4 h-4" />Potrdi in prenesi osnutek</button>
                      <button className={btnS} onClick={() => setPrev(null)}>Uredi podatke</button>
                    </div>
                  </div>)}
              </section>
            ) : (
              <section className={`${card} hidden place-items-center p-12 text-center text-sm text-slate-500 lg:grid`}>
                <div><div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800"><Ico n="file" /></div>Izberite račun s seznama, da vidite podrobnosti.</div>
              </section>)}
          </div>
        </>)}
      </main>
      <Footer />
    </div>);
}
