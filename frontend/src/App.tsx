import { useEffect, useState } from "react";

type Inv = { id: number; filename: string; status: string; stanje: string; vrsta: string; data: any; warnings: string[]; napaka?: string | null; minimax_id?: string | null };
const FIELDS: [string, string][] = [
  ["dobavitelj.naziv", "Dobavitelj"], ["dobavitelj.davcna_stevilka", "Davčna št."], ["dobavitelj.iban", "IBAN"],
  ["stevilka_racuna", "Številka računa"], ["datum_racuna", "Datum računa"], ["datum_storitve", "Datum storitve"],
  ["datum_zapadlosti", "Zapadlost"], ["skupaj_neto", "Neto"], ["skupaj_ddv", "DDV"], ["skupaj_bruto", "Skupaj"],
];
const CHIP: Record<string, string> = {
  "Čaka na pregled": "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
  "Pripravljen za knjiženje": "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200",
  "Knjižen": "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200",
  "Napaka": "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200",
};
const get = (o: any, p: string) => p.split(".").reduce((a, k) => a?.[k], o) ?? "";
const set = (o: any, p: string, v: string) => {
  const c = structuredClone(o ?? {}); const ks = p.split("."); let t = c;
  ks.slice(0, -1).forEach(k => (t = t[k] ??= {})); t[ks[ks.length - 1]] = v === "" ? null : v; return c;
};
const inp = "w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2";
const btn = "rounded-lg px-4 py-2 font-semibold bg-blue-600 text-white disabled:opacity-50";
const card = "rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 p-4";
const Chip = ({ s }: { s: string }) => <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${CHIP[s] || ""}`}>{s}</span>;

export default function App() {
  const [tok, setTok] = useState(localStorage.getItem("tok"));
  const [tab, setTab] = useState<"racuni" | "minimax">("racuni");
  const [list, setList] = useState<Inv[]>([]);
  const [sel, setSel] = useState<Inv | null>(null);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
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

  if (!tok) return (
    <main className="max-w-sm mx-auto p-6 space-y-3">
      <h1 className="text-2xl font-bold">Račun AI</h1>
      <input className={inp} placeholder="E-naslov" value={em} onChange={e => setEm(e.target.value)} />
      <input className={inp} type="password" placeholder="Geslo (vsaj 10 znakov)" value={pw} onChange={e => setPw(e.target.value)} />
      <input className={inp} placeholder="Koda za registracijo (samo ob registraciji)" value={code} onChange={e => setCode(e.target.value)} />
      <div className="flex gap-2"><button className={btn} onClick={() => auth("login")}>Prijava</button>
        <button className="rounded-lg px-4 py-2 border border-stone-400" onClick={() => auth("register")}>Registracija</button></div>
      {msg && <p className="text-red-600 text-sm">{msg}</p>}
    </main>);

  const d = sel?.data || {};
  const stranka = prev?.stranka;
  const blocked = !!prev?.podvojen || prev?.vrsta !== "prejeti" || !prev?.povezano;
  const needPartner = prev && !stranka?.customer;
  const canPush = !!prev && !blocked && (!needPartner || choice.create || !!choice.id);

  return (
    <main className="max-w-5xl mx-auto p-4 space-y-4">
      <header className="flex justify-between items-center gap-3 flex-wrap">
        <h1 className="text-2xl font-bold">Račun AI</h1>
        <nav className="flex gap-1 text-sm">
          {(["racuni", "minimax"] as const).map(t => (
            <button key={t} onClick={() => setTab(t)} className={`px-3 py-1.5 rounded-lg ${tab === t ? "bg-blue-600 text-white" : "border border-stone-300 dark:border-stone-700"}`}>
              {t === "racuni" ? "Računi" : "Minimax"}</button>))}
          <button onClick={logout} className="px-3 py-1.5 underline">Odjava</button>
        </nav>
      </header>

      {tab === "minimax" && (
        <section className="space-y-4">
          <div className={card}>
            <div className="flex justify-between items-center gap-2 flex-wrap">
              <div>
                <div className="font-semibold">Povezava z Minimaxom</div>
                <div className={`text-sm ${dash?.st?.povezano ? "text-green-600" : "text-amber-600"}`}>
                  {!dash ? "Preverjam …" : dash.st.povezano ? `Povezano${dash.st.organizacija ? ": " + dash.st.organizacija : ""}${dash.st.najdena === false ? " (organizacija iz nastavitev ni na seznamu)" : ""}` : dash.st.sporocilo || "Ni povezano"}
                </div>
                {dash?.st?.sporocilo && dash.st.povezano && <div className="text-sm text-amber-600">{dash.st.sporocilo}</div>}
                {dash?.st?.povezano && (!dash.st.nastavljeno || dash.st.najdena === false) && (dash.st.organizacije || []).map((o: any) => (
                  <div key={o.id} className="text-sm">{o.ime}: <code>{o.id}</code></div>))}
              </div>
              <button className={btn} onClick={loadDash}>Preveri povezavo</button>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {dash && ([["Prepoznani računi", "prepoznani"], ["Prejeti", "prejeti"], ["Izdani", "izdani"], ["Knjiženi", "knjizeni"], ["Čakajo na potrditev", "cakajo"], ["Neuspešni prenosi", "neuspesni"]] as const).map(([l, k]) => (
              <div key={k} className={card}><div className="text-2xl font-bold">{dash.stats[k]}</div><div className="text-sm opacity-70">{l}</div></div>))}
          </div>
          <div className={card}>
            <div className="font-semibold mb-2">Zgodovina prenosov</div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left opacity-70"><th className="py-1 pr-3">Čas</th><th className="pr-3">Račun</th><th className="pr-3">Stanje</th><th>Opomba</th></tr></thead>
                <tbody>{(dash?.hist || []).map((h: any) => (
                  <tr key={h.id} className="border-t border-stone-200 dark:border-stone-700">
                    <td className="py-1 pr-3 whitespace-nowrap">{new Date(h.cas + "Z").toLocaleString("sl-SI")}</td>
                    <td className="pr-3 break-all">{h.racun}</td>
                    <td className="pr-3"><Chip s={h.status === "ok" ? "Knjižen" : "Napaka"} /></td>
                    <td className="break-words">{h.napaka || (h.minimax_id ? `Minimax ID ${h.minimax_id}` : "")}</td></tr>))}
                </tbody>
              </table>
              {dash && !dash.hist.length && <p className="text-sm opacity-70 py-2">Prenosov še ni.</p>}
            </div>
          </div>
        </section>)}

      {tab === "racuni" && (<>
        <section className="rounded-xl border-2 border-dashed border-stone-400 p-5 text-center space-y-3">
          <p>Naloži račune (PDF ali slika) ali jih fotografiraj</p>
          <div className="flex justify-center gap-2 flex-wrap">
            <label className={btn + " cursor-pointer"}>Izberi datoteke
              <input hidden type="file" multiple accept="application/pdf,image/*" onChange={e => upload(e.target.files)} /></label>
            <label className={btn + " cursor-pointer"}>Fotografiraj
              <input hidden type="file" accept="image/*" capture="environment" onChange={e => upload(e.target.files)} /></label>
          </div>
          {busy && <p className="text-sm">Delam …</p>}
        </section>
        {msg && <p className={`text-sm whitespace-pre-line ${msg.startsWith("✔") ? "text-green-600" : "text-red-600"}`}>{msg}</p>}
        <div className="grid md:grid-cols-[18rem_1fr] gap-4">
          <ul className="space-y-2">
            {list.map(i => (
              <li key={i.id}><button onClick={() => pick(i)} className={`w-full text-left rounded-lg border p-3 bg-white dark:bg-stone-800 ${sel?.id === i.id ? "border-blue-600" : "border-stone-300 dark:border-stone-700"}`}>
                <div className="font-medium truncate">{get(i.data, "dobavitelj.naziv") || i.filename}</div>
                <div className="flex items-center gap-2 mt-1 flex-wrap"><span className="text-xs opacity-70">{get(i.data, "stevilka_racuna")}</span><Chip s={i.stanje} />
                  {i.vrsta === "izdani" && <span className="text-xs opacity-70">izdani</span>}</div>
              </button></li>))}
          </ul>
          {sel && (
            <section className={card + " space-y-3"}>
              <div className="flex justify-between gap-2 items-start"><h2 className="font-semibold break-all">{sel.filename}</h2><Chip s={sel.stanje} /></div>
              {sel.napaka && <p className="text-red-600 text-sm">Zadnja napaka: {sel.napaka}</p>}
              {sel.warnings.length > 0 && <ul className="text-amber-600 text-sm list-disc pl-5">{sel.warnings.map(w => <li key={w}>{w}</li>)}</ul>}
              <div className="grid sm:grid-cols-2 gap-3">
                {FIELDS.map(([p, l]) => (
                  <label key={p} className="text-sm">{l}
                    <input className={inp} value={String(get(d, p))} disabled={sel.stanje === "Knjižen"} onChange={e => setSel({ ...sel, data: set(sel.data, p, e.target.value) })} /></label>))}
              </div>
              <div className="flex gap-2 flex-wrap">
                <button className={btn} disabled={sel.stanje === "Knjižen"} onClick={() => save(false).catch(e => setMsg(e.message))}>Shrani</button>
                {sel.stanje !== "Knjižen" && <button className={btn + " !bg-indigo-700"} disabled={busy} onClick={openPreview}>Pregled in knjiženje v Minimax</button>}
                <button className={btn + " !bg-stone-700"} onClick={exportZip}>Izvozi ZIP</button>
                <button className="px-4 py-2 text-red-600" onClick={remove}>Izbriši</button>
              </div>

              {prev && (
                <div className="rounded-lg border border-indigo-400 p-3 space-y-2 text-sm">
                  <div className="font-semibold">Pregled pred knjiženjem</div>
                  <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1">
                    <div>Vrsta računa: <b>{prev.vrsta}</b></div>
                    <div>Dobavitelj: <b>{get(d, "dobavitelj.naziv")}</b></div>
                    <div>Številka: <b>{get(d, "stevilka_racuna")}</b></div>
                    <div>Datum / zapadlost: <b>{get(d, "datum_racuna")} / {get(d, "datum_zapadlosti") || "—"}</b></div>
                    <div>Neto: <b>{get(d, "skupaj_neto")}</b></div>
                    <div>DDV: <b>{get(d, "skupaj_ddv")}</b></div>
                    <div>Skupaj: <b>{get(d, "skupaj_bruto")}</b></div>
                    <div>Stranka v Minimaxu: <b>{stranka?.customer ? `najdena (${stranka.customer.Name})` : stranka ? "ni najdena" : "—"}</b></div>
                  </div>
                  {prev.akcija && <p>Predvidena akcija: {prev.akcija}</p>}
                  {prev.podvojen && <p className="text-red-600">⚠ {prev.podvojen}</p>}
                  {prev.opozorila?.map((o: string) => <p key={o} className="text-amber-600">⚠ {o}</p>)}
                  {needPartner && !blocked && (
                    <div className="space-y-1">
                      {(stranka?.kandidati || []).map((c: any) => (
                        <label key={c.CustomerId} className="flex gap-2 items-start"><input type="radio" name="st" checked={choice.id === c.CustomerId}
                          onChange={() => setChoice({ create: false, id: c.CustomerId })} /><span>Uporabi obstoječo: {c.Name} ({c.TaxNumber || "brez dav. št."}, {c.City})</span></label>))}
                      <label className="flex gap-2 items-start"><input type="radio" name="st" checked={choice.create}
                        onChange={() => setChoice({ create: true, id: null })} /><span>Ustvari novo stranko v Minimaxu (po davčni številki)</span></label>
                    </div>)}
                  <p className="opacity-70">Račun se v Minimaxu ustvari kot osnutek. Vrstice, konte in DDV nastavitve dopolni računovodja.</p>
                  <div className="flex gap-2 flex-wrap">
                    <button className={btn} disabled={!canPush || busy} onClick={push}>Potrdi in knjiži v Minimax</button>
                    <button className="rounded-lg px-4 py-2 border border-stone-400" onClick={() => setPrev(null)}>Uredi podatke</button>
                  </div>
                </div>)}
            </section>)}
        </div>
      </>)}
    </main>);
}
