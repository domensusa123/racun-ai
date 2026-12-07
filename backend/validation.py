"""Deterministic checks; do not fabricate missing invoice fields."""
import re
from datetime import date
from decimal import Decimal, InvalidOperation


def dec(value):
    try:
        raw=str(value).strip().replace(',', '.')
        if len(raw)>100: return None
        d=Decimal(raw)
        return d if d.is_finite() and (not d or -12<=d.adjusted()<=15) else None
    except (InvalidOperation, ValueError, TypeError):
        return None


def tax_number(value):
    return re.sub(r'\s+', '', str(value or '')).upper().removeprefix('SI')


def davcna_ok(value):
    n = tax_number(value)
    if not re.fullmatch(r'[0-9]{8}', n):
        return False
    k = 11 - sum(int(n[i]) * (8-i) for i in range(7)) % 11
    return k != 11 and int(n[7]) == k % 10


def iban_ok(value):
    n = re.sub(r'\s+', '', str(value or '')).upper()
    if not re.fullmatch(r'[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}', n) or (n.startswith('SI') and len(n) != 19):
        return False
    return int(''.join(str(ord(c)-55) if c.isalpha() else c for c in n[4:]+n[:4])) % 97 == 1


def normalize(d):
    for key in ('dobavitelj', 'kupec'):
        p = d.get(key)
        if not isinstance(p, dict):
            d[key] = p = {}
        if not p.get('davcna_stevilka') and p.get('id_ddv'):
            p['davcna_stevilka'] = tax_number(p['id_ddv']) if str(p['id_ddv']).upper().startswith('SI') else p['id_ddv']
        if p.get('iban'):
            p['iban'] = re.sub(r'\s+', '', str(p['iban'])).upper()
    for key in ('ddv_razclenitev', 'postavke'):
        if not isinstance(d.get(key), list): d[key] = []
        d[key] = [r for r in d[key] if isinstance(r, dict)]
    return d


def validate(d):
    normalize(d)
    w = []
    info=d.get('ocr_polja')
    if isinstance(info,dict):
        if info.get('vec_racunov') is True: w.append('Dokument morda vsebuje več samostojnih računov. Loči dokumente pred potrditvijo.')
        for path,metadata in info.items():
            if isinstance(metadata,dict) and metadata.get('zaupanje')=='nizko' and path in ('dobavitelj.iban','dobavitelj.davcna_stevilka','kupec.davcna_stevilka','datum_racuna','datum_storitve','datum_zapadlosti','stevilka_racuna','skupaj_neto','skupaj_ddv','skupaj_bruto'):
                w.append('Nizka zanesljivost OCR: '+path+'.')
    for key, label in [('stevilka_racuna','številka računa'),('datum_racuna','datum izdaje'),('datum_storitve','datum storitve'),('datum_zapadlosti','datum zapadlosti'),('valuta','valuta')]:
        if not d.get(key): w.append('Manjka '+label+'.')
    for key in ('datum_racuna','datum_storitve','datum_dobave','datum_zapadlosti','datum_prejema'):
        if d.get(key):
            try:
                if not re.fullmatch(r'\d{4}-\d{2}-\d{2}',str(d[key])): raise ValueError()
                date.fromisoformat(d[key])
            except (ValueError,TypeError): w.append('Neveljaven datum: '+key+'.')
    for key in ('dobavitelj','kupec'):
        p=d[key]
        if not p.get('naziv'): w.append('Manjka naziv: '+key+'.')
        if not p.get('davcna_stevilka'): w.append('Manjka davčna številka: '+key+'.')
        elif str(p.get('drzava') or 'SI').upper()=='SI' and not davcna_ok(p['davcna_stevilka']): w.append('Neveljavna slovenska davčna številka: '+key+'.')
        if p.get('iban') and not iban_ok(p['iban']): w.append('Neveljavna kontrolna številka ali oblika IBAN: '+key+'.')
    try:
        issued=date.fromisoformat(d.get('datum_racuna') or '')
        due=date.fromisoformat(d.get('datum_zapadlosti') or '')
        if due<issued: w.append('Datum zapadlosti je pred datumom izdaje; preveri original.')
    except (ValueError,TypeError): pass
    if d.get('valuta') and not re.fullmatch(r'[A-Z]{3}',str(d['valuta'])): w.append('Neveljavna oblika valute; uporabi tričrkovno oznako.')
    if not d['dobavitelj'].get('iban'): w.append('IBAN dobavitelja ni naveden; preveri original.')
    n,v,b = [dec(d.get(k)) for k in ('skupaj_neto','skupaj_ddv','skupaj_bruto')]
    tol=Decimal('0.02')
    if None in (n,v,b): w.append('Manjkajo ali niso veljavni skupni zneski.')
    elif abs(n+v-b)>tol: w.append('Neto + DDV se ne ujema z bruto zneskom.')
    sums=[Decimal(0),Decimal(0)]; complete=True
    for r in d['ddv_razclenitev']:
        a,t,x=[dec(r.get(k)) for k in ('osnova','stopnja','ddv')]
        if None in (a,t,x): complete=False; w.append('Nepopolna razčlenitev DDV.'); continue
        sums[0]+=a; sums[1]+=x
        if abs(a*t/100-x)>tol: w.append('Preveri izračun DDV po stopnji '+str(t)+'.')
    if complete and d['ddv_razclenitev'] and n is not None and v is not None and (abs(sums[0]-n)>tol or abs(sums[1]-v)>tol): w.append('Razčlenitev DDV se ne ujema s skupnimi zneski.')
    values=[dec(r.get('znesek')) for r in d['postavke']]
    if values and None not in values and n is not None and abs(sum(values)-n)>tol: w.append('Vsota postavk se ne ujema z neto zneskom; preveri popuste in stroške.')
    return list(dict.fromkeys(w))
