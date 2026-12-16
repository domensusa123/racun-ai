"""One-time codes. The database never receives plaintext codes."""
from datetime import datetime, timedelta
from email.message import EmailMessage
import hashlib, hmac, os, re, secrets, smtplib, ssl
from sqlalchemy import Column, String, DateTime, Integer, text
from sqlalchemy.orm import declarative_base
from fastapi import HTTPException

Base=declarative_base()


class Challenge(Base):
    __tablename__="mail_challenges"
    key=Column(String,primary_key=True)
    digest=Column(String,nullable=False)
    expires=Column(DateTime,nullable=False)
    version=Column(Integer)


class Bucket(Base):
    __tablename__="request_limits"
    key=Column(String,primary_key=True)
    count=Column(Integer,nullable=False)
    expires=Column(DateTime,nullable=False,index=True)


def ready():
    return all(os.getenv(k) for k in ("SMTP_HOST","SMTP_USER","SMTP_PASSWORD","SMTP_FROM"))


def sign(value):
    return hmac.new(os.environ["JWT_SECRET"].encode(),value.encode(),hashlib.sha256).hexdigest()


def address(email):
    email=email.strip().lower()
    if not re.fullmatch(r"[^@\s\x00-\x1f]+@[^@\s\x00-\x1f]+\.[^@\s\x00-\x1f]+",email):
        raise HTTPException(400,"Neveljaven e-naslov.")
    return email


def canonical(email):
    local,domain=email.split("@")
    if domain in ("googlemail.com","gmail.com"):
        local,domain=local.replace(".",""),"gmail.com"
    return local.split("+")[0]+"@"+domain


def limit(s,key,maximum,seconds):
    now=datetime.utcnow()
    key=sign(key)
    s.query(Bucket).filter(Bucket.expires<=now).delete(synchronize_session=False)
    s.execute(text("""INSERT INTO request_limits(key,count,expires) VALUES(:key,1,:end)
        ON CONFLICT(key) DO UPDATE SET count=request_limits.count+1"""),
        dict(key=key,end=now+timedelta(seconds=seconds)))
    count=s.query(Bucket.count).filter_by(key=key).scalar()
    s.commit()
    if count>maximum:
        raise HTTPException(429,"Preveč poskusov. Poskusite pozneje.")


def deliver(email,purpose,code):
    message=EmailMessage()
    message["From"]=os.environ["SMTP_FROM"]
    message["To"]=email
    action="potrditev e-naslova" if purpose=="trial" else "ponastavitev gesla"
    message["Subject"]="Račun AI · "+action
    message.set_content(f"Koda za {action} je {code}. Velja 15 minut. Ne delite je z nikomer. Če zahteve niste poslali vi, sporočilo prezrite.")
    with smtplib.SMTP_SSL(os.environ["SMTP_HOST"],int(os.getenv("SMTP_PORT","465")),
                          timeout=12,context=ssl.create_default_context()) as server:
        server.login(os.environ["SMTP_USER"],os.environ["SMTP_PASSWORD"])
        server.send_message(message)


def issue(s,email,purpose,version=None):
    key=sign(purpose+":"+email)
    code=f"{secrets.randbelow(10**10):010d}"
    s.query(Challenge).filter(Challenge.expires<=datetime.utcnow()).delete(synchronize_session=False)
    s.merge(Challenge(key=key,digest=sign(key+code),version=version,
                      expires=datetime.utcnow()+timedelta(minutes=15)))
    s.commit()
    return code


def consume(s,email,purpose,code,version=None):
    key=sign(purpose+":"+email)
    count=s.query(Challenge).filter_by(key=key,digest=sign(key+code),version=version).filter(
        Challenge.expires>datetime.utcnow()).delete(synchronize_session=False)
    if count!=1:
        raise HTTPException(400,"Koda je neveljavna ali je potekla.")
