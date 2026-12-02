"""Povezava z Minimax API (OAuth2). POZOR: naslova in polja so NEPREVERJENA, dokler jih ne uskladiš z dokumentacijo
na moj.minimax.si/SI/API. Naslove lahko prepišeš z okoljskima spremenljivkama MINIMAX_API_URL in MINIMAX_TOKEN_URL."""
import os, time
import httpx

BASE = os.environ.get("MINIMAX_API_URL", "https://moj.minimax.si/SI/API/api").rstrip("/")
TOKEN_URL = os.environ.get("MINIMAX_TOKEN_URL", "https://moj.minimax.si/SI/AUT/oauth20/token")
KEYS = ("MINIMAX_CLIENT_ID", "MINIMAX_CLIENT_SECRET", "MINIMAX_USERNAME", "MINIMAX_PASSWORD", "MINIMAX_ORG_ID")
_tok = {"v": None, "exp": 0.0}


def configured() -> bool:
    return all(os.environ.get(k) for k in KEYS)


def token() -> str:
    if _tok["v"] and time.time() < _tok["exp"] - 60:
        return _tok["v"]
    r = httpx.post(TOKEN_URL, timeout=30, data={
        "grant_type": "password", "client_id": os.environ["MINIMAX_CLIENT_ID"],
        "client_secret": os.environ["MINIMAX_CLIENT_SECRET"], "username": os.environ["MINIMAX_USERNAME"],
        "password": os.environ["MINIMAX_PASSWORD"], "scope": "minimax.si"})
    r.raise_for_status()
    j = r.json()
    _tok.update(v=j["access_token"], exp=time.time() + int(j.get("expires_in", 3600)))
    return _tok["v"]


def to_payload(d: dict) -> dict:
    """PLACEHOLDER preslikava: uskladi z dokumentacijo za vnos prejetega računa."""
    dob = d.get("dobavitelj") or {}
    return {"SupplierName": dob.get("naziv"), "SupplierTaxNumber": dob.get("davcna_stevilka"),
            "InvoiceNumber": d.get("stevilka_racuna"), "InvoiceDate": d.get("datum_racuna"),
            "DueDate": d.get("datum_zapadlosti"), "Currency": d.get("valuta") or "EUR",
            "TotalNet": d.get("skupaj_neto"), "TotalVat": d.get("skupaj_ddv"), "TotalGross": d.get("skupaj_bruto"),
            "Reference": d.get("sklic"), "SupplierIban": dob.get("iban")}


def post_received_invoice(payload: dict) -> dict:
    url = f"{BASE}/orgs/{os.environ['MINIMAX_ORG_ID']}/receivedinvoices"
    r = httpx.post(url, json=payload, headers={"Authorization": "Bearer " + token()}, timeout=60)
    if r.status_code >= 400:
        raise RuntimeError(f"Minimax {r.status_code}: {r.text[:400]}")
    return r.json() if r.content else {}
