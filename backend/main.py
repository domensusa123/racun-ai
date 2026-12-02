import hashlib, hmac, io, json, os, re, secrets, zipfile, base64
from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation
from xml.etree import ElementTree as ET

import anthropic, jwt
import eslog
import minimax
from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy import JSON, Column, DateTime, ForeignKey, Integer, LargeBinary, String, create_engine, func
from sqlalchemy.orm import declarative_base, sessionmaker

SECRET = os.environ["JWT_SECRET"]            # obvezno; brez tega se strežnik ne zažene
MODEL = os.environ.get("CLAUDE_MODEL", "claude-sonnet-5-5")
DAILY = int(os.environ.get("MAX_PER_DAY", "200"))
MAX_BYTES, MAX_FILES = 10 * 1024 * 1024, 10
DB_URL = os.environ.get("DATABASE_URL", "sqlite:///./app.db")
DB_URL = re.sub(r"^postgres(ql)?://", "postgresql+psycopg2://", DB_URL)   # Render/Heroku format
INVITE = os.environ.get("INVITE_CODE", "")   # če je nastavljena, se lahko registrira samo, kdor jo pozna
engine = create_engine(DB_URL, pool_pre_ping=True)
SessionLocal, Base = sessionmaker(engine), declarative_base()


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    email = Column(String, unique=True, index=True)
    pw = Column(String)


class Invoice(Base):
    __tablename__ = "invoices"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    filename, mime = Column(String), Column(String)
    file = Column(LargeBinary)
    data, warnings = Column(JSON), Column(JSON)
    status = Column(String, default="pregled")
    created = Column(DateTime, default=datetime.utcnow)


Base.metadata.create_all(engine)
app = FastAPI(title="Račun AI")
_client = None


def db():
    s = SessionLocal()
    try:
        yield s
    finally:
        s.close()


# ---------- auth ----------
def hpw(p, salt=None):
    salt = salt or secrets.token_bytes(16)
    return salt.hex() + ":" + hashlib.scrypt(p.encode(), salt=salt, n=2**14, r=8, p=1).hex()


def vpw(p, stored):
    salt, h = stored.split(":")
    return hmac.compare_digest(hpw(p, bytes.fromhex(salt)).split(":")[1], h)


def me(authorization: str = Header(""), s=Depends(db)):
    try:
        uid = int(jwt.decode(authorization.removeprefix("Bearer "), SECRET, algorithms=["HS256"])["sub"])
    except Exception:
        raise HTTPException(401, "Prijava je potekla.")
    u = s.get(User, uid)
    if not u:
        raise HTTPException(401, "Neznan uporabnik.")
    return u


class Cred(BaseModel):
    email: str
    password: str
    code: str = ""


def token(u):
    return {"token": jwt.encode({"sub": str(u.id), "exp": datetime.utcnow() + timedelta(hours=12)}, SECRET)}


@app.post("/api/auth/register")
def register(c: Cred, s=Depends(db)):
    if INVITE and not hmac.compare_digest(c.code, INVITE):
        raise HTTPException(403, "Napačna koda za registracijo.")
    e = c.email.strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", e) or len(c.password) < 10:
        raise HTTPException(400, "Veljaven e-naslov in geslo z vsaj 10 znaki.")
    if s.query(User).filter_by(email=e).first():
        raise HTTPException(400, "E-naslov je že registriran.")
    u = User(email=e, pw=hpw(c.password))
    s.add(u); s.commit()
    return token(u)


@app.post("/api/auth/login")
def login(c: Cred, s=Depends(db)):
    u = s.query(User).filter_by(email=c.email.strip().lower()).first()
    if not u or not vpw(c.password, u.pw):
        raise HTTPException(401, "Napačen e-naslov ali geslo.")
    return token(u)


# ---------- AI ekstrakcija ----------
PROMPT = """Preberi priloženi račun (A4 račun ali paragon) in vrni SAMO JSON brez razlage.
Če podatka ni, vrni null. Zneski so števila s piko. Datumi YYYY-MM-DD.
Preglej celoten račun. Davčna številka je lahko »ID za DDV« (8 mest, brez SI). IBAN je lahko »TRR«. Zapadlost je lahko »rok plačila«.
{"dobavitelj":{"naziv":str,"naslov":str,"posta":str,"kraj":str,"drzava":"SI","davcna_stevilka":str,"id_ddv":str,"iban":str},
"stevilka_racuna":str,"datum_racuna":str,"datum_storitve":str,"datum_zapadlosti":str,"valuta":"EUR","sklic":str,
"ddv_razclenitev":[{"stopnja":number,"osnova":number,"ddv":number}],
"skupaj_neto":number,"skupaj_ddv":number,"skupaj_bruto":number,
"postavke":[{"opis":str,"kolicina":number,"cena":number,"znesek":number,"ddv_stopnja":number}]}"""


