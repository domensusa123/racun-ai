"""Izdelava e-SLOG 2.0 (INVOIC) XML za uvoz računov v Minimax. Struktura je povzeta po delujočem primeru iz Minimaxa."""
import re
from xml.sax.saxutils import escape

STD = (22.0, 9.5, 5.0)
PROMPT_EXTRA = """
Dodatno v JSON dodaj polje "kupec" (podjetje, ki je račun prejelo): {"naziv": str, "naslov": str, "posta": str, "kraj": str, "drzava": "SI", "davcna_stevilka": str, "id_ddv": str}
in v objekt "dobavitelj" polje "maticna_stevilka" (matična številka, če je navedena)."""


def _n(x):
    try:
        return float(str(x).replace(",", "."))
    except (TypeError, ValueError):
        return None


def m(x, nd=2):
    return f"{x:.{nd}f}"


def T(tag, val):
    return None if val is None or str(val) == "" else (tag, str(val), [])


def E(tag, *kids):
    return (tag, None, [k for k in kids if k is not None])


def render(node, depth=1):
    tag, text, kids = node
    pad = "  " * depth
    if text is not None:
        return f"{pad}<{tag}>{escape(text)}</{tag}>\n"
    return f"{pad}<{tag}>\n" + "".join(render(k, depth + 1) for k in kids) + f"{pad}</{tag}>\n"


def _vat(p):
    idv = re.sub(r"\s", "", str(p.get("id_ddv") or "")).upper()
    if idv:
        return idv if idv[:2].isalpha() else "SI" + idv
    return re.sub(r"\D", "", str(p.get("davcna_stevilka") or ""))


def _nad(code, p):
    drz = (p.get("drzava") or "SI").upper()
    return E("S_NAD", T("D_3035", code), E("C_C080", T("D_3036", p.get("naziv"))),
             E("C_C059", T("D_3042", p.get("naslov"))), T("D_3164", p.get("kraj")),
             E("C_C819", T("D_3228", "SLOVENIJA" if drz == "SI" else drz)),
             T("D_3251", p.get("posta")), T("D_3207", drz))


def _party(code, p, iban=None, bic=None):
    kids = [_nad(code, p)]
    if iban:
        kids.append(E("S_FII", T("D_3035", "RB" if code == "SE" else "BB"),
                      E("C_C078", T("D_3194", re.sub(r"\s", "", iban))),
                      E("C_C088", T("D_3433", bic)) if bic else None))
    refs = [("0199", re.sub(r"\D", "", str(p.get("maticna_stevilka") or "")))]
    vat = _vat(p)
    refs += [("VA", vat), ("AHP", vat)]
    for q, v in refs:
        if v:
            kids.append(E("G_SG3", E("S_RFF", E("C_C506", T("D_1153", q), T("D_1154", v)))))
    if vat:
        kids.append(E("G_SG5", E("S_CTA", T("D_3139", "IC")),
                      E("S_COM", E("C_C076", T("D_3148", vat), T("D_3155", "9949")))))
    return E("G_SG2", *kids)


def _near(n, v):
    return min(list(STD) + [0.0], key=lambda s: abs(n * s / 100 - v)) if n else 0.0


def _rows(d):
    out = []
    for r in d.get("ddv_razclenitev") or []:
        o, v = _n(r.get("osnova")), _n(r.get("ddv")) or 0.0
        if o is None:
            continue
        s = _n(r.get("stopnja"))
        out.append((s if s is not None else _near(o, v), o, v))
    if not out:
        n, v = _n(d.get("skupaj_neto")) or 0.0, _n(d.get("skupaj_ddv")) or 0.0
        out = [(_near(n, v), n, v)]
    return out


