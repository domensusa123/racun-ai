import { useEffect, useState } from "react";

type Inv = { id: number; filename: string; status: string; stanje: string; vrsta: string; data: any; warnings: string[]; napaka?: string | null; minimax_id?: string | null };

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
  ["datum_zapadlosti", "Zapadlost"],
];
const AMOUNTS: [string, string][] = [["skupaj_neto", "Neto"], ["skupaj_ddv", "DDV"], ["skupaj_bruto", "Skupaj"]];
const CHIP: Record<string, [string, string]> = {
  "Čaka na pregled": ["bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20", "bg-amber-500"],
  "Pripravljen za knjiženje": ["bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/20", "bg-blue-500"],
  "Knjižen": ["bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20", "bg-emerald-500"],
  "Napaka": ["bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-400/20", "bg-red-500"],
};
const get = (o: any, p: string) => p.split(".").reduce((a, k) => a?.[k], o) ?? "";
const set = (o: any, p: string, v: string) => {
  const c = structuredClone(o ?? {}); const ks = p.split("."); let t = c;
  ks.slice(0, -1).forEach(k => (t = t[k] ??= {})); t[ks[ks.length - 1]] = v === "" ? null : v; return c;
};
const eur = (v: any) => { const n = Number(String(v).replace(",", ".")); return v === "" || v == null || isNaN(n) ? "—" : n.toLocaleString("sl-SI", { style: "currency", currency: "EUR" }); };
const ini = (s: string) => (String(s || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("") || "?").toUpperCase();

const inp = "w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm shadow-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 disabled:opacity-60";
const btnP = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-b from-blue-500 to-blue-600 shadow-sm shadow-blue-600/30 hover:from-blue-500 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer";
const btnS = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition cursor-pointer";
const card = "rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm";
const lbl = "block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5";

const Chip = ({ s }: { s: string }) => {
  const [c, d] = CHIP[s] || ["", "bg-slate-400"];
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap ${c}`}><span className={`h-1.5 w-1.5 rounded-full ${d}`} />{s}</span>;
};
const Logo = () => (
  <div className="flex items-center gap-2.5">
    <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md shadow-blue-600/30"><Ico n="file" c="w-5 h-5" /></div>
    <div className="text-lg font-bold tracking-tight">Račun <span className="text-blue-600 dark:text-blue-400">AI</span></div>
  </div>
);
const Footer = () => (
  <footer className="py-6 text-center text-xs text-slate-500 dark:text-slate-500">Program je v lasti osebe po imenu Domen Suša · © {new Date().getFullYear()}</footer>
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
  const [tab, setTab] = useState<"racuni" | "minimax">("racuni");
  const [list, setList] = useState<Inv[]>([]);
  const [sel, setSel] = useState<Inv | null>(null);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false); const [over, setOver] = useState(false);
  const [em, setEm] = useState(""); const [pw, setPw] = useState(""); const [code, setCode] = useState("");
  const [prev, setPrev] = useState<any>(null);
  const [choice, setChoice] = useState<{ create: boolean; id: number | null }>({ create: false, id: null });
  const [dash, setDash] = useState<any>(null);

  const logout = () => { localStorage.removeItem("tok"); setTok(null); setList([]); setSel(null); setPrev(null); };
  const api = async (path: string, opt: RequestInit = {}) => {
    const r = await fetch("/api" + path, { ...opt, headers: { ...(opt.headers || {}), ...(tok ? { Authorization: "Bearer " + tok } : {}) } });
    if (r.status === 401 && tok) logout();
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.statusText);
    return r;
  };
  const jpost = (path: string, body: any, method = "POST") =>
    api(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const load = async () => setList(await (await api("/invoices")).json());
  const loadDash = async () => {
    try {
      const [st, stats, hist] = await Promise.all([api("/minimax/status"), api("/minimax/stats"), api("/minimax/history")].map(p => p.then(r => r.json())));
      setDash({ st, stats, hist });
    } catch (e: any) { setMsg(e.message); }
  };
  useEffect(() => { if (tok) load().catch(e => setMsg(e.message)); }, [tok]);
  useEffect(() => { if (tok && tab === "minimax") loadDash(); }, [tab, tok]);

  const auth = async (kind: "login" | "register") => {
    try {
      const r = await fetch(`/api/auth/${kind}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: em, password: pw, code }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.detail);
      localStorage.setItem("tok", j.token); setTok(j.token); setMsg("");
    } catch (e: any) { setMsg(e.message); }
  };
  const upload = async (files: FileList | null) => {
    if (!files?.length) return; setBusy(true); setMsg("");
    const fd = new FormData(); Array.from(files).forEach(f => fd.append("files", f));
    try {
      const res: any[] = await (await api("/invoices", { method: "POST", body: fd })).json();
      const errs = res.filter(r => r.error).map(r => `${r.filename}: ${r.error}`);
      if (errs.length) setMsg(errs.join("\n"));
      await load(); const ok = res.find(r => !r.error); if (ok) { setSel(ok); setPrev(null); }
    } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  const save = async (confirmIt: boolean) => {
    if (!sel) return null;
    const u = await (await jpost(`/invoices/${sel.id}`, { data: sel.data, confirm: confirmIt }, "PUT")).json();
    setSel(u); load(); return u as Inv;
  };
  const pick = (i: Inv) => { setSel(i); setPrev(null); setChoice({ create: false, id: null }); setMsg(""); };
  const exportZip = async () => {
    if (!sel) return;
    const b = await (await api(`/invoices/${sel.id}/export`)).blob();
    const a = document.createElement("a"); a.href = URL.createObjectURL(b);
    a.download = sel.filename.replace(/\.[^.]+$/, "") + "_minimax.zip"; a.click();
  };
  const remove = async () => { if (sel && window.confirm("Izbrišem račun?")) { await api(`/invoices/${sel.id}`, { method: "DELETE" }); setSel(null); setPrev(null); load(); } };
  const openPreview = async () => {
    if (!sel) return; setBusy(true); setMsg("");
    try { const u = await save(false); setPrev(await (await api(`/invoices/${(u || sel).id}/minimax/preview`, { method: "POST" })).json()); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  const push = async () => {
    if (!sel) return; setBusy(true); setMsg("");
    try {
      await save(true);
      const r = await (await jpost(`/invoices/${sel.id}/minimax`, { customer_id: choice.id, create_partner: choice.create })).json();
      if (r.ok) { setMsg("✔ " + r.sporocilo); setPrev(null); }
      else { setMsg(r.sporocilo); if (r.koda === "stranka_ni") setPrev((p: any) => ({ ...p, stranka: { match: null, customer: null, kandidati: r.kandidati || [] } })); }
      await load(); const cur = (await (await api("/invoices")).json() as Inv[]).find(x => x.id === sel.id); if (cur) setSel(cur);
    } catch (e: any) { setMsg(e.message); await load(); } finally { setBusy(false); }
  };

  /* ---------- prijava ---------- */
  if (!tok) return (
    <div className="min-h-screen flex flex-col">
      <div className="flex-1 grid md:grid-cols-2">
        <aside className="hidden md:flex flex-col justify-between bg-gradient-to-br from-blue-700 via-blue-700 to-indigo-800 p-12 text-white">
          <div className="flex items-center gap-2.5"><div className="grid h-9 w-9 place-items-center rounded-xl bg-white/15"><Ico n="file" /></div><span className="text-lg font-bold tracking-tight">Račun AI</span></div>
          <div className="space-y-6">
            <h2 className="text-4xl font-bold leading-tight tracking-tight">Računi v Minimaxu,<br />brez ročnega vnosa.</h2>
            <ul className="space-y-3 text-blue-100">
              {["Samodejno branje PDF računov in fotografij", "Preverjanje zneskov, DDV in davčne številke", "Prenos v Minimax po vaši potrditvi"].map(t => (
                <li key={t} className="flex items-center gap-3"><span className="grid h-6 w-6 place-items-center rounded-full bg-white/15"><Ico n="check" c="w-3.5 h-3.5" /></span>{t}</li>))}
            </ul>
          </div>
          <p className="text-xs text-blue-200/80">Program je v lasti osebe po imenu Domen Suša · © {new Date().getFullYear()}</p>
        </aside>
        <main className="flex items-center justify-center p-6">
          <div className="w-full max-w-sm space-y-5">
            <div className="md:hidden"><Logo /></div>
            <div><h1 className="text-2xl font-bold tracking-tight">Dobrodošli</h1><p className="text-sm text-slate-500 mt-1">Prijavite se ali ustvarite račun.</p></div>
            <div className="space-y-3">
              <div><label className={lbl}>E-naslov</label><input className={inp} type="email" placeholder="ime@podjetje.si" value={em} onChange={e => setEm(e.target.value)} /></div>
              <div><label className={lbl}>Geslo</label><input className={inp} type="password" placeholder="Vsaj 10 znakov" value={pw} onChange={e => setPw(e.target.value)} /></div>
              <div><label className={lbl}>Koda za registracijo</label><input className={inp} placeholder="Samo ob prvi registraciji" value={code} onChange={e => setCode(e.target.value)} /></div>
            </div>
            {msg && <Banner msg={msg} onClose={() => setMsg("")} />}
            <div className="grid grid-cols-2 gap-2"><button className={btnP} onClick={() => auth("login")}>Prijava</button><button className={btnS} onClick={() => auth("register")}>Registracija</button></div>
          </div>
        </main>
      </div>
      <div className="md:hidden"><Footer /></div>
    </div>);

  const d = sel?.data || {};
  const stranka = prev?.stranka;
  const blocked = !!prev?.podvojen || prev?.vrsta !== "prejeti" || !prev?.povezano;
  const needPartner = prev && !stranka?.customer;
  const canPush = !!prev && !blocked && (!needPartner || choice.create || !!choice.id);
  const locked = sel?.stanje === "Knjižen";

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Logo />
          <nav className="flex items-center gap-1">
            {([["racuni", "Računi", "file"], ["minimax", "Minimax", "chart"]] as const).map(([t, l, ic]) => (
              <button key={t} onClick={() => setTab(t)} className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition ${tab === t ? "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300" : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"}`}>
                <Ico n={ic} c="w-4 h-4" /><span className="hidden sm:inline">{l}</span></button>))}
            <button onClick={logout} className="ml-1 inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" title="Odjava"><Ico n="logout" c="w-4 h-4" /><span className="hidden sm:inline">Odjava</span></button>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6">
        {msg && <Banner msg={msg} onClose={() => setMsg("")} />}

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
                ["Izdani", "izdani", "upload", "text-violet-600 bg-violet-50 dark:bg-violet-500/10 dark:text-violet-300"], ["Knjiženi", "knjizeni", "check", "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-300"],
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
                      <td className="px-3"><Chip s={h.status === "ok" ? "Knjižen" : "Napaka"} /></td>
                      <td className="px-3 break-words text-slate-600 dark:text-slate-400">{h.napaka || (h.minimax_id ? `Minimax ID ${h.minimax_id}` : "")}</td></tr>))}
                  </tbody>
                </table>
                {dash && !dash.hist.length && <p className="px-5 py-8 text-center text-sm text-slate-500">Prenosov še ni.</p>}
              </div>
            </div>
          </section>)}

        {tab === "racuni" && (<>
          <div><h1 className="text-2xl font-bold tracking-tight">Računi</h1><p className="text-sm text-slate-500 mt-1">Naložite račun, preverite podatke in ga prenesite v Minimax.</p></div>
          <section
            onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={e => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}
            className={`${card} border-2 border-dashed p-8 text-center transition ${over ? "border-blue-500 bg-blue-50/60 dark:bg-blue-500/5" : "border-slate-300 dark:border-slate-700"}`}>
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300"><Ico n="upload" c="w-7 h-7" /></div>
            <p className="mt-4 font-semibold">{busy ? "Obdelujem …" : "Povlecite račune sem ali jih izberite"}</p>
            <p className="mt-1 text-sm text-slate-500">PDF, JPG ali PNG, do 10 MB na datoteko</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <label className={btnP}><Ico n="file" c="w-4 h-4" />Izberi datoteke<input hidden type="file" multiple accept="application/pdf,image/*" onChange={e => upload(e.target.files)} /></label>
              <label className={btnS}><Ico n="camera" c="w-4 h-4" />Fotografiraj<input hidden type="file" accept="image/*" capture="environment" onChange={e => upload(e.target.files)} /></label>
            </div>
          </section>

          <div className="grid items-start gap-6 lg:grid-cols-[20rem_1fr]">
            <ul className="space-y-2">
              {!list.length && <li className={`${card} p-6 text-center text-sm text-slate-500`}>Še ni računov. Naložite prvega.</li>}
              {list.map(i => (
                <li key={i.id}><button onClick={() => pick(i)} className={`flex w-full items-center gap-3 rounded-2xl border bg-white p-3.5 text-left shadow-sm transition hover:shadow dark:bg-slate-900 ${sel?.id === i.id ? "border-blue-500 ring-2 ring-blue-500/20" : "border-slate-200/80 dark:border-slate-800"}`}>
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-sm font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{ini(get(i.data, "dobavitelj.naziv"))}</div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{get(i.data, "dobavitelj.naziv") || i.filename}</div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-slate-500"><span className="truncate">{get(i.data, "stevilka_racuna") || "brez številke"}</span><span className="font-medium text-slate-700 dark:text-slate-300">{eur(get(i.data, "skupaj_bruto"))}</span></div>
                    <div className="mt-2"><Chip s={i.stanje} /></div>
                  </div>
                </button></li>))}
            </ul>

            {sel ? (
              <section className={`${card} space-y-5 p-5 sm:p-6`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0"><h2 className="text-lg font-bold tracking-tight">{get(d, "dobavitelj.naziv") || "Račun"}</h2><p className="mt-0.5 break-all text-xs text-slate-500">{sel.filename}</p></div>
                  <Chip s={sel.stanje} />
                </div>
                {sel.napaka && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">Zadnja napaka: {sel.napaka}</div>}
                {sel.warnings.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    <div className="mb-1 flex items-center gap-2 font-semibold"><Ico n="alert" c="w-4 h-4" />Za pregled</div>
                    <ul className="list-disc space-y-0.5 pl-5">{sel.warnings.map(w => <li key={w}>{w}</li>)}</ul>
                  </div>)}
                <div className="grid gap-4 sm:grid-cols-2">
                  {FIELDS.map(([p, l]) => (
                    <div key={p}><label className={lbl}>{l}</label>
                      <input className={inp} value={String(get(d, p))} disabled={locked} onChange={e => setSel({ ...sel, data: set(sel.data, p, e.target.value) })} /></div>))}
                </div>
                <div className="grid gap-3 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/50 sm:grid-cols-3">
                  {AMOUNTS.map(([p, l]) => (
                    <div key={p}><label className={lbl}>{l}</label>
                      <input className={`${inp} font-semibold tabular-nums`} value={String(get(d, p))} disabled={locked} onChange={e => setSel({ ...sel, data: set(sel.data, p, e.target.value) })} /></div>))}
                </div>
                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <button className={btnS} disabled={locked} onClick={() => save(false).catch(e => setMsg(e.message))}><Ico n="save" c="w-4 h-4" />Shrani</button>
                  {!locked && <button className={btnP} disabled={busy} onClick={openPreview}><Ico n="send" c="w-4 h-4" />Pregled in knjiženje v Minimax</button>}
                  <button className={btnS} onClick={exportZip}><Ico n="download" c="w-4 h-4" />Izvozi ZIP</button>
                  <button className="ml-auto inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10" onClick={remove}><Ico n="trash" c="w-4 h-4" />Izbriši</button>
                </div>

                {prev && (
                  <div className="space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 dark:border-indigo-500/30 dark:bg-indigo-500/5">
                    <div className="flex items-center gap-2 font-semibold"><Ico n="link" c="w-5 h-5 text-indigo-600" />Pregled pred knjiženjem</div>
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
                          <label key={c.CustomerId} className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-3 text-sm dark:bg-slate-900 ${choice.id === c.CustomerId ? "border-blue-500 ring-2 ring-blue-500/20" : "border-slate-200 dark:border-slate-700"}`}>
                            <input type="radio" name="st" className="mt-1" checked={choice.id === c.CustomerId} onChange={() => setChoice({ create: false, id: c.CustomerId })} />
                            <span>Uporabi obstoječo: <b>{c.Name}</b> <span className="text-slate-500">({c.TaxNumber || "brez dav. št."}, {c.City})</span></span></label>))}
                        <label className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-3 text-sm dark:bg-slate-900 ${choice.create ? "border-blue-500 ring-2 ring-blue-500/20" : "border-slate-200 dark:border-slate-700"}`}>
                          <input type="radio" name="st" className="mt-1" checked={choice.create} onChange={() => setChoice({ create: true, id: null })} />
                          <span>Ustvari novo stranko v Minimaxu <span className="text-slate-500">(po davčni številki)</span></span></label>
                      </div>)}
                    <p className="text-xs text-slate-500">Račun se v Minimaxu ustvari kot osnutek. Vrstice, konte in DDV nastavitve dopolni računovodja.</p>
                    <div className="flex flex-wrap gap-2">
                      <button className={btnP} disabled={!canPush || busy} onClick={push}><Ico n="check" c="w-4 h-4" />Potrdi in knjiži v Minimax</button>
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
