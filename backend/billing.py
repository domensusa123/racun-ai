"""One credit per successful document. All time boundaries are UTC."""
import os
import calendar
from datetime import datetime, timedelta
from contextvars import ContextVar
from sqlalchemy import Column, Integer, DateTime, String, Float, text
from sqlalchemy.orm import declarative_base
from fastapi import HTTPException

Base = declarative_base()
usage = ContextVar("usage", default=None)


class Plan(Base):
    __tablename__ = "plans"
    code = Column(String, primary_key=True)
    cents = Column(Integer)
    quota = Column(Integer)
    days = Column(Integer)


class Subscription(Base):
    __tablename__ = "subscriptions"
    org = Column(Integer, primary_key=True)
    plan = Column(String, nullable=False)
    status = Column(String, nullable=False)
    until = Column(DateTime, nullable=False)
    custom = Column(Integer)


class Period(Base):
    __tablename__ = "periods"
    org = Column(Integer, primary_key=True)
    end = Column(DateTime, primary_key=True)
    used = Column(Integer, default=0, nullable=False)


class Change(Base):
    __tablename__ = "subscription_events"
    event = Column(String, primary_key=True)
    org = Column(Integer, index=True)
    actor = Column(Integer)
    action = Column(String)
    cents = Column(Integer)
    created = Column(DateTime, default=datetime.utcnow)


class Attempt(Base):
    __tablename__ = "ai_attempts"
    id = Column(Integer, primary_key=True)
    org = Column(Integer, index=True)
    document = Column(String, index=True)
    state = Column(String)
    end = Column(DateTime)
    created = Column(DateTime, default=datetime.utcnow)
    model = Column(String)
    inputs = Column(Integer)
    outputs = Column(Integer)
    usd = Column(Float)


def migrate(conn):
    Base.metadata.create_all(conn)
    for code, cents, quota in [("TRIAL",0,25),("START",1990,200),("BUSINESS",4990,1000),
                                ("PRO",9990,2500),("ENTERPRISE",None,None)]:
        conn.execute(text("""INSERT INTO plans(code,cents,quota,days) VALUES (:code,:cents,:quota,:days)
            ON CONFLICT(code) DO NOTHING"""),dict(code=code,cents=cents,quota=quota,days=14 if code=="TRIAL" else None))
    conn.execute(text("""INSERT INTO subscriptions(org,plan,status,until)
        VALUES(1,'PRO','legacy',:end) ON CONFLICT(org) DO NOTHING"""),dict(end=next_month(datetime.utcnow())))


def next_month(now):
    year,month = now.year + now.month//12, now.month%12+1
    return now.replace(year=year,month=month,day=min(now.day,calendar.monthrange(year,month)[1]))


def start(s,org):
    plan=s.get(Plan,"TRIAL")
    s.add(Subscription(org=org,plan=plan.code,status="trial",until=datetime.utcnow()+timedelta(days=plan.days)))
    s.add(Change(event=f"trial-{org}",org=org,action="TRIAL",cents=0))


def lock(s,org):
    if s.get_bind().dialect.name=="sqlite":
        s.execute(text("UPDATE subscriptions SET org=org WHERE org=:org"),dict(org=org))
    sub=s.query(Subscription).filter_by(org=org).with_for_update().populate_existing().one()
    now=datetime.utcnow()
    if sub.until<=now:
        if sub.status in ("legacy","test","manual"):
            while sub.until<=now:
                sub.until=next_month(sub.until)
        else:
            sub.status="expired"
    period=s.get(Period,(org,sub.until))
    if not period:
        period=Period(org=org,end=sub.until,used=0)
        s.add(period)
        s.flush()
    quota=sub.custom if sub.custom is not None else s.get(Plan,sub.plan).quota
    from payments import Extra
    extra=s.get(Extra,(org,period.end))
    return sub,period,(quota or 0)+(extra.count if extra else 0)


def snapshot(s,org):
    sub,p,q=lock(s,org)
    data=dict(plan=sub.plan,status=sub.status,until=sub.until,quota=q,used=p.used,
              remaining=max(0,q-p.used) if sub.status!="expired" else 0,
              warning=max([n for n in (80,90,100) if p.used*100>=q*n],default=0),
              history=[dict(action=c.action,created=c.created,cents=c.cents) for c in
                       s.query(Change).filter_by(org=org).filter(~Change.event.like("operator-%")).order_by(Change.created.desc()).limit(50)])
    s.commit()
    return data


def run(factory,org,key,model,call,recovery=False):
    with factory() as s:
        sub,p,q=lock(s,org)
        from payments import Merchant
        if getattr(s.get(Merchant,org),"blocked",False):raise HTTPException(403)
        prior=s.query(Attempt).filter_by(org=org,document=key).order_by(Attempt.id.desc()).first()
        paid=s.query(Attempt).filter_by(org=org,document=key,state="used").first() is not None
        if paid and not recovery:
            raise HTTPException(409,"Zahtevek je že obračunan.")
        if prior and prior.state=="reserved":
            if prior.created>datetime.utcnow()-timedelta(minutes=20):
                raise HTTPException(409,"Obdelava že poteka.")
            settle(s,prior,False)
        if sub.status=="expired" or (not paid and p.used>=q):
            s.commit()
            raise HTTPException(402,"AI krediti niso na voljo. Original je shranjen.")
        if not paid: p.used+=1
        attempt=Attempt(org=org,document=key,end=p.end,state="recovering" if paid else "reserved",model=model)
        s.add(attempt)
        s.flush()
        aid=attempt.id
        s.commit()
    counts=[0,0]
    token=usage.set(counts)
    success=False
    try:
        result=call()
        success=True
        return result
    finally:
        usage.reset(token)
        with factory() as s:
            lock(s,org)
            a=s.get(Attempt,aid)
            a.inputs,a.outputs=counts
            if model=="claude-sonnet-5-5":
                a.usd=(2*a.inputs+10*a.outputs)/1e6
            if os.getenv("PRICED_MODEL")==model:
                try:
                    a.usd=sum(n*float(os.environ[k]) for n,k in zip(counts,("INPUT_USD_MTOK","OUTPUT_USD_MTOK")))/1e6
                except (KeyError,ValueError):
                    a.usd=None
            settle(s,a,success)
            s.commit()


def settle(s,a,success):
    if a.state=="recovering":
        a.state="recovered" if success else "failed"
    if a.state=="reserved":
        a.state="used" if success else "failed"
        if not success:
            s.get(Period,(a.org,a.end)).used-=1
