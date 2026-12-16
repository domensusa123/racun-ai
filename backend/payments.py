"""Hosted Checkout and Customer Portal. Entitlements follow signed invoices only."""
from datetime import datetime, timezone
import os, secrets, time, hmac, hashlib, json
from urllib.parse import urlsplit
import httpx
from sqlalchemy import Column, String, Integer, DateTime, Boolean
from fastapi import HTTPException
import billing


class Merchant(billing.Base):
    __tablename__="merchant_accounts"
    org=Column(Integer,primary_key=True)
    blocked=Column(Boolean,nullable=False,default=False)
    customer=Column(String,unique=True)
    subscription=Column(String,unique=True)
    order=Column(String,unique=True)
    requested=Column(String)
    pending_until=Column(DateTime)
    checkout=Column(String)
    monthly_cost=Column(Integer,default=0,nullable=False)


class Receipt(billing.Base):
    __tablename__="stripe_receipts"
    invoice=Column(String,primary_key=True)
    event=Column(String,nullable=False,unique=True)
    org=Column(Integer,index=True)
    paid=Column(DateTime,index=True)
    cents=Column(Integer,nullable=False)
    plan=Column(String)
    live=Column(Boolean,nullable=False)


class Extra(billing.Base):
    __tablename__="credit_bonuses"
    org=Column(Integer,primary_key=True)
    end=Column(DateTime,primary_key=True)
    count=Column(Integer,nullable=False)


def mode():
    key=os.getenv("STRIPE_SECRET","")
    endpoint=os.getenv("APP_ORIGIN","")
    if not endpoint.startswith("https://") or not os.getenv("STRIPE_WEBHOOK_SECRET","").startswith("whsec_"):
        return "off"
    if key.startswith("sk_test_"): return "test"
    if key.startswith("sk_live_") and os.getenv("ENABLE_LIVE_BILLING")=="1": return "live"
    return "off"


def post(path,fields,key):
    if mode()=="off": raise HTTPException(503,"Stripe ni nastavljen.")
    try:
        r=httpx.post("https://api.stripe.com/v1/"+path,data=fields,timeout=12,
            headers={"Authorization":"Bearer "+os.environ["STRIPE_SECRET"],"Idempotency-Key":key,
                     "Stripe-Version":"2024-06-20"})
        r.raise_for_status()
        return r.json()
    except (httpx.HTTPError,ValueError):
        raise HTTPException(502,"Stripe trenutno ni dosegljiv.") from None


def account(s,org):
    row=s.get(Merchant,org)
    if row is None:
        row=Merchant(org=org,blocked=False,monthly_cost=0)
        s.add(row)
        s.flush()
    return row


def checkout(s,u,code):
    if mode()=="off":raise HTTPException(503)
    sub,_,_=billing.lock(s,u.org_id)
    row=account(s,u.org_id)
    root=os.environ["APP_ORIGIN"].rstrip("/")+"/"
    if row.subscription and row.customer:
        out=post("billing_portal/sessions",{"customer":row.customer,"return_url":root},secrets.token_hex(18))
    else:
        if row.pending_until and row.pending_until>datetime.utcnow():
            if row.requested!=code: raise HTTPException(409,"Druga izbira je v teku. Poskusite čez 30 minut.")
            if row.checkout:return {"url":row.checkout}
        else:
            row.order=secrets.token_hex(24)
            row.requested=code
            row.checkout=None
            row.pending_until=datetime.utcfromtimestamp(int(time.time())+1860)
        plan=s.get(billing.Plan,code)
        if not plan or not plan.cents:raise HTTPException(400)
        fields={"mode":"subscription","success_url":root,"cancel_url":root,
                "allow_promotion_codes":"true","client_reference_id":str(u.org_id),
                "line_items[0][price_data][currency]":"eur","line_items[0][price_data][unit_amount]":str(plan.cents),
                "line_items[0][price_data][recurring][interval]":"month",
                "line_items[0][price_data][product_data][name]":"Račun AI "+code,
                "line_items[0][quantity]":"1","subscription_data[metadata][order]":row.order,
                "subscription_data[metadata][org]":str(u.org_id),"subscription_data[metadata][plan]":code,
                "expires_at":str(int(row.pending_until.replace(tzinfo=timezone.utc).timestamp()))}
        if row.customer:fields["customer"]=row.customer
        else:fields["customer_email"]=u.email
        key=row.order
        s.commit()
        out=post("checkout/sessions",fields,key)
        billing.lock(s,u.org_id)
        row=s.get(Merchant,u.org_id)
        if row.order!=key: raise HTTPException(409)
        row.checkout=out["url"]
    url=urlsplit(out["url"])
    if url.scheme!="https" or url.hostname not in ("checkout.stripe.com","billing.stripe.com"):
        raise HTTPException(502)
    s.commit()
    return {"url":out["url"]}


