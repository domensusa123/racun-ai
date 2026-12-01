import { useEffect, useState } from "react";

type Inv = { id: number; filename: string; status: string; data: any; warnings: string[]; error?: string };
const FIELDS: [string, string][] = [
  ["dobavitelj.naziv", "Dobavitelj"], ["dobavitelj.davcna_stevilka", "Davčna št."], ["dobavitelj.iban", "IBAN"],
  ["stevilka_racuna", "Številka računa"], ["datum_racuna", "Datum računa"], ["datum_zapadlosti", "Zapadlost"],
  ["skupaj_neto", "Neto"], ["skupaj_ddv", "DDV"], ["skupaj_bruto", "Skupaj"],
];
const get = (o: any, p: string) => p.split(".").reduce((a, k) => a?.[k], o) ?? "";
const set = (o: any, p: string, v: string) => {
  const c = structuredClone(o ?? {}); const ks = p.split("."); let t = c;
  ks.slice(0, -1).forEach(k => (t = t[k] ??= {})); t[ks[ks.length - 1]] = v === "" ? null : v; return c;
};
const inp = "w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2";
const btn = "rounded-lg px-4 py-2 font-semibold bg-blue-600 text-white disabled:opacity-50";

export default function App() {
  const [tok, setTok] = useState(localStorage.getItem("tok"));
  const [list, setList] = useState<Inv[]>([]);
  const [sel, setSel] = useState<Inv | null>(null);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [em, setEm] = useState(""); const [pw, setPw] = useState(""); const [code, setCode] = useState("");

  const logout = () => { localStorage.removeItem("tok"); setTok(null); setList([]); setSel(null); };
  const api = async (path: string, opt: RequestInit = {}) => {
    const r = await fetch("/api" + path, { ...opt, headers: { ...(opt.headers || {}), ...(tok ? { Authorization: "Bearer " + tok } : {}) } });
    if (r.status === 401 && tok) logout();
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.statusText);
    return r;
  };
  const load = async () => setList(await (await api("/invoices")).json());
  useEffect(() => { if (tok) load().catch(e => setMsg(e.message)); }, [tok]);

  const auth = async (kind: "login" | "register") => {
    try {
      const r = await fetch(`/api/auth/${kind}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: em, password: pw, code }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.detail);
      localStorage.setItem("tok", j.token); setTok(j.token); setMsg("");
    } catch (e: any) { setMsg(e.message); }
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return; setBusy(true); setMsg("");
    const fd = new FormData(); [...files].forEach(f => fd.append("files", f));
    try {
      const res: any[] = await (await api("/invoices", { method: "POST", body: fd })).json();
      const errs = res.filter(r => r.error).map(r => `${r.filename}: ${r.error}`);
      if (errs.length) setMsg(errs.join("\n"));
      await load(); const ok = res.find(r => !r.error); if (ok) setSel(ok);
    } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };

  const save = async (confirmIt: boolean) => {
    if (!sel) return;
    try {
      const u = await (await api(`/invoices/${sel.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: sel.data, confirm: confirmIt }) })).json();
      setSel(u); load();
    } catch (e: any) { setMsg(e.message); }
  };
  const exportZip = async () => {
    if (!sel) return;
    const b = await (await api(`/invoices/${sel.id}/export`)).blob();
    const a = document.createElement("a"); a.href = URL.createObjectURL(b);
    a.download = sel.filename.replace(/\.[^.]+$/, "") + "_minimax.zip"; a.click();
  };
  const remove = async () => { if (sel && window.confirm("Izbrišem račun?")) { await api(`/invoices/${sel.id}`, { method: "DELETE" }); setSel(null); load(); } };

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

  return (
    <main className="max-w-5xl mx-auto p-4 space-y-4">
      <header className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Račun AI</h1><button onClick={logout} className="text-sm underline">Odjava</button>
      </header>
      <section className="rounded-xl border-2 border-dashed border-stone-400 p-5 text-center space-y-3">
        <p>Naloži račune (PDF ali slika) ali jih fotografiraj</p>
        <div className="flex justify-center gap-2 flex-wrap">
          <label className={btn + " cursor-pointer"}>Izberi datoteke
            <input hidden type="file" multiple accept="application/pdf,image/*" onChange={e => upload(e.target.files)} /></label>
          <label className={btn + " cursor-pointer"}>Fotografiraj
            <input hidden type="file" accept="image/*" capture="environment" onChange={e => upload(e.target.files)} /></label>
        </div>
        {busy && <p className="text-sm">Berem račune …</p>}
        {msg && <p className="text-red-600 text-sm whitespace-pre-line">{msg}</p>}
      </section>
      <div className="grid md:grid-cols-[18rem_1fr] gap-4">
        <ul className="space-y-2">
          {list.map(i => (
            <li key={i.id}><button onClick={() => setSel(i)} className={`w-full text-left rounded-lg border p-3 bg-white dark:bg-stone-800 ${sel?.id === i.id ? "border-blue-600" : "border-stone-300 dark:border-stone-700"}`}>
              <div className="font-medium truncate">{get(i.data, "dobavitelj.naziv") || i.filename}</div>
              <div className="text-xs opacity-70">{get(i.data, "stevilka_racuna")} · {i.status === "potrjen" ? "✔ potrjen" : i.warnings.length ? `⚠ ${i.warnings.length}` : "za potrditev"}</div>
            </button></li>))}
        </ul>
        {sel && (
          <section className="rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 p-4 space-y-3">
            <h2 className="font-semibold break-all">{sel.filename}</h2>
            {sel.warnings.length > 0 && <ul className="text-amber-600 text-sm list-disc pl-5">{sel.warnings.map(w => <li key={w}>{w}</li>)}</ul>}
            <div className="grid sm:grid-cols-2 gap-3">
              {FIELDS.map(([p, l]) => (
                <label key={p} className="text-sm">{l}
                  <input className={inp} value={String(get(sel.data, p))} onChange={e => setSel({ ...sel, data: set(sel.data, p, e.target.value) })} /></label>))}
            </div>
            <div className="flex gap-2 flex-wrap">
              <button className={btn} onClick={() => save(false)}>Shrani</button>
              <button className={btn + " !bg-green-700"} onClick={() => save(true)}>Potrdi</button>
              <button className={btn + " !bg-stone-700"} onClick={exportZip}>Izvozi ZIP</button>
              <button className="px-4 py-2 text-red-600" onClick={remove}>Izbriši</button>
            </div>
          </section>)}
      </div>
    </main>);
}
