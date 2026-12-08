"""Exports for documents handled by the accounting intake."""
import io
import re
from datetime import date
from decimal import Decimal
from xml.etree import ElementTree as ET

from PIL import Image, ImageOps

from validation import dec, iban_ok

INVOICE = "racun"
OTHER = "dokument"
STATEMENT = "bancni_izpisek"
UNKNOWN = "neznano"

CLASSIFICATION_PROMPT = """
Najprej razvrsti celotno datoteko. Vrni vrsta_dokumenta:
- racun: račun ali dobropis; vrni vrsta_dokumenta in vsa polja računa po shemi spodaj.
- dokument: drug jasno prepoznaven dokument, npr. pogodba, predračun ali ponudba; vrni samo vrsta_dokumenta.
- neznano: nečitljiva, nejasna ali mešana datoteka; vrni samo vrsta_dokumenta.
- bancni_izpisek: izpisek prometa na bančnem računu (ne UPN ali potrdilo posameznega
  plačila). Vrni vrsta_dokumenta in objekt izpisek s polji stevilka, iban, valuta,
  datum (datum izpiska), od, do, zacetno_stanje, koncno_stanje, stevilo_transakcij,
  transakcije (seznam objektov s polji datum (knjiženje), datum_valute, znesek
  (pozitiven za priliv, negativen za odliv), opis, sklic).
  Prepiši vse knjižene transakcije v izvirnem vrstnem redu; ne vključuj vrstic stanja
  ali seštevkov. Stanja vrni s predznakom. Če izpisek vsebuje več računov, valut
  transakcij ali ločenih izpiskov, vrni null za izpisek. Ne ugibaj manjkajočih vrednosti.
"""


def kind(data):
    return data.get("vrsta_dokumenta", INVOICE)


def pdf(blob, mime):
    if mime == "application/pdf":
        return blob
    with Image.open(io.BytesIO(blob)) as source:
        if source.width * source.height > 40_000_000 or getattr(source, "n_frames", 1) != 1:
            raise ValueError("Za to sliko naloži PDF.")
        image = ImageOps.exif_transpose(source).convert("RGBA")
        paper = Image.new("RGB", image.size, "white")
        paper.paste(image, mask=image.getchannel("A"))
        output = io.BytesIO()
        paper.save(output, "PDF")
        return output.getvalue()


def _date(value):
    return date.fromisoformat(str(value)).isoformat()


def _amount(value):
    result = dec(value)
    if result is None or not result.is_finite() or abs(result) >= Decimal("1e15") or result.as_tuple().exponent < -5:
        raise ValueError
    return result


def _iban(value):
    iban = re.sub(r"\s+", "", str(value or "")).upper()
    if not iban_ok(iban):
        raise ValueError
    return iban


def statement_xml(statement):
    message = "Izpisek potrebuje čitljiv IBAN, datume, stanja in vse transakcije. Naloži jasnejši izpisek."
    try:
        number = str(statement.get("stevilka") or "").strip()
        iban = _iban(statement["iban"])
        currency = str(statement["valuta"])
        day, start, end = (_date(statement[k]) for k in ("datum", "od", "do"))
        opening, closing = (_amount(statement[k]) for k in ("zacetno_stanje", "koncno_stanje"))
        rows = statement["transakcije"]
        if not number or len(number) > 35 or not re.fullmatch(r"[A-Z]{3}", currency):
            raise ValueError
        if start > end or not isinstance(rows, list) or type(statement["stevilo_transakcij"]) is not int or len(rows) != statement["stevilo_transakcij"]:
            raise ValueError
        entries = [(row, _date(row["datum"]), _amount(row["znesek"])) for row in rows]
        if any(not start <= booked <= end or amount == 0 for _, booked, amount in entries):
            raise ValueError
        values = [_date(row["datum_valute"]) if row.get("datum_valute") else None for row, _, _ in entries]
    except (AttributeError, KeyError, TypeError, ValueError, ArithmeticError):
        raise ValueError(message) from None
    if opening + sum(amount for _, _, amount in entries) != closing:
        raise ValueError("Začetno stanje in transakcije se ne ujemajo s končnim stanjem. Preveri izpisek.")

    def add(parent, tag, value=None, **attrs):
        element = ET.SubElement(parent, tag, attrs)
        if value is not None:
            element.text = str(value)
        return element

    root = ET.Element("Document", xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02")
    body = add(root, "BkToCstmrStmt")
    header = add(body, "GrpHdr")
    add(header, "MsgId", f"{iban[-10:]}-{day}-{number}"[:35])
    add(header, "CreDtTm", day + "T00:00:00")
    stmt = add(body, "Stmt")
    add(stmt, "Id", number)
    if re.fullmatch(r"[0-9]{1,18}", number):
        add(stmt, "ElctrncSeqNb", int(number))
    add(stmt, "CreDtTm", day + "T00:00:00")
    period = add(stmt, "FrToDt")
    add(period, "FrDtTm", start + "T00:00:00")
    add(period, "ToDtTm", end + "T23:59:59")
    account = add(stmt, "Acct")
    add(add(account, "Id"), "IBAN", iban)
    add(account, "Ccy", currency)

    def signed_amount(element, value):
        add(element, "Amt", format(abs(value), "f"), Ccy=currency)
        add(element, "CdtDbtInd", "DBIT" if value < 0 else "CRDT")

    for code, value, when in (("OPBD", opening, start), ("CLBD", closing, end)):
        balance = add(stmt, "Bal")
        add(add(add(balance, "Tp"), "CdOrPrtry"), "Cd", code)
        signed_amount(balance, value)
        add(add(balance, "Dt"), "Dt", when)
    for (row, booked, amount), value_date in zip(entries, values):
        entry = add(stmt, "Ntry")
        signed_amount(entry, amount)
        add(entry, "Sts", "BOOK")
        add(add(entry, "BookgDt"), "Dt", booked)
        if value_date:
            add(add(entry, "ValDt"), "Dt", value_date)
        add(add(add(entry, "BkTxCd"), "Prtry"), "Cd", "UNKNOWN")
        if row.get("sklic") or row.get("opis"):
            tx = add(add(entry, "NtryDtls"), "TxDtls")
            if row.get("sklic"):
                add(add(tx, "Refs"), "EndToEndId", str(row["sklic"])[:35])
            if row.get("opis"):
                description = str(row["opis"])
                remittance = add(tx, "RmtInf")
                for offset in range(0, len(description), 140):
                    add(remittance, "Ustrd", description[offset:offset+140])
    xml = ET.tostring(root, encoding="utf-8", xml_declaration=True)
    try:
        ET.fromstring(xml)
    except ET.ParseError:
        raise ValueError("Izpisek vsebuje znake, ki niso veljavni v XML.") from None
    return xml