def verify(raw,header):
    if mode()=="off": raise HTTPException(403)
    pairs=[p.split("=",1) for p in header.split(",") if "=" in p]
    try:
        timestamp=next(v for k,v in pairs if k=="t")
        digest=hmac.new(os.environ["STRIPE_WEBHOOK_SECRET"].encode(),timestamp.encode()+b"."+raw,hashlib.sha256).hexdigest()
        if abs(time.time()-int(timestamp))>300 or not any(k=="v1" and hmac.compare_digest(v.encode(),digest.encode()) for k,v in pairs):
            raise ValueError()
        event=json.loads(raw)
        if event["livemode"]!=(mode()=="live"):raise ValueError()
        return event
    except (StopIteration,ValueError,TypeError,KeyError):
        raise HTTPException(400,"Neveljaven podpis ali dogodek.") from None


def record(s,event):
    if event["type"] not in ("invoice.paid","customer.subscription.deleted","invoice.payment_failed"):
        return {"ignored":True}
    obj=event["data"]["object"]
    removed=event["type"]=="customer.subscription.deleted"
    details=obj.get("subscription_details") or (obj.get("parent") or {}).get("subscription_details") or {}
    meta=(obj if removed else details).get("metadata") or {}
    if not meta.get("order"): return {"ignored":True}
    org=int(meta["org"])
    sub,_,_=billing.lock(s,org)
    row=s.get(Merchant,org)
    sid=obj["id"] if removed else (obj.get("subscription") or details["subscription"])
    if (not row or row.order!=meta["order"] or not sid or
        (row.customer and row.customer!=obj["customer"]) or (row.subscription and row.subscription!=sid)):
        raise HTTPException(409,"Naročnina se ne ujema.")
    eid="stripe-"+event["id"]
    if s.get(billing.Change,eid):return {"duplicate":True}
    action=event["type"]
    if removed:
        row.subscription=row.order=row.pending_until=row.checkout=None
        sub.status="cancelled"
    elif action=="invoice.paid":
        if s.get(Receipt,obj["id"]):return {"duplicate":True}
        if obj["currency"]!="eur" or obj["status"]!="paid" or meta["plan"]!=row.requested:
            raise HTTPException(400)
        end=datetime.utcfromtimestamp(max(i["period"]["end"] for i in obj["lines"]["data"]))
        paid=datetime.utcfromtimestamp(obj["status_transitions"]["paid_at"])
        s.add(Receipt(org=org,invoice=obj["id"],event=eid,cents=obj["amount_paid"],
                      paid=paid,plan=row.requested,live=event["livemode"]))
        if sub.status!="stripe" or end>sub.until:
            sub.until=end
            sub.status="stripe"
            sub.plan=row.requested
        row.customer=obj["customer"]
        row.subscription=sid
        row.pending_until=row.checkout=None
    s.add(billing.Change(org=org,event=eid,action=action))
    s.commit()
    return {"ok":True}