def sniff(b: bytes):
    if b[:4] == b"%PDF": return "application/pdf"
    if b[:3] == b"\xff\xd8\xff": return "image/jpeg"
    if b[:8] == b"\x89PNG\r\n\x1a\n": return "image/png"
    if b[:4] == b"RIFF" and b[8:12] == b"WEBP": return "image/webp"


def extract(data: bytes, mime: str) -> dict:
    global _client
    _client = _client or anthropic.Anthropic()   # ključ iz okolja ANTHROPIC_API_KEY
    kind = "document" if mime == "application/pdf" else "image"
    block = {"type": kind, "source": {"type": "base64", "media_type": mime, "data": base64.b64encode(data).decode()}}
    msgs = [{"role": "user", "content": [block, {"type": "text", "text": PROMPT + eslog.PROMPT_EXTRA}]}]
    for _ in range(3):                            # popravljanje neveljavnih odgovorov
        r = _client.messages.create(model=MODEL, max_tokens=3000, messages=msgs)
        text = "".join(b.text for b in r.content if b.type == "text")
        try:
            d = json.loads(re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.M).strip())
            if isinstance(d, dict):
                return d
        except json.JSONDecodeError:
            pass
        msgs += [{"role": "assistant", "content": text},
                 {"role": "user", "content": "Odgovor ni veljaven JSON. Vrni SAMO veljaven JSON po shemi."}]
    raise HTTPException(502, "AI ni vrnil veljavnih podatkov.")


def dec(x):
    try: return Decimal(str(x).replace(",", "."))
    except (InvalidOperation, TypeError): return None


def davcna_ok(ds):
    ds = re.sub(r"\D", "", str(ds or ""))[-8:]
    if len(ds) != 8: return False
    k = 11 - (sum(int(ds[i]) * (8 - i) for i in range(7)) % 11)
    return k != 11 and (0 if k == 10 else k) == int(ds[7])


def validate(d):
    w, dob = [], d.get("dobavitelj") or {}
    if not dob.get("davcna_stevilka") and dob.get("id_ddv"):
        dob["davcna_stevilka"] = re.sub(r"\D", "", str(dob["id_ddv"]))[-8:]
        d["dobavitelj"] = dob
    n, v, b = dec(d.get("skupaj_neto")), dec(d.get("skupaj_ddv")), dec(d.get("skupaj_bruto"))
    if None in (n, v, b): w.append("Manjkajo skupni zneski.")
    elif abs(n + v - b) > Decimal("0.02"): w.append(f"Neto + DDV ({n + v}) se ne ujema s skupaj ({b}).")
    if not d.get("stevilka_racuna"): w.append("Manjka številka računa.")
    if not d.get("datum_racuna"): w.append("Manjka datum računa.")
    if (dob.get("drzava") or "SI") == "SI":
        if not dob.get("davcna_stevilka"): w.append("Davčne številke ni bilo mogoče prebrati.")
        elif not davcna_ok(dob["davcna_stevilka"]): w.append("Davčna številka ne prestane kontrolne cifre.")
    return w


def build_xml(d):
    """POZOR: imena elementov so začasna. Uskladi z miniMAXUvozKnjigovodstvo.xsd."""
    dob, root = d.get("dobavitelj") or {}, ET.Element("MinimaxUvoz")
    st = ET.SubElement(root, "Stranka")
    for t, k in [("Naziv", "naziv"), ("Naslov", "naslov"), ("PostnaStevilka", "posta"), ("Kraj", "kraj"),
                 ("Drzava", "drzava"), ("DavcnaStevilka", "davcna_stevilka"), ("IdZaDDV", "id_ddv"), ("TRR", "iban")]:
        ET.SubElement(st, t).text = str(dob.get(k) or "")
    rc = ET.SubElement(root, "PrejetiRacun")
    for t, k in [("StevilkaRacuna", "stevilka_racuna"), ("DatumRacuna", "datum_racuna"), ("DatumStoritve", "datum_storitve"),
                 ("DatumZapadlosti", "datum_zapadlosti"), ("Valuta", "valuta"), ("Sklic", "sklic"),
                 ("ZnesekNeto", "skupaj_neto"), ("ZnesekDDV", "skupaj_ddv"), ("ZnesekSkupaj", "skupaj_bruto")]:
        ET.SubElement(rc, t).text = str(d.get(k) or "")
    rz = ET.SubElement(rc, "DDVRazclenitev")
    for r in d.get("ddv_razclenitev") or []:
        v = ET.SubElement(rz, "Vrstica")
        for t, k in [("Stopnja", "stopnja"), ("Osnova", "osnova"), ("DDV", "ddv")]:
            ET.SubElement(v, t).text = str(r.get(k) or "")
    ET.indent(root)
    return ET.tostring(root, encoding="utf-8", xml_declaration=True)


