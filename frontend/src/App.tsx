import { useEffect, useState, useRef } from "react";

type Inv = { id: number; revision: number; client_id: number | null; user_id: number; user_name?: string; created: string; mime: string; filename: string; status: string; stanje: string; vrsta: string; data: any; warnings: string[]; napaka?: string | null; minimax_id?: string | null; routing?: {status?: string; reason?: string; company_name?: string} };

type Prefs = { theme: "light"|"dark"|"system"; density: "comfortable"|"compact"; accent: "petrol"|"blue"|"plum" };
const defaults: Prefs = {theme:"light",density:"comfortable",accent:"petrol"};
const ICON: Record<string, string> = {
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8m8-7.87a4 4 0 0 1 0 7.75",
  building: "M3 21h18M5 21V4h10v17m0-11h4v11M9 8h2m-2 4h2m-2 4h2",
  settings: "M4 7h16M4 17h16M8 4v6m8 4v6",
  arrow: "M5 12h14m-6-6 6 6-6 6",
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
  "Pripravljen za prenos": ["bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/20", "bg-blue-500"],
  "Osnutek v Minimaxu": ["bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20", "bg-emerald-500"],
  "V nabiralniku Minimax": ["bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20", "bg-emerald-500"],
  "Napaka": ["bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-400/20", "bg-red-500"],
};
const get = (o: any, p: string) => p.split(".").reduce((a, k) => a?.[k], o) ?? "";
const set = (o: any, p: string, v: string) => {
  const c = structuredClone(o ?? {}); const ks = p.split("."); let t = c;
  ks.slice(0, -1).forEach(k => (t = t[k] ??= {})); t[ks[ks.length - 1]] = v === "" ? null : v; return c;
};
const eur = (v: any) => { const n = Number(String(v).replace(",", ".")); return v === "" || v == null || isNaN(n) ? "—" : n.toLocaleString("sl-SI", { style: "currency", currency: "EUR" }); };
const ini = (s: string) => (String(s || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("") || "?").toUpperCase();

const inp = "control";
const btnP = "button button-primary";
const btnS = "button button-secondary";
const card = "surface";
const lbl = "field-label";

const Chip = ({ s }: { s: string }) => {
  const [c, d] = CHIP[s] || ["", "bg-slate-400"];
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap ${c}`}><span className={`h-1.5 w-1.5 rounded-full ${d}`} />{s}</span>;
};
const Logo = () => (
  <div className="brand"><div className="brand-mark"><Ico n="file" c="w-5 h-5" /></div>
    <div><div className="brand-name">Račun AI</div><div className="brand-caption">RAČUNOVODSKI SERVIS</div></div>
  </div>
);
const Footer = () => (
  <footer className="py-6 text-center text-xs text-slate-500 dark:text-slate-500">Program je v lasti družbe Računovodski servis Domen © 2026</footer>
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

export default function App() {
  const [tok, setTok] = useState(localStorage.getItem("tok"));
  const [tab, setTab] = useState<"racuni" | "minimax" | "dashboard" | "clients" | "employees" | "audit" | "profile">("dashboard");
  const [prefsDraft, setPrefsDraft] = useState<Prefs | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [register, setRegister] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [mobileReview, setMobileReview] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const workspaceTop = useRef<HTMLElement>(null);
  const [list, setList] = useState<Inv[]>([]);
  const [sel, setSel] = useState<Inv | null>(null);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false); const [over, setOver] = useState(false);
  const [em, setEm] = useState(""); const [pw, setPw] = useState(""); const [code, setCode] = useState("");
  const [prev, setPrev] = useState<any>(null);
  const [choice, setChoice] = useState<{ create: boolean; id: number | null }>({ create: false, id: null });
  const [dash, setDash] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [ownName, setOwnName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [clients, setClients] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [team, setTeam] = useState<{id:number;name:string}[]>([]);
  const [auditActor,setAuditActor]=useState("");
  const [syncTime,setSyncTime]=useState("");
  const [syncError,setSyncError]=useState(false);
  const [dbType,setDbType]=useState("");
  const [dirty,setDirty]=useState(false);
  const syncGeneration=useRef(0);
  const [userSearch, setUserSearch] = useState("");
  const [userStatus, setUserStatus] = useState("");
  const [events, setEvents] = useState<any[]>([]);
  const [overview, setOverview] = useState<any>(null);
  const [clientId, setClientId] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [month, setMonth] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [docUrl, setDocUrl] = useState("");
  const [companyForm, setCompanyForm] = useState<any>({name:"",tax:"",registration:"",address:"",contact:"",minimax_org:""});
  const [employeeForm, setEmployeeForm] = useState<any>({email:"",display_name:"",password:"",role:"zaposleni",active:true,clients:[]});
  const [nameEdit, setNameEdit] = useState<{id:number;value:string}|null>(null);
  const admin = profile?.role === "admin";
  const canApprove = admin || profile?.role === "racunovodja";
  const canEdit = canApprove || profile?.role === "zaposleni";
  const activePrefs: Prefs = {...defaults,...profile?.preferences};
  const prefs = prefsDraft || activePrefs;
  const [systemDark, setSystemDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {const media=matchMedia("(prefers-color-scheme: dark)");const update=()=>setSystemDark(media.matches);media.addEventListener("change",update);return()=>media.removeEventListener("change",update);},[]);
  const appearance = tok ? prefs : defaults;
  useEffect(() => {
    const dark=appearance.theme==="dark"||(appearance.theme==="system"&&systemDark);
    document.documentElement.classList.toggle("dark",dark);
    document.documentElement.dataset.accent=appearance.accent;
    document.documentElement.dataset.density=appearance.density;
  },[appearance.theme,appearance.accent,appearance.density,systemDark]);
  const navigate = (next:typeof tab) => {if(next===tab)return;if(dirty&&!window.confirm("Zavrzi neshranjene spremembe računa?"))return; if(dirty){setSel(null);setPrev(null);setDirty(false);} if(tab==="profile")setPrefsDraft(null);setMobileReview(false);setTab(next);window.scrollTo({top:0});};


  const logout = () => { setPrefsDraft(null);setMobileReview(false);setRegister(false);setPw("");setCode("");setMsg(""); localStorage.removeItem("tok"); setTok(null); setList([]); setSel(null); setPrev(null); setProfile(null); setOwnName(""); setClients([]); setEmployees([]); setTeam([]); setAuditActor(""); setSyncTime(""); setSyncError(false); setDbType(""); setDirty(false); setEmployeeFilter(""); syncGeneration.current++; setUserSearch(""); setUserStatus(""); setNameEdit(null); setEvents([]); setOverview(null); setDash(null); setClientId(""); setTab("dashboard"); };
  const api = async (path: string, opt: RequestInit = {}) => {
    const r = await fetch("/api" + path, { ...opt, headers: { ...(opt.headers || {}), ...(tok ? { Authorization: "Bearer " + tok } : {}) } });
    if (r.status === 401 && tok && localStorage.getItem("tok")===tok) logout();
    if (!r.ok) {const detail=(await r.json().catch(()=>({}))).detail;throw new Error(typeof detail==="string"?detail:(r.status===422?"Preveri vnesene podatke.":r.statusText));}
    return r;
  };
  const jpost = (path: string, body: any, method = "POST") =>
    api(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const load = async () => { const generation=++syncGeneration.current; const rows=await (await api("/invoices",{cache:"no-store"})).json(); if(generation===syncGeneration.current)setList(rows); };
  const loadDash = async () => {
    try {
      const [st, stats, hist] = await Promise.all([api("/minimax/status"), api("/minimax/stats"), api("/minimax/history")].map(p => p.then(r => r.json())));
      setDash({ st, stats, hist });
    } catch (e: any) { setMsg(e.message); }
  };
  const getJson = async (path: string) => (await api(path)).json();
  const refreshWorkspace = async () => { const p = await getJson("/me"); setProfile(p);setClients(await getJson("/clients")); };
  const saveOwnName = async () => { if (!ownName.trim() || savingName) return; setSavingName(true);setMsg("");try { const p = await (await jpost("/me/name",{display_name:ownName},"PUT")).json();setProfile(p);setOwnName("");await load(); } catch(e:any) {setMsg(e.message);} finally {setSavingName(false);} };
  const savePreferences = async () => {
    setSavingPrefs(true);setMsg("");
    try{const p=await (await jpost("/me/preferences",prefs,"PUT")).json();syncGeneration.current++;setProfile((old:any)=>({...old,...p,preferences:p.preferences||p}));setPrefsDraft(null);setMsg("✔ Nastavitve videza so shranjene.");}
    catch(e:any){setMsg(e.message);}finally{setSavingPrefs(false);}
  };
  useEffect(() => {
    if(!tok || busy)return;
    let cancelled=false,running=false;
    const refresh=async()=>{
      if(cancelled || running || document.visibilityState!=="visible")return;
      running=true; const generation=++syncGeneration.current;
      try {
        const path=`/workspace?view=${tab}${tab==="audit"&&auditActor?`&actor_id=${encodeURIComponent(auditActor)}`:""}`;
        const w=await (await api(path,{cache:"no-store"})).json();
        if(cancelled || generation!==syncGeneration.current)return;
        setProfile(w.profile);setClients(w.clients);setList(w.invoices);setSel(old=>old&&!w.invoices.some((i:Inv)=>i.id===old.id)?null:old);setOverview(w.overview);setTeam(w.team||[]);setDbType(w.database_type||"");
        if(w.events)setEvents(w.events);
        if(w.minimax)setDash((old:any)=>({st:old?.st||{povezano:false,sporocilo:"Preverjanje povezave…"},...w.minimax}));
        setSyncTime(new Date().toLocaleTimeString("sl-SI"));setSyncError(false);
      }catch{if(!cancelled)setSyncError(true);}finally{running=false;}
    };
    refresh();const timer=window.setInterval(refresh,10000);
    document.addEventListener("visibilitychange",refresh);window.addEventListener("focus",refresh);
    return()=>{cancelled=true;window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh);window.removeEventListener("focus",refresh);};
  },[tok,tab,auditActor,busy]);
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
    if (!tok || !admin || tab!=="employees") return;
    let cancelled=false;
    const refresh=async()=>{try{const rows=await getJson("/employees");if(!cancelled)setEmployees(rows);}catch(e:any){if(!cancelled)setMsg(e.message);}};
    refresh();const timer=window.setInterval(refresh,30000);
    return ()=>{cancelled=true;window.clearInterval(timer);};
  },[tok,admin,tab]);
  useEffect(() => { setDocUrl(""); if(!sel || !tok) return; let active=true; let url=""; api(`/invoices/${sel.id}/document`).then(r=>r.blob()).then(b=>{ if(active){url=URL.createObjectURL(b);setDocUrl(url);} }).catch(e=>{if(active)setMsg(e.message);});return ()=>{active=false;if(url)URL.revokeObjectURL(url);}; },[sel?.id,tok]);
  const saveCompany = async () => { try { await jpost(companyForm.id?`/clients/${companyForm.id}`:"/clients",companyForm,companyForm.id?"PUT":"POST"); await refreshWorkspace(); setCompanyForm({name:"",tax:"",registration:"",address:"",contact:"",minimax_org:""});setMsg("✔ Stranka shranjena."); } catch(e:any){setMsg(e.message);} };
  const saveEmployee = async () => { try { await jpost(employeeForm.id?`/employees/${employeeForm.id}`:"/employees",employeeForm,employeeForm.id?"PUT":"POST");setEmployees(await getJson("/employees"));await refreshWorkspace();await load();setEmployeeForm({email:"",display_name:"",password:"",role:"zaposleni",active:true,clients:[]});setMsg("✔ Zaposleni shranjen."); } catch(e:any){setMsg(e.message);} };
  const changeSharedAccess=async(ids:number[],enabled:boolean)=>{
    if(!ids.length)return;
    if(enabled&&!window.confirm("Izbrani uporabniki bodo imeli dostop do vseh poslovnih strank in računov. Nadaljujem?"))return;
    try{await jpost("/employees/shared-access",{user_ids:ids,enabled},"PUT");setEmployees(await getJson("/employees"));setMsg("✔ Skupni dostop posodobljen.");}catch(e:any){setMsg(e.message);}
  };
  const showUserInvoices=(id:number)=>{if(dirty&&!window.confirm("Zavrzi neshranjene spremembe?"))return;setEmployeeFilter(String(id));setClientId("");setMonth("");setSearch("");setStatusFilter("");setSel(null);setPrev(null);setDirty(false);setTab("racuni");};
  const showUserActivity=(id:number)=>{setAuditActor(String(id));setEvents([]);setTab("audit");};
  const saveEmployeeName = async () => { if (!nameEdit) return; try { await jpost(`/employees/${nameEdit.id}/name`,{display_name:nameEdit.value},"PUT");setNameEdit(null);setEmployees(await getJson("/employees"));await refreshWorkspace();await load();setMsg("✔ Ime zaposlenega shranjeno."); } catch(e:any){setMsg(e.message);} };
  const downloadCsv = async () => { try { const b=await (await api("/invoices-xlsx")).blob();const url=URL.createObjectURL(b); const a=document.createElement("a");a.href=url;a.download="racuni.xlsx";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000); } catch(e:any){setMsg(e.message);} };
  const invoiceAction = async (action:string) => {if(!sel)return;setBusy(true);try {setSel(await (await api(`/invoices/${sel.id}/${action}?revision=${sel.revision}`,{method:"POST"})).json());setPrev(null);setDirty(false);await load();}catch(e:any){setMsg(e.message);}finally{setBusy(false);}};

  useEffect(() => { if (tok && tab === "minimax") loadDash(); }, [tab, tok]);

  const auth = async (kind: "login" | "register") => {
    if(authBusy)return;setAuthBusy(true);setMsg("");
    try {
      const r = await fetch(`/api/auth/${kind}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: em, password: pw, code }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.detail);
      localStorage.setItem("tok", j.token); setTok(j.token);setPw("");setCode("");setMsg("");
    } catch (e: any) { setMsg(e.message); } finally{setAuthBusy(false);}
  };
  const upload = async (files: FileList | null) => {
    if (!files?.length || !canEdit || busy) return; setBusy(true); setMsg("");
    const fd = new FormData(); Array.from(files).forEach(f => fd.append("files", f));
    try {
      const res: any[] = await (await api("/invoices", { method: "POST", body: fd })).json();
      const errs = res.filter(r => r.error).map(r => `${r.filename}: ${r.error}`);
      if (errs.length) setMsg(errs.join("\n"));
      await load(); const ok = res.find(r => !r.error); if (ok) {setClientId("");setSearch("");setMonth("");setEmployeeFilter("");setStatusFilter("");setTab("racuni");setMobileReview(true);setSel(ok);setPrev(null);setDirty(false);window.scrollTo({top:0});}
    } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  const save = async (confirmIt: boolean) => {
    if (!sel) return null;
    const u = await (await jpost(`/invoices/${sel.id}`, { data: sel.data, confirm: confirmIt, revision: sel.revision, acknowledge: confirmIt }, "PUT")).json();
    setSel(u); setDirty(false); await load(); return u as Inv;
  };
  const pick = (i: Inv) => { if(dirty && !window.confirm("Zavrzi neshranjene spremembe?"))return; setDirty(false);setSel(i);setMobileReview(true);workspaceTop.current?.focus({preventScroll:true});setPrev(null); setChoice({ create: false, id: null }); setMsg(""); };
  const exportZip = async () => {
    if (!sel) return;
    const b = await (await api(`/invoices/${sel.id}/export`)).blob();
    const a = document.createElement("a"); a.href = URL.createObjectURL(b);
    a.download = sel.filename.replace(/\.[^.]+$/, "") + "_minimax.zip"; a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  const remove = async () => { if (sel && window.confirm("Arhiviram račun? Original ostane shranjen.")) { await api(`/invoices/${sel.id}?revision=${sel.revision}`, { method: "DELETE" }); setSel(null); setPrev(null); setDirty(false); await load(); } };
  const openPreview = async () => {
    if (!sel) return; setBusy(true); setMsg("");
    try { const u = await save(false); setPrev(await (await api(`/invoices/${(u || sel).id}/minimax/preview`, { method: "POST" })).json()); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  const push = async () => {
    if (!sel || stale) return;
    const target=prev?.organization?.name || "konfigurirano organizacijo";
    if(!window.confirm(`Potrjujem, da sem pregledal račun in opozorila. ${prev?.transport==="inbox"?"Pošljem XML in PDF v nabiralnik za":"Ustvarim osnutek v Minimaxu za"} ${target}?`))return; setBusy(true); setMsg("");
    try {
      const approved=await save(true);
      const r = await (await jpost(`/invoices/${sel.id}/minimax`, { customer_id: choice.id, create_partner: choice.create, revision:approved?.revision })).json();
      if (r.ok) { setMsg("✔ " + r.sporocilo); setPrev(null); }
      else { setMsg(r.sporocilo); if (r.koda === "stranka_ni") setPrev((p: any) => ({ ...p, stranka: { match: null, customer: null, kandidati: r.kandidati || [] } })); }
      await load(); const cur = (await (await api("/invoices")).json() as Inv[]).find(x => x.id === sel.id); if (cur) setSel(cur);
    } catch (e: any) { setMsg(e.message); await load(); } finally { setBusy(false); }
  };

  if (!tok) return (
    <div className="signin">
      <aside className="signin-intro">
        <Logo />
        <div className="signin-story">
          <span className="eyebrow">DELOVNO OKOLJE ZA RAČUNOVODJE</span>
          <h2>Od prejema računa do pregleda.</h2>
          <p>Claude prebere dokument. Ti preveriš podatke in določiš, kaj gre naprej v Minimax.</p>
          <ol className="signin-flow"><li><span>01</span> Uvoz dokumenta</li><li><span>02</span> Pregled podatkov</li><li><span>03</span> Izvoz ali prenos</li></ol>
        </div>
        <Footer />
      </aside>
      <main className="signin-main">
        <div className="signin-mobile-brand"><Logo /></div>
        <form className="signin-form" onSubmit={e=>{e.preventDefault();void auth(register?"register":"login");}}>
          <span className="eyebrow">{register?"NOV UPORABNIK":"DELOVNI PROSTOR"}</span>
          <h1>{register?"Ustvari račun":"Prijava v Račun AI"}</h1>
          <p className="muted">{register?"Za registracijo potrebuješ kodo, ki ti jo da skrbnik.":"Prijavi se s svojim službenim računom."}</p>
          <label><span className={lbl}>E-naslov</span><input className={inp} type="email" autoComplete="username" placeholder="ime@podjetje.si" required value={em} onChange={e=>setEm(e.target.value)}/></label>
          <label><span className={lbl}>Geslo</span><input className={inp} type="password" autoComplete={register?"new-password":"current-password"} required value={pw} onChange={e=>setPw(e.target.value)}/></label>
          {register&&<label><span className={lbl}>Koda za registracijo</span><input className={inp} required value={code} onChange={e=>setCode(e.target.value)}/></label>}
          {msg&&<Banner msg={msg} onClose={()=>setMsg("")}/>}
          <button type="submit" className={btnP} disabled={authBusy}>{authBusy?"Počakaj…":register?"Ustvari račun":"Prijava"}<Ico n="arrow" c="w-4 h-4"/></button>
          <button className="text-button" type="button" onClick={()=>{setRegister(!register);setMsg("");}}>{register?"Nazaj na prijavo":"Imaš povabilo? Registracija"}</button>
        </form>
      </main>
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
  const stranka = prev?.stranka;
  const blocked = !!prev?.podvojen || prev?.vrsta !== "prejeti" || !prev?.povezano;
  const inbox = prev?.transport==="inbox";
  const needPartner = prev && !inbox && !stranka?.customer;
  const canPush = !!prev && !blocked && (!needPartner || choice.create || !!choice.id);
  const latest = sel ? list.find(i=>i.id===sel.id) : undefined;
  const stale = !!(sel && latest && (latest.revision>sel.revision || (latest.revision===sel.revision && latest.stanje!==sel.stanje)));
  const locked = stale || !canEdit || ["Osnutek v Minimaxu","V nabiralniku Minimax","Preveri prenos","Arhiviran","V obdelavi"].includes(sel?.stanje || "");
  const filtered = list.filter(i => (!clientId || String(i.client_id)===clientId) && (!statusFilter || i.stanje===statusFilter) && (!month || i.created.startsWith(month)) && (!employeeFilter || String(i.user_id)===employeeFilter) && (!search || [i.filename,get(i.data,"dobavitelj.naziv"),get(i.data,"kupec.naziv"),get(i.data,"stevilka_racuna")].join(" ").toLowerCase().includes(search.toLowerCase())));

  const titles = {dashboard:"Pregled dela",racuni:"Računi",clients:"Poslovne stranke",employees:"Uporabniki",audit:"Revizijska sled",minimax:"Minimax",profile:"Moj profil"};
  const pending = list.filter(i=>i.stanje==="Čaka na pregled" || i.status==="ocr_napaka" || !i.client_id);
  const recent = [...list].sort((a,b)=>b.created.localeCompare(a.created)||b.id-a.id).slice(0,6);
  const groupedNav = [
    {label:"DELO", links:[["dashboard","Pregled dela","chart"],["racuni","Računi","file"],["clients","Stranke","building"]] as const},
    {label:"SERVIS", links:[["employees","Uporabniki","users"],["audit","Zgodovina","refresh"],["minimax","Minimax","link"]] as const},
  ];
  return (
    <div className="workspace">
      <a className="skip-link" href="#workspace-main">Na glavno vsebino</a>
      <aside className="sidebar">
        <button type="button" className="brand-link" aria-label="Pregled dela" onClick={()=>navigate("dashboard")}><Logo /></button>
        <nav className="main-nav" aria-label="Glavna navigacija">
          {groupedNav.map(group=><div key={group.label} className="nav-group"><div className="nav-label">{group.label}</div>{group.links.filter(([t])=>(t!=="employees" || admin) && (t!=="minimax" || canApprove)).map(([t,l,ic])=>(
            <button type="button" key={t} onClick={()=>navigate(t)} aria-current={tab===t?"page":undefined} className="nav-button"><Ico n={ic} c="w-4 h-4 shrink-0"/><span>{l}</span>{t==="racuni"&&pending.length>0&&<small>{pending.length}</small>}</button>
          ))}</div>)}
        </nav>
        <div className="sidebar-bottom">
          <button type="button" className="account-button" aria-label="Moj profil" aria-current={tab==="profile"?"page":undefined} onClick={()=>navigate("profile")}>
            <span className="account-avatar">{ini(profile.display_name)}</span><span className="account-label"><strong>{profile.display_name}</strong><small>Moj profil</small></span><Ico n="settings" c="w-4 h-4 shrink-0"/>
          </button>
          <button type="button" className="nav-button signout" aria-label="Odjava" onClick={logout}><Ico n="logout" c="w-4 h-4 shrink-0"/><span>Odjava</span></button>
        </div>
      </aside>

      <div className="workspace-body">
      <header className="workbar"><div className="workbar-path"><span>Delovni prostor</span><span aria-hidden="true">/</span><strong>{titles[tab]}</strong></div>
        <div className="workbar-actions"><span className={syncError?"connection connection-error":"connection"} aria-live={syncError?"polite":"off"} title={profile?.shared_access?"Skupno delovno okolje · osvežitev vsakih 10 s":"Dodeljeni in lastni računi · osvežitev vsakih 10 s"}>{syncError?"Brez povezave":syncTime?`Sinhronizirano ob ${syncTime}`:"Povezovanje…"}</span>
          {canEdit&&<button type="button" className={btnP} onClick={()=>fileInput.current?.click()} disabled={busy}><Ico n="upload" c="w-4 h-4"/>{busy?"Obdelujem…":"Naloži račun"}</button>}
        </div>
      </header>
      <input ref={fileInput} hidden type="file" multiple accept="application/pdf,image/jpeg,image/png" onChange={e=>{void upload(e.target.files);e.currentTarget.value="";}}/>
      <main id="workspace-main" tabIndex={-1} ref={workspaceTop} className="workmain">
        {msg && <div role="status"><Banner msg={msg} onClose={()=>setMsg("")} /></div>}
        {admin&&dbType==="sqlite"&&<p className="routing-note">Podatki so v SQLite. Preveri, ali ima namestitev trajen disk.</p>}
        {tab === "dashboard" && <section className="work-stack">
          <div className="view-title"><div><span className="eyebrow">DELOVNI PROSTOR</span><h1>Pregled dela</h1><p>Računi, ki čakajo na pregled, in zadnje delo servisa na enem mestu.</p></div></div>
          <div className="metric-grid">
            {([["Za pregled",pending.length,"alert"],["Vsi računi",overview?.total??list.length,"file"],["Poslovne stranke",clients.length,"building"]] as const).map(([k,v,icon])=><article key={k} className="metric surface"><div><p>{k}</p><strong>{v}</strong></div><span className="metric-icon"><Ico n={icon} c="w-5 h-5"/></span></article>)}
          </div>
          <div className="dashboard-columns">
            <section className="surface recent-panel">
              <div className="panel-heading"><div><h2>Zadnji računi</h2><p>Najnovejši dokumenti, do katerih imaš dostop.</p></div><button className="text-button" type="button" onClick={()=>navigate("racuni")}>Vsi računi <Ico n="arrow" c="w-4 h-4"/></button></div>
              {recent.length? <div className="recent-list">{recent.map(i=><button type="button" key={i.id} className="recent-row" onClick={()=>{if(dirty&&!window.confirm("Zavrzi neshranjene spremembe računa?"))return;setClientId("");setEmployeeFilter("");setStatusFilter("");setSearch("");setMonth("");setTab("racuni");setDirty(false);setSel(i);setPrev(null);setChoice({create:false,id:null});setMobileReview(true);}}>
                <span className="row-icon"><Ico n="file" c="w-4 h-4"/></span><span className="recent-name"><strong>{get(i.data,"dobavitelj.naziv")||i.filename}</strong><small>{get(i.data,"stevilka_racuna")||i.filename}</small></span><Chip s={i.stanje}/><strong className="recent-amount">{eur(get(i.data,"skupaj_bruto"))}</strong></button>)}</div>
                :<div className="empty-panel"><Ico n="file" c="w-6 h-6"/><strong>Še ni računov</strong><span>Naloženi dokumenti se prikažejo tukaj.</span></div>}
            </section>
            <aside className="surface workflow-panel"><h2>Pot računa</h2><p>Od izvirnika do oddaje.</p><ol>
              <li><span>01</span><div><strong>Uvozi PDF ali fotografijo</strong><small>Claude prebere podatke iz dokumenta.</small></div></li>
              <li><span>02</span><div><strong>Preveri podatke in organizacijo</strong><small>Ujemanje temelji na davčnih številkah.</small></div></li>
              <li><span>03</span><div><strong>Izvozi ali prenesi</strong><small>Paket XML + PDF ali predogled prenosa v Minimax.</small></div></li>
            </ol></aside>
          </div>
        </section>}
        {tab === "profile" && <section className="work-stack">
          <div className="view-title"><div><span className="eyebrow">NASTAVITVE RAČUNA</span><h1>Moj profil</h1><p>Prilagodi svoj delovni prostor. Nastavitve veljajo samo zate.</p></div></div>
          <div className="profile-columns">
            <section className="surface profile-card"><div className="profile-identity"><span className="account-avatar">{ini(profile.display_name)}</span><div><h2>{profile.display_name}</h2><p>{profile.email}</p></div></div>
              <form className="space-y-3" onSubmit={e=>{e.preventDefault();void saveOwnName();}}><label><span className={lbl}>Prikazno ime</span><input className={inp} value={ownName} placeholder={profile.display_name} onChange={e=>setOwnName(e.target.value)} maxLength={120}/></label>
              <button type="submit" className={btnS} disabled={savingName||!ownName.trim()||ownName.trim()===profile.display_name}>{savingName?"Shranjujem…":"Shrani ime"}</button></form>
            </section>
            <form className="surface profile-card" onSubmit={e=>{e.preventDefault();void savePreferences();}}>
              <div><h2>Videz</h2><p>Spreminjanje nastavitev lahko takoj vidiš v tem oknu.</p></div>
              <div className="profile-options">
                <label><span className={lbl}>Tema</span><select className={inp} value={prefs.theme} onChange={e=>setPrefsDraft({...prefs,theme:e.target.value as Prefs["theme"]})}><option value="system">Po napravi</option><option value="light">Svetla</option><option value="dark">Temna</option></select></label>
                <label><span className={lbl}>Razmik</span><select className={inp} value={prefs.density} onChange={e=>setPrefsDraft({...prefs,density:e.target.value as Prefs["density"]})}><option value="comfortable">Udoben</option><option value="compact">Strnjen</option></select></label>
                <label><span className={lbl}>Poudarek</span><select className={inp} value={prefs.accent} onChange={e=>setPrefsDraft({...prefs,accent:e.target.value as Prefs["accent"]})}><option value="petrol">Petrol</option><option value="blue">Modra</option><option value="plum">Slivova</option></select></label>
              </div><div className="flex flex-wrap gap-2"><button type="submit" className={btnP} disabled={savingPrefs||!prefsDraft}>{savingPrefs?"Shranjujem…":"Shrani videz"}</button>{prefsDraft&&<button type="button" className={btnS} onClick={()=>setPrefsDraft(null)}>Prekliči</button>}</div>
            </form>
          </div>
        </section>}
        {tab === "clients" && <section className="space-y-4"><h1 className="text-2xl font-bold">Poslovne stranke</h1>{admin&&<div className={`${card} p-5 space-y-3`}><h2 className="font-semibold">{companyForm.id?"Uredi stranko":"Nova stranka"}</h2><div className="grid sm:grid-cols-2 gap-3">{[["name","Naziv"],["tax","Davčna številka"],["registration","Matična številka"],["address","Naslov"],["contact","Kontakt"],["minimax_org","ID organizacije Minimax"]].map(([k,l])=><label key={k} className="text-sm">{l}<input className={inp} value={companyForm[k]||""} onChange={e=>setCompanyForm({...companyForm,[k]:e.target.value})}/></label>)}</div><button className={btnP} onClick={saveCompany}>Shrani stranko</button></div>}<div className="grid sm:grid-cols-2 gap-3">{clients.map(c=><div key={c.id} className={`${card} p-4 space-y-2`}><h2 className="font-bold">{c.name}</h2><p className="text-sm text-slate-500">Davčna: {c.tax} · Minimax: {c.minimax_org||"ni nastavljen"}</p><p className="text-sm">{c.address} {c.contact}</p><button className={btnS} onClick={()=>{setClientId(String(c.id));setTab("racuni");}}>Računi stranke</button>{admin&&<button className={btnS} onClick={()=>setCompanyForm({...c})}>Uredi</button>}</div>)}</div></section>}
        {tab === "employees" && admin && <section className="space-y-4"><div><h1 className="text-2xl font-bold">Uporabniki</h1><p className="text-sm text-slate-500">Vsi registrirani uporabniki, njihove pravice in nedavna aktivnost. Seznam se osveži vsakih 30 sekund.</p></div><div className={`${card} p-4 space-y-2`}><h2 className="font-bold">Skupno delovno okolje</h2><p className="text-sm text-slate-500">Skupni dostop omogoči samo zaposlenim, ki smejo videti vse račune in stranke. Vloge za urejanje in potrjevanje ostanejo enake.</p><button className={btnP} onClick={()=>changeSharedAccess(employees.filter(e=>e.active&&e.role!=="admin"&&!e.shared_access).map(e=>e.id),true)} disabled={!employees.some(e=>e.active&&e.role!=="admin"&&!e.shared_access)}>Omogoči skupni dostop vsem aktivnim sodelavcem</button></div><div className="grid grid-cols-2 md:grid-cols-4 gap-3">{[["Vsi uporabniki",employees.length],["Omogočeni",employees.filter(e=>e.active).length],["Nedavno aktivni",employees.filter(e=>e.recently_active).length],["Deaktivirani",employees.filter(e=>!e.active).length]].map(([label,n])=><div key={String(label)} className={`${card} p-4`}><p className="text-sm text-slate-500">{label}</p><p className="text-2xl font-bold">{n}</p></div>)}</div><div className={`${card} p-4 grid sm:grid-cols-2 gap-3`}><input className={inp} placeholder="Išči po imenu ali e-naslovu" value={userSearch} onChange={e=>setUserSearch(e.target.value)}/><select className={inp} value={userStatus} onChange={e=>setUserStatus(e.target.value)}><option value="">Vsi uporabniki</option><option value="recent">Nedavno aktivni</option><option value="enabled">Omogočeni</option><option value="disabled">Deaktivirani</option></select><p className="text-xs text-slate-500 sm:col-span-2">Nedavno aktiven pomeni zaznano aktivnost v zadnjih 2 minutah, ne nujno trenutno prijavljen. Stare prijave niso bile zabeležene.</p></div><div className={`${card} p-5 space-y-3`}><h2 className="font-bold">{employeeForm.id?"Uredi zaposlenega":"Nov zaposleni"}</h2><input className={inp} placeholder="Ime in priimek" maxLength={120} value={employeeForm.display_name||""} onChange={e=>setEmployeeForm({...employeeForm,display_name:e.target.value})}/><input className={inp} placeholder="E-naslov" value={employeeForm.email} onChange={e=>setEmployeeForm({...employeeForm,email:e.target.value})}/><input className={inp} type="password" placeholder="Geslo (pri urejanju pusti prazno za nespremenjeno)" value={employeeForm.password} onChange={e=>setEmployeeForm({...employeeForm,password:e.target.value})}/><select className={inp} value={employeeForm.role} onChange={e=>setEmployeeForm({...employeeForm,role:e.target.value})}>{["admin","racunovodja","pregledovalec","zaposleni"].map(r=><option key={r}>{r}</option>)}</select><label className="flex gap-2"><input type="checkbox" checked={employeeForm.active} onChange={e=>setEmployeeForm({...employeeForm,active:e.target.checked})}/>Aktiven</label><label className="flex gap-2"><input type="checkbox" checked={!!employeeForm.shared_access} onChange={e=>setEmployeeForm({...employeeForm,shared_access:e.target.checked})}/>Skupni dostop do vseh računov in strank</label><p className="font-semibold text-sm">Dodeljene stranke</p>{clients.map(c=><label key={c.id} className="flex gap-2 text-sm"><input type="checkbox" checked={employeeForm.clients.includes(c.id)} onChange={e=>setEmployeeForm({...employeeForm,clients:e.target.checked?[...employeeForm.clients,c.id]:employeeForm.clients.filter((x:number)=>x!==c.id)})}/>{c.name}</label>)}<button className={btnP} onClick={saveEmployee}>Shrani zaposlenega</button></div>{employees.filter(e=>(`${e.display_name||""} ${e.email}`.toLowerCase().includes(userSearch.trim().toLowerCase())) && (!userStatus || (userStatus==="recent"?e.recently_active:userStatus==="enabled"?e.active:!e.active))).map(e=><div key={e.id} className={`${card} p-4 flex justify-between items-center`}><div><b>{e.display_name || e.email}</b>{e.display_name&&<p className="text-sm text-slate-500">{e.email}</p>}<p className="text-sm text-slate-500">{e.role} · {e.active?"Omogočen":"Deaktiviran"} · {e.shared_access?"Skupni dostop":"Omejen dostop"}</p><p className="text-sm font-medium">Naloženih računov: {list.filter(i=>i.user_id===e.id).length}</p><p className="text-sm mt-1"><span className={e.recently_active?"text-emerald-600 font-medium":"text-slate-500"}>{e.recently_active?"● Nedavno aktiven":"○ Ni nedavne aktivnosti"}</span></p><p className="text-xs text-slate-500">Zadnja prijava: {e.last_login?new Date(e.last_login).toLocaleString("sl-SI"):"Ni zabeležena"}</p><p className="text-xs text-slate-500">Zadnja aktivnost: {e.last_seen?new Date(e.last_seen).toLocaleString("sl-SI"):"Ni zabeležena"}</p>{nameEdit?.id===e.id&&<div className="mt-2 flex flex-wrap gap-2"><input className={inp} aria-label="Ime in priimek" maxLength={120} value={nameEdit?.value ?? ""} onChange={ev=>setNameEdit({id:e.id,value:ev.target.value})}/><button className={btnP} onClick={saveEmployeeName}>Shrani ime</button><button className={btnS} onClick={()=>setNameEdit(null)}>Prekliči</button></div>}</div><div className="flex flex-wrap gap-2"><button className={btnP} onClick={()=>showUserInvoices(e.id)}>Računi</button><button className={btnS} onClick={()=>showUserActivity(e.id)}>Aktivnost</button>{e.role!=="admin"&&e.active&&<button className={btnS} onClick={()=>changeSharedAccess([e.id],!e.shared_access)}>{e.shared_access?"Omeji dostop":"Omogoči skupni dostop"}</button>}<button className={btnS} onClick={()=>setNameEdit({id:e.id,value:e.display_name||""})}>Uredi ime</button>{e.id!==profile.id&&<button className={btnS} onClick={()=>setEmployeeForm({...e,password:""})}>Uredi</button>}</div></div>)}</section>}
        {tab === "audit" && <section className="space-y-4"><h1 className="text-2xl font-bold">Revizijska sled</h1><select className={inp} value={auditActor} onChange={e=>{setEvents([]);setAuditActor(e.target.value);}}><option value="">Vsi zaposleni</option>{team.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select><p className="text-sm text-slate-500">Zadnjih 500 zabeleženih dogodkov za izbrani filter.</p>{!events.length&&<p>Ni zabeleženih dogodkov.</p>}{events.map(e=><div key={e.id} className={`${card} p-4`}><b>{e.action.replaceAll("_"," ")}</b><p className="text-sm text-slate-500">{new Date(e.created+"Z").toLocaleString("sl-SI")} · {e.user_name || `Uporabnik #${e.user_id}`} · račun #{e.invoice_id||"—"}</p><p className="text-xs break-all">{JSON.stringify(e.details)}</p></div>)}</section>}
        {tab === "minimax" && (
          <section className="space-y-6">
            <div><h1 className="text-2xl font-bold tracking-tight">Minimax</h1><p className="text-sm text-slate-500 mt-1">Stanje povezave, pregled prenosov in zgodovina.</p></div>
            <div className={`${card} p-5 flex flex-wrap items-center justify-between gap-4`}>
              <div className="flex items-start gap-3">
                <span className={`mt-1.5 h-2.5 w-2.5 rounded-full ${!dash ? "bg-slate-300" : dash.st.povezano ? "bg-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.2)]" : "bg-amber-500 shadow-[0_0_0_4px_rgba(245,158,11,0.2)]"}`} />
                <div className="space-y-1">
                  <div className="font-semibold">Povezava z Minimaxom</div>
                  <div className="text-sm text-slate-600 dark:text-slate-400">
                    {!dash ? "Preverjam …" : dash.st.povezano ? `Povezano${dash.st.organizacija ? ": " + dash.st.organizacija : ""}` : dash.st.sporocilo || "Ni povezano"}
                  </div>
                  {dash?.st?.sporocilo && dash.st.povezano && <div className="text-sm text-amber-600">{dash.st.sporocilo}</div>}
                  {dash?.st?.povezano && (!dash.st.nastavljeno || dash.st.najdena === false) && (dash.st.organizacije || []).map((o: any) => (
                    <div key={o.id} className="text-sm text-slate-600 dark:text-slate-400">{o.ime}: <code className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">{o.id}</code></div>))}
                </div>
              </div>
              <button className={btnS} onClick={loadDash}><Ico n="refresh" c="w-4 h-4" />Preveri povezavo</button>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {dash && ([["Prepoznani računi", "prepoznani", "file", "text-blue-600 bg-blue-50 dark:bg-blue-500/10 dark:text-blue-300"], ["Prejeti", "prejeti", "download", "text-indigo-600 bg-indigo-50 dark:bg-indigo-500/10 dark:text-indigo-300"],
                ["Izdani", "izdani", "upload", "text-violet-600 bg-violet-50 dark:bg-violet-500/10 dark:text-violet-300"], ["Preneseni osnutki", "knjizeni", "check", "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-300"],
                ["Čakajo na potrditev", "cakajo", "refresh", "text-amber-600 bg-amber-50 dark:bg-amber-500/10 dark:text-amber-300"], ["Neuspešni prenosi", "neuspesni", "alert", "text-red-600 bg-red-50 dark:bg-red-500/10 dark:text-red-300"]] as const).map(([l, k, ic, tone]) => (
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
                      <td className="px-3"><Chip s={h.status === "ok" ? (h.transport==="inbox"?"V nabiralniku Minimax":"Osnutek v Minimaxu") : "Napaka"} /></td>
                      <td className="px-3 break-words text-slate-600 dark:text-slate-400">{h.napaka || (h.minimax_id ? `Minimax ID ${h.minimax_id}` : "")}</td></tr>))}
                  </tbody>
                </table>
                {dash && !dash.hist.length && <p className="px-5 py-8 text-center text-sm text-slate-500">Prenosov še ni.</p>}
              </div>
            </div>
          </section>)}

        {tab === "racuni" && (<>
          <div className="view-title"><div><span className="eyebrow">KNJIGA DOKUMENTOV</span><h1>Računi</h1><p>Uvoz, pregled in izvoz dokumentov za vse dodeljene stranke.</p></div></div>
          {canEdit&&<section aria-label="Uvoz dokumentov" onDragOver={e=>{e.preventDefault();setOver(true);}} onDragLeave={()=>setOver(false)} onDrop={e=>{e.preventDefault();setOver(false);void upload(e.dataTransfer.files);}} className={`upload-band ${over?"upload-active":""}`}>
            <span className="upload-icon"><Ico n="upload" c="w-5 h-5"/></span><div><h2>{busy?"Dokument se obdeluje":"Povleci dokument sem"}</h2><p>PDF, JPG ali PNG · Claude OCR · samodejna zaznava stranke</p></div>
            <button type="button" className={btnS} onClick={()=>fileInput.current?.click()} disabled={busy}>Izberi datoteke</button>
            <label className={btnS}><Ico n="camera" c="w-4 h-4"/>Fotografiraj<input className="sr-only" type="file" accept="image/*" capture="environment" disabled={busy} onChange={e=>{void upload(e.target.files);e.currentTarget.value="";}}/></label>
          </section>}
                    <div className="invoice-filters surface"><input className={inp} aria-label="Išči račune" placeholder="Išči račun, kupca, dobavitelja" value={search} onChange={e=>setSearch(e.target.value)}/><select className={inp} aria-label="Stranka" value={clientId} onChange={e=>setClientId(e.target.value)}><option value="">Vse stranke</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><select className={inp} aria-label="Status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">Vsi statusi</option>{Array.from(new Set(list.map(i=>i.stanje))).map(x=><option key={x}>{x}</option>)}</select><input className={inp} type="month" aria-label="Mesec" value={month} onChange={e=>setMonth(e.target.value)}/><select className={inp} aria-label="Zaposleni" value={employeeFilter} onChange={e=>setEmployeeFilter(e.target.value)}><option value="">Vsi zaposleni</option>{team.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select><button className={btnS} onClick={downloadCsv}>Izvoz Excel (.xlsx)</button></div>
          <div className={`review-grid ${mobileReview&&sel?"show-detail":""}`}>
            <ul className="invoice-list" aria-label="Seznam računov">
              {!filtered.length && <li className={`${card} p-6 text-center text-sm text-slate-500`}>Za izbrane filtre ni računov.</li>}
              {filtered.map(i => (
                <li key={i.id}><button onClick={() => pick(i)} className="invoice-row" aria-pressed={sel?.id===i.id}>
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-sm font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{ini(get(i.data, "dobavitelj.naziv"))}</div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{get(i.data, "dobavitelj.naziv") || i.filename}</div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-slate-500"><span className="truncate">{get(i.data, "stevilka_racuna") || "brez številke"}</span><span className="font-medium text-slate-700 dark:text-slate-300">{eur(get(i.data, "skupaj_bruto"))}</span></div>
                    <p className="text-xs text-slate-500 mt-1">Naložil: {i.user_name||`Uporabnik #${i.user_id}`}</p><div className="mt-2"><Chip s={i.stanje} /></div>
                  </div>
                </button></li>))}
            </ul>

            {sel ? (
              <section className="surface detail-pane space-y-5 p-5 sm:p-6" aria-label="Pregled izbranega računa"><button type="button" className="text-button detail-back" onClick={()=>{setMobileReview(false);window.scrollTo({top:0});}}>← Nazaj na seznam</button>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0"><h2 className="text-lg font-bold tracking-tight">{get(d, "dobavitelj.naziv") || "Račun"}</h2><p className="mt-0.5 break-all text-xs text-slate-500">{sel.filename} · Naložil: {sel.user_name||`Uporabnik #${sel.user_id}`}</p></div>
                  <Chip s={sel.stanje} />
                </div>
                {stale&&<div className="rounded-xl bg-amber-50 p-3 text-amber-800 text-sm">Sodelavec je medtem spremenil račun. Tvoje spremembe niso prepisane. <button className={btnS} onClick={()=>{if(latest&&(!dirty||window.confirm("Zavrzi svoje neshranjene spremembe in naloži trenutno verzijo?"))){setDirty(false);setSel(latest);setPrev(null);}}}>Naloži zadnjo verzijo</button></div>}
                {sel.napaka && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">Zadnja napaka: {sel.napaka}</div>}
                {sel.warnings.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    <div className="mb-1 flex items-center gap-2 font-semibold"><Ico n="alert" c="w-4 h-4" />Za pregled</div>
                    <ul className="list-disc space-y-0.5 pl-5">{sel.warnings.map(w => <li key={w}>{w}</li>)}</ul>
                  </div>)}
                <div className="routing-note"><Ico n="building" c="w-5 h-5 shrink-0"/><div><strong>{sel.routing?.company_name||clients.find(c=>c.id===sel.client_id)?.name||"Organizacija še ni določena"}</strong><p>{sel.routing?.reason||(sel.client_id?"Pred prenosom preveri izbrano organizacijo.":"Dopolni davčno številko na računu ali prosi skrbnika za dodelitev.")}</p></div></div>
                {admin && !locked && clients.length>0 && <select key={sel.id+":"+(sel.client_id??0)} className={inp} aria-label="Ročna dodelitev poslovne stranke" defaultValue="" onChange={async e=>{if(!e.target.value || (dirty&&!window.confirm("Zavrzi neshranjene spremembe pred dodelitvijo?")))return;try{setSel(await (await jpost(`/invoices/${sel.id}/assign`,{client_id:Number(e.target.value),revision:sel.revision})).json());setDirty(false);setPrev(null);await load();}catch(e:any){setMsg(e.message);}}}><option value="">Ročno dodeli ali popravi organizacijo</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}
                <div className="grid gap-4 xl:grid-cols-2 items-start">
                {docUrl&&<div className="rounded-xl overflow-hidden border border-slate-200"><p className="p-2 text-sm font-semibold">Originalni dokument</p>{sel.mime==="application/pdf"?<iframe title="Originalni račun" src={docUrl} className="w-full h-[620px]"/>:<img src={docUrl} alt="Originalni račun" className="max-h-[450px] w-full object-contain"/>}</div>}
                <div className="grid gap-4 sm:grid-cols-2">
                  {FIELDS.map(([p, l]) => (
                    <div key={p}><label className={lbl} htmlFor={`invoice-${p}`}>{l}</label>
                      <input id={`invoice-${p}`} className={inp} value={String(get(d, p))} disabled={locked||busy} onChange={e => {setDirty(true);setPrev(null);setSel({ ...sel, data: set(sel.data, p, e.target.value) });}} />{d.ocr_polja?.[p]&&<p className="text-xs text-slate-500">AI ocena: {d.ocr_polja[p].zaupanje} · stran {d.ocr_polja[p].stran||"?"}</p>}</div>))}
                </div>
                </div>
                <div className="grid gap-3 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/50 sm:grid-cols-3">
                  {AMOUNTS.map(([p, l]) => (
                    <div key={p}><label className={lbl} htmlFor={`invoice-${p}`}>{l}</label>
                      <input id={`invoice-${p}`} className={`${inp} font-semibold tabular-nums`} value={String(get(d, p))} disabled={locked||busy} onChange={e => {setDirty(true);setPrev(null);setSel({ ...sel, data: set(sel.data, p, e.target.value) });}} /></div>))}
                </div>
                {[["ddv_razclenitev",["stopnja","osnova","ddv"]],["postavke",["opis","kolicina","cena","znesek","ddv_stopnja"]]].map(([key,fields])=>{const k=key as string;const fs=fields as string[];return <div key={k} className="space-y-2"><h3 className="font-bold">{k==="postavke"?"Postavke računa":"Razčlenitev DDV"}</h3>{(d[k]||[]).map((r:any,n:number)=><div key={n} className="grid sm:grid-cols-2 gap-2 border rounded-xl p-2">{fs.map(f=><label key={f} className="text-xs">{f}<input className={inp} disabled={locked||busy} value={r[f]??""} onChange={e=>{const a=structuredClone(d[k]);a[n][f]=e.target.value;setDirty(true);setSel({...sel,data:{...d,[k]:a}});setPrev(null);}}/></label>)}{!locked&&<button className={btnS} onClick={()=>{setDirty(true);setSel({...sel,data:{...d,[k]:d[k].filter((_:any,j:number)=>j!==n)}});setPrev(null);}}>Odstrani vrstico</button>}</div>)}{!locked&&<button className={btnS} onClick={()=>{setDirty(true);setSel({...sel,data:{...d,[k]:[...(d[k]||[]),{}]}});setPrev(null);}}>Dodaj vrstico</button>}</div>;})}
                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <button className={btnS} disabled={locked||busy} onClick={() => save(false).catch(e => setMsg(e.message))}><Ico n="save" c="w-4 h-4" />Shrani</button>
                  {!locked && canApprove && <button className={btnP} disabled={busy} onClick={openPreview}><Ico n="send" c="w-4 h-4" />Pregled pred prenosom v Minimax</button>}
                  {!locked&&<button className={btnS} disabled={busy} onClick={()=>{if(window.confirm("Ponovni OCR prepiše trenutne podatke. Nadaljujem?"))invoiceAction("retry");}}>Ponovni OCR</button>}
                  {!locked&&canApprove&&<button className={btnS} onClick={()=>{if(window.confirm("Potrjujem pregled originala, podatkov in opozoril."))save(true).catch(e=>setMsg(e.message));}}>Potrdi račun</button>}
                  <button className={btnS} disabled={dirty || !["pregled","potrjen"].includes(sel.status)} title={dirty?"Najprej shrani spremembe":undefined} onClick={()=>exportZip().catch(e=>setMsg(e.message))}><Ico n="download" c="w-4 h-4" />Izvozi XML + PDF</button>
                  {canApprove&&sel.status==="arhiviran"?<button className={btnS} onClick={()=>invoiceAction("restore")}>Obnovi</button>:canApprove&&<button className="ml-auto inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10" onClick={()=>remove().catch(e=>setMsg(e.message))}><Ico n="trash" c="w-4 h-4" />Arhiviraj</button>}
                </div>

                {prev && (
                  <div className="space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 dark:border-indigo-500/30 dark:bg-indigo-500/5">
                    <div className="flex items-center gap-2 font-semibold"><Ico n="link" c="w-5 h-5 text-indigo-600" />Pregled pred prenosom</div>
                    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                      {([["Organizacija", prev.organization?.name ? `${prev.organization.name} · ID ${prev.organization.id}` : "Ni potrjena"], ["Vrsta računa", prev.vrsta], ["Dobavitelj", get(d, "dobavitelj.naziv")], ["Številka", get(d, "stevilka_racuna")],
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
                          <label key={c.CustomerId} className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-3 text-sm dark:bg-slate-900 ${choice.id === c.CustomerId ? "border-blue-500 ring-2 ring-blue-500/20" : "border-slate-200 dark:border-slate-700"}`}>
                            <input type="radio" name="st" className="mt-1" checked={choice.id === c.CustomerId} onChange={() => setChoice({ create: false, id: c.CustomerId })} />
                            <span>Uporabi obstoječo: <b>{c.Name}</b> <span className="text-slate-500">({c.TaxNumber || "brez dav. št."}, {c.City})</span></span></label>))}
                        <label className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-3 text-sm dark:bg-slate-900 ${choice.create ? "border-blue-500 ring-2 ring-blue-500/20" : "border-slate-200 dark:border-slate-700"}`}>
                          <input type="radio" name="st" className="mt-1" checked={choice.create} onChange={() => setChoice({ create: true, id: null })} />
                          <span>Ustvari novo stranko v Minimaxu <span className="text-slate-500">(po davčni številki)</span></span></label>
                      </div>)}
                    <p className="text-xs text-slate-500">{inbox?"XML in PDF se pošljeta v nabiralnik. Pošiljanje še ne pomeni knjiženja.":"V Minimaxu nastane osnutek z XML in PDF. Vrstice, konte in DDV dopolni računovodja."}</p>
                    <div className="flex flex-wrap gap-2">
                      <button className={btnP} disabled={!canPush || busy} onClick={push}><Ico n="check" c="w-4 h-4" />{inbox?"Potrdi in pošlji XML + PDF":"Potrdi in prenesi osnutek"}</button>
                      <button className={btnS} onClick={() => setPrev(null)}>Uredi podatke</button>
                    </div>
                  </div>)}
              </section>
            ) : (
              <section className="surface review-empty place-items-center p-12 text-center text-sm text-slate-500">
                <div><div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800"><Ico n="file" /></div>Izberite račun s seznama, da vidite podrobnosti.</div>
              </section>)}
          </div>
        </>)}
      </main>
      <Footer />
      </div>
    </div>);
}
