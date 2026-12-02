"""Minimax API odjemalec (OAuth2 password grant). Naslovi in polja so po uradni dokumentaciji moj.minimax.si/SI/API.
Preverjeno po dokumentaciji: token, GET customers (SearchString), POST customers/addbytaxnumber, GET currencies/code,
POST receivedinvoices, POST receivedinvoices/{id}/attachments. Pravih klicev v Minimax nisem mogel izvesti."""
import base64, os, re, threading, time
from datetime import date
import httpx

BASE = os.environ.get("MINIMAX_API_URL", "https://moj.minimax.si/si/api").rstrip("/")
TOKEN_URL = os.environ.get("MINIMAX_TOKEN_URL", "https://moj.minimax.si/si/aut/oauth20/token")
SCOPE = os.environ.get("MINIMAX_SCOPE", "minimax.si")
KEYS = ("MINIMAX_CLIENT_ID", "MINIMAX_CLIENT_SECRET", "MINIMAX_USERNAME", "MINIMAX_PASSWORD", "MINIMAX_ORG_ID")
_tok = {"v": None, "exp": 0.0, "fail_until": 0.0}
_lock = threading.Lock()
_cur = {}


class MinimaxError(Exception):
    pass


def configured() -> bool:
    return all(os.environ.get(k) for k in KEYS)


def has_credentials() -> bool:
    return all(os.environ.get(k) for k in KEYS[:4])


def org() -> str:
    return os.environ["MINIMAX_ORG_ID"]


def token(force=False) -> str:
    with _lock:
        if not force and _tok["v"] and time.time() < _tok["exp"] - 60:
            return _tok["v"]
        if time.time() < _tok["fail_until"]:      # preprečuje zaklep računa zaradi večkratnih napačnih prijav
            raise MinimaxError("Prijava v Minimax je bila pred kratkim neuspešna. Preveri podatke in poskusi čez minuto.")
        r = httpx.post(TOKEN_URL, timeout=30, data={
            "grant_type": "password", "client_id": os.environ["MINIMAX_CLIENT_ID"],
            "client_secret": os.environ["MINIMAX_CLIENT_SECRET"], "username": os.environ["MINIMAX_USERNAME"],
            "password": os.environ["MINIMAX_PASSWORD"], "scope": SCOPE})
        if r.status_code >= 400:
            _tok["fail_until"] = time.time() + 60
            raise MinimaxError(f"Prijava v Minimax ni uspela ({r.status_code}). Preveri ClientID, ClientSecret, uporabniško ime in geslo za API.")
        j = r.json()
        _tok.update(v=j["access_token"], exp=time.time() + int(j.get("expires_in", 3600)), fail_until=0.0)
        return _tok["v"]


def _norm(s):
    s = re.sub(r"\b(d\.?\s?o\.?\s?o\.?|d\.?\s?d\.?|s\.?\s?p\.?|d\.?\s?n\.?\s?o\.?|k\.?\s?d\.?)\b", " ", str(s or "").lower())
    return re.sub(r"[^a-z0-9čšžćđ]+", " ", s).strip()


def _digits8(x):
    return re.sub(r"\D", "", str(x or ""))[-8:]


def iso(d):
    return f"{d}T00:00:00" if d and re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(d)) else None