# ---------- računi ----------
def out(i):
    return {"id": i.id, "filename": i.filename, "status": i.status, "warnings": i.warnings,
            "created": i.created.isoformat(), "data": i.data}


def own(s, u, iid):
    i = s.get(Invoice, iid)
    if not i or i.user_id != u.id:
        raise HTTPException(404, "Račun ne obstaja.")
    return i


@app.post("/api/invoices")
def upload(files: list[UploadFile] = File(...), u=Depends(me), s=Depends(db)):
    if len(files) > MAX_FILES: raise HTTPException(400, f"Največ {MAX_FILES} datotek naenkrat.")
    start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    today = s.query(func.count(Invoice.id)).filter(Invoice.user_id == u.id, Invoice.created >= start).scalar()
    if today + len(files) > DAILY: raise HTTPException(429, "Dnevna omejitev obdelav je dosežena.")
    res = []
    for f in files:
        b = f.file.read(MAX_BYTES + 1)
        mime = sniff(b)
        if len(b) > MAX_BYTES or not mime:
            res.append({"filename": f.filename, "error": "Nepodprta ali prevelika datoteka (PDF, JPG, PNG, WEBP do 10 MB)."}); continue
        try:
            d = extract(b, mime)
        except Exception as e:
            res.append({"filename": f.filename, "error": f"Obdelava ni uspela: {getattr(e, 'detail', e)}"}); continue
        i = Invoice(user_id=u.id, filename=os.path.basename(f.filename or "racun")[:200], mime=mime, file=b, data=d, warnings=validate(d))
        s.add(i); s.commit(); s.refresh(i)
        res.append(out(i))
    return res


@app.get("/api/invoices")
def list_(u=Depends(me), s=Depends(db)):
    return [out(i) for i in s.query(Invoice).filter_by(user_id=u.id).order_by(Invoice.id.desc()).limit(200)]


class Upd(BaseModel):
    data: dict
    confirm: bool = False


@app.put("/api/invoices/{iid}")
def update(iid: int, b: Upd, u=Depends(me), s=Depends(db)):
    i = own(s, u, iid)
    i.data, i.warnings = b.data, validate(b.data)
    i.status = "potrjen" if b.confirm else "pregled"
    s.commit()
    return out(i)


@app.delete("/api/invoices/{iid}")
def delete(iid: int, u=Depends(me), s=Depends(db)):
    s.delete(own(s, u, iid)); s.commit()
    return {"ok": True}


@app.post("/api/invoices/{iid}/minimax")
def to_minimax(iid: int, u=Depends(me), s=Depends(db)):
    i = own(s, u, iid)
    if not minimax.configured():
        raise HTTPException(400, "Povezava z Minimaxom še ni nastavljena na strežniku.")
    if i.status != "potrjen":
        raise HTTPException(400, "Račun najprej potrdi.")
    try:
        res = minimax.post_received_invoice(minimax.to_payload(i.data))
    except Exception as e:
        raise HTTPException(502, f"Pošiljanje v Minimax ni uspelo: {e}")
    return {"ok": True, "odgovor": res}


@app.get("/api/invoices/{iid}/export")
def export(iid: int, u=Depends(me), s=Depends(db)):
    i = own(s, u, iid)
    base = re.sub(r"\.[^.]+$", "", i.filename)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr(i.filename, i.file)
        z.writestr(base + ".xml", eslog.build_xml(i.data))
        z.writestr(base + ".json", json.dumps(i.data, ensure_ascii=False, indent=2))
    return Response(buf.getvalue(), media_type="application/zip",
                    headers={"Content-Disposition": f'attachment; filename="{base}_minimax.zip"'})


if os.path.isdir("static"):
    app.mount("/", StaticFiles(directory="static", html=True), name="static")