def build_xml(d: dict) -> bytes:
    dob, kup = d.get("dobavitelj") or {}, d.get("kupec") or {}
    rows = _rows(d)
    net = _n(d.get("skupaj_neto"));  vat = _n(d.get("skupaj_ddv"));  gross = _n(d.get("skupaj_bruto"))
    net = sum(r[1] for r in rows) if net is None else net
    vat = sum(r[2] for r in rows) if vat is None else vat
    gross = net + vat if gross is None else gross
    num, dat = str(d.get("stevilka_racuna") or ""), d.get("datum_racuna")
    k = [E("S_UNH", T("D_0062", num), E("C_S009", T("D_0065", "INVOIC"), T("D_0052", "D"), T("D_0054", "01B"), T("D_0051", "UN"))),
         E("S_BGM", E("C_C002", T("D_1001", "380")), E("C_C106", T("D_1004", num))),
         E("S_DTM", E("C_C507", T("D_2005", "137"), T("D_2380", dat))),
         E("S_DTM", E("C_C507", T("D_2005", "131"), T("D_2380", d.get("datum_storitve") or dat))),
         E("S_FTX", T("D_4451", "DOC"), E("C_C107", T("D_4441", "P3")), E("C_C108", T("D_4440", "urn:cen.eu:en16931:2017")))]
    if d.get("sklic"):
        k.append(E("G_SG1", E("S_RFF", E("C_C506", T("D_1153", "PQ"), T("D_1154", d["sklic"])))))
    k += [E("G_SG2", _nad("DP", kup)), _party("BY", kup), _party("SE", dob, dob.get("iban"), dob.get("bic")),
          E("G_SG7", E("S_CUX", E("C_C504", T("D_6347", "2"), T("D_6345", d.get("valuta") or "EUR"))))]
    if d.get("datum_zapadlosti"):
        k.append(E("G_SG8", E("S_PAT", T("D_4279", "1")),
                   E("S_DTM", E("C_C507", T("D_2005", "13"), T("D_2380", d["datum_zapadlosti"]))),
                   E("S_PAI", E("C_C534", T("D_4461", "30")))))
    moa = lambda q, a: E("S_MOA", E("C_C516", T("D_5025", q), T("D_5004", m(a))))
    tax = lambda r: E("S_TAX", T("D_5283", "7"), E("C_C241", T("D_5153", "VAT")),
                      E("C_C243", T("D_5278", m(r))), T("D_5305", "S" if r > 0 else "Z"))
    opisi = "; ".join(str(p.get("opis")) for p in d.get("postavke") or [] if p.get("opis"))[:250]
    for i, (r, o, v) in enumerate(rows, 1):
        desc = opisi if len(rows) == 1 and opisi else f"Blago/storitve, DDV {m(r)} %"
        k.append(E("G_SG26", E("S_LIN", T("D_1082", i)),
                   E("S_IMD", T("D_7077", "F"), E("C_C273", T("D_7008", desc))),
                   E("S_QTY", E("C_C186", T("D_6063", "47"), T("D_6060", "1.000000"), T("D_6411", "H87"))),
                   E("G_SG27", moa("203", o)), E("G_SG27", moa("38", o + v)),
                   E("G_SG29", E("S_PRI", E("C_C509", T("D_5125", "AAA"), T("D_5118", m(o, 6))))),
                   E("G_SG29", E("S_PRI", E("C_C509", T("D_5125", "AAB"), T("D_5118", m(o, 6))))),
                   E("G_SG34", tax(r), moa("125", o), moa("124", v))))
    for q, a in [("79", net), ("260", 0.0), ("389", net), ("176", vat), ("388", gross), ("113", 0.0), ("9", gross)]:
        k.append(E("G_SG50", moa(q, a)))
    for r, o, v in rows:
        k.append(E("G_SG52", tax(r), moa("125", o), moa("124", v)))
    head = ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<?xml-stylesheet type="text/xsl" href="https://moj.minimax.si/SI/CommonWeb/documents/transforms/Vizualizacija_eSLOG_SAOP_2.0.xslt"?>\n'
            '<Invoice xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns="urn:eslog:2.00">\n'
            '  <M_INVOIC Id="data">\n')
    return (head + "".join(render(x, 2) for x in k) + "  </M_INVOIC>\n</Invoice>\n").encode("utf-8")