class Client:
    def __init__(self, log=None):
        self.log = log or (lambda **k: None)

    def request(self, method, path, json=None, params=None, redact=False):
        url = f"{BASE}/{path}"
        for attempt in range(2):
            h = {"Authorization": "Bearer " + token(force=attempt == 1)}
            r = httpx.request(method, url, json=json, params=params, headers=h, timeout=60)
            if r.status_code == 429 and attempt == 0:
                time.sleep(min(int(r.headers.get("Retry-After", "2") or 2), 5)); continue
            if r.status_code == 401 and attempt == 0:
                continue
            break
        self.log(method=method, url=url + (("?" + "&".join(f"{k}={v}" for k, v in params.items())) if params else ""),
                 status_code=r.status_code, request="(priponka)" if redact else str(json)[:1500], response=r.text[:1500])
        if r.status_code >= 400:
            raise MinimaxError(f"Minimax {r.status_code}: {r.text[:300]}")
        return r

    # --- stanje povezave
    def status(self):
        rows = self.request("GET", "currentuser/orgs").json()
        rows = rows if isinstance(rows, list) else (rows or {}).get("Rows", [])
        lst, ours = [], None
        for x in rows:
            o = x.get("Organisation") or x
            oid, name = o.get("ID") or o.get("OrganisationId"), o.get("Name")
            lst.append({"id": oid, "ime": name})
            if str(oid) == os.environ.get("MINIMAX_ORG_ID", ""):
                ours = name
        return {"organizacija": ours, "najdena": ours is not None, "organizacije": lst}

    # --- stranke
    def search_customers(self, text):
        r = self.request("GET", f"orgs/{org()}/customers", params={"SearchString": text, "CurrentPage": 1, "PageSize": 20})
        return (r.json() or {}).get("Rows", [])

    def find_customer(self, tax=None, reg=None, name=None, postal=None):
        """Vrstni red: davčna, matična, naziv, naslov. Samodejno uporabi le zanesljiv zadetek (davčna ali naziv + pošta)."""
        t = _digits8(tax)
        cands = []
        if t:
            rows = self.search_customers(t)
            for c in rows:
                if _digits8(c.get("TaxNumber")) == t:
                    return {"match": "tax", "customer": c, "kandidati": []}
            cands += rows
        if reg:
            cands += self.search_customers(re.sub(r"\D", "", str(reg)))
        if name:
            rows = self.search_customers(_norm(name) or name)
            cands += rows
            for c in rows:
                if _norm(c.get("Name")) == _norm(name) and postal and str(c.get("PostalCode") or "") == str(postal):
                    return {"match": "name_address", "customer": c, "kandidati": []}
        seen, out = set(), []
        for c in cands:
            if c.get("CustomerId") not in seen:
                seen.add(c.get("CustomerId")); out.append(c)
        return {"match": None, "customer": None, "kandidati": out[:5]}

    def create_customer_by_tax(self, tax):
        r = self.request("POST", f"orgs/{org()}/customers/addbytaxnumber({_digits8(tax)})")
        m = re.search(r"/(\d+)(?:\?.*)?$", r.headers.get("Location", ""))
        if m:
            return int(m.group(1))
        found = self.find_customer(tax=tax)
        if found["customer"]:
            return found["customer"]["CustomerId"]
        raise MinimaxError("Stranka je bila ustvarjena, ID pa ni bil vrnjen.")

    # --- šifranti
    def currency_id(self, code="EUR"):
        if code in _cur:
            return _cur[code]
        j = self.request("GET", f"orgs/{org()}/currencies/code({code})").json()
        cid = j.get("CurrencyId") or j.get("ID")
        if not cid:
            raise MinimaxError(f"Valuta {code} v Minimaxu ni bila najdena.")
        _cur[code] = cid
        return cid

    # --- računi
    def find_duplicate(self, customer_id, docref):
        """True/False, None če preverjanja ni bilo mogoče (struktura odgovora ni potrjena)."""
        try:
            rows = (self.request("GET", f"orgs/{org()}/receivedinvoices",
                                 params={"SearchString": docref, "CurrentPage": 1, "PageSize": 20}).json() or {}).get("Rows", [])
        except MinimaxError:
            return None
        for x in rows:
            blob = str(x)
            if str(docref) in blob and str(customer_id) in blob:
                return True
        return False

    def create_received_invoice(self, payload):
        r = self.request("POST", f"orgs/{org()}/receivedinvoices", json=payload)
        m = re.search(r"/(\d+)(?:\?.*)?$", r.headers.get("Location", ""))
        if not m:
            raise MinimaxError("Račun je bil ustvarjen, ID pa ni bil vrnjen. Preveri v Minimaxu.")
        return int(m.group(1))

    def add_attachment(self, invoice_id, data: bytes, filename, mime):
        self.request("POST", f"orgs/{org()}/receivedinvoices/{invoice_id}/attachments", redact=True,
                     json={"AttachmentData": base64.b64encode(data).decode(), "AttachmentFileName": filename,
                           "AttachmentMimeType": mime})


def to_payload(d: dict, customer_id: int, currency_id: int) -> dict:
    """Glava prejetega računa. API model nima vrstic in kontov: te dopolni računovodja v Minimaxu (račun je osnutek)."""
    dob = d.get("dobavitelj") or {}
    gross = d.get("skupaj_bruto")
    p = {"Customer": {"ID": customer_id}, "Currency": {"ID": currency_id}, "Status": "O",
         "DocumentReference": str(d.get("stevilka_racuna") or ""),
         "DateIssued": iso(d.get("datum_racuna")), "DateTransaction": iso(d.get("datum_storitve") or d.get("datum_racuna")),
         "DateDue": iso(d.get("datum_zapadlosti")), "DateReceived": f"{date.today().isoformat()}T00:00:00",
         "InvoiceAmount": gross, "InvoiceAmountDomesticCurrency": gross if (d.get("valuta") or "EUR") == "EUR" else None,
         "Notes": f"Uvoz iz aplikacije Račun AI. Dobavitelj: {dob.get('naziv') or ''}"[:250]}
    m = re.match(r"^(SI|RF)\s?(\d{2})\s?(.+)$", str(d.get("sklic") or "").strip(), re.I)
    if m:
        p.update(PaymentReferenceType=m.group(1).upper(), PaymentReferenceModel=m.group(2), PaymentReferenceNumber=m.group(3))
    return {k: v for k, v in p.items() if v is not None}
