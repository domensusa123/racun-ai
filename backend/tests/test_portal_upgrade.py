"""Regression checks for the December portal and pricing upgrade."""
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


class PortalUpgrade(unittest.TestCase):
    def test_self_service_folders_roles_and_inquiries(self):
        with tempfile.TemporaryDirectory() as tmp:
            env={**os.environ,"JWT_SECRET":"local-portal-upgrade-test-secret",
                 "DATABASE_URL":"sqlite:///"+tmp+"/test.db",
                 "PRIMARY_ADMIN_EMAIL":"domen.susa@gmail.com","ADMIN_EMAIL":"",
                 "REQUIRE_ADMIN_2FA":"0","PLATFORM_OWNER_ID":""}
            command=r'''
from unittest.mock import patch
from fastapi.testclient import TestClient
import main

api=TestClient(main.app)
def ok(r,status=200):
    assert r.status_code==status,(r.status_code,r.text)
    return r.json()
def headers(u):
    return {"Authorization":"Bearer "+main.token(u)["token"]}

with main.SessionLocal() as s:
    domen=main.User(email=main.PRIMARY_ADMIN_EMAIL,role="racunovodja",display_name="Domen",active=True)
    s.add(domen)
    for email in main.OFFICE_ACCOUNTANTS:
        s.add(main.User(email=email,role="admin",active=True))
    legacy=main.User(email="legacy-client@example.test",role="stranka",requested_company="Stara stranka",active=True)
    s.add(legacy)
    s.commit()
main.migrate()
main.migrate()
with main.SessionLocal() as s:
    domen=s.query(main.User).filter_by(email=main.PRIMARY_ADMIN_EMAIL).one()
    assert domen.role=="admin"
    admin=headers(domen)
    for email in main.OFFICE_ACCOUNTANTS:
        colleague=s.query(main.User).filter_by(email=email).one()
        assert colleague.role=="racunovodja" and main.shared(colleague)
        accountant=headers(colleague)
        assert api.get("/api/employees",headers=accountant).status_code==403
        assert ok(api.get("/api/me",headers=accountant))["minimax_access"]
        assert ok(api.get("/api/me",headers=accountant))["can_confirm"]
        assert api.get("/api/minimax/stats",headers=accountant).status_code==200
        assert api.get("/api/minimax/history",headers=accountant).status_code==200
    worker=main.User(email="scanner@example.test",role="racunovodja",active=True)
    s.add(worker);s.commit();scanner=headers(worker)
    assert not ok(api.get("/api/me",headers=scanner))["minimax_access"]
    assert api.get("/api/minimax/stats",headers=scanner).status_code==403
    old=s.query(main.User).filter_by(email="legacy-client@example.test").one()
    assert len(main.allowed_ids(s,old))==1
    assert ok(api.get("/api/portal",headers=headers(old)))["company"]=="Stara stranka"

def create_client(email,tax):
    with main.SessionLocal() as s:
        code=main.verification.issue(s,email,"client")
    result=ok(api.post("/api/auth/register-client",json={"email":email,"display_name":"Testna Stranka","tax":tax,
        "company":"Isti naziv d.o.o.","password":"test-password-123","verification":code}),201)
    return {"Authorization":"Bearer "+result["token"]}

other_tax=next(str(13456780+n) for n in range(10) if main.davcna_ok(str(13456780+n)))
a=create_client("client-one@example.test","12345679")
b=create_client("client-two@example.test",other_tax)
first=ok(api.get("/api/portal",headers=a));second=ok(api.get("/api/portal",headers=b))
assert first["company"]==second["company"]=="Isti naziv d.o.o."
assert first["company_id"]!=second["company_id"]
result=ok(api.post("/api/portal/upload",headers=a,files={"files":("racun.pdf",b"%PDF-1.4 test","application/pdf")}))
iid=result[0]["id"]
assert ok(api.get("/api/portal",headers=a))["documents"][0]["id"]==iid
assert ok(api.get("/api/portal",headers=b))["documents"]==[]
assert api.get(f"/api/portal/documents/{iid}/export",headers=b).status_code==404
assert api.post("/api/downloads/ticket",headers=b,json={"ids":[iid]}).status_code==404
with main.SessionLocal() as s:
    inv=s.get(main.Invoice,iid)
    inv.status="pregled"
    inv.data={"vrsta_dokumenta":"dokument"}
    s.commit()
ticket=ok(api.post("/api/downloads/ticket",headers=a,json={"ids":[iid]}))["ticket"]
attachment=api.post("/api/downloads/file",data={"ticket":ticket})
assert attachment.status_code==200 and attachment.headers["content-type"]=="application/zip"

assert iid in [row["id"] for row in ok(api.get("/api/invoices",headers=accountant))]
assert api.delete(f"/api/portal/accounts/{first['account_id']}",headers=accountant).status_code==403
ok(api.delete(f"/api/portal/accounts/{first['account_id']}",headers=admin))
assert api.get("/api/portal",headers=a).status_code==401
assert api.post("/api/downloads/file",data={"ticket":ticket}).status_code==401
assert first["account_id"] not in [u["id"] for u in ok(api.get("/api/employees",headers=admin))]
assert iid in [row["id"] for row in ok(api.get("/api/invoices",headers=admin))]
assert ok(api.get("/api/portal",headers=b))["company_id"]==second["company_id"]

ok(api.post("/api/plan-inquiries",json={"plan":"BUSINESS","company":"Test d.o.o.",
    "email":"offer@example.test","message":"Zanima me paket."}),201)
assert api.get("/api/plan-inquiries",headers=accountant).status_code==403
assert api.get("/api/plan-inquiries",headers=b).status_code==403
assert ok(api.get("/api/plan-inquiries",headers=admin))[0]["plan"]=="BUSINESS"
ok(api.post("/api/portal/plan-inquiries",headers=b,json={"plan":"PRO","message":"Paket PRO",
  "company":"Ponarejeno podjetje", "email":"spoof@example.test"}),201)
inquiry=ok(api.get("/api/plan-inquiries",headers=admin))[0]
assert inquiry["email"]=="client-two@example.test" and inquiry["company"]==second["company"]
assert api.post("/api/portal/plan-inquiries",headers=accountant,json={"plan":"PRO"}).status_code==403
assert api.get("/api/minimax/status",headers=b).status_code==403
assert ok(api.get("/api/portal",headers=b))["contact_email"]=="client-two@example.test"
class FakeMinimax:
    def __init__(self): self.sent=0
    def status(self): return {"organizacija":None,"organizacije":[{"id":42,"ime":"Kupec"}]}
    def can_access_organisation(self,org_id): return str(org_id)=="42"
    def add_inbox_invoice(self,*args): self.sent+=1; return "test-id"
fake=FakeMinimax()
cid=ok(api.post("/api/clients",headers=admin,json={"name":"Kupec","tax":"87654321"}))["id"]
with patch.object(main.minimax,"has_credentials",return_value=True),patch.object(main,"_minimax_client",return_value=fake):
    assert ok(api.get("/api/minimax/status",headers=accountant))["povezano"]
    assert "organizacije" not in ok(api.get("/api/minimax/status",headers=accountant))
    assert api.put(f"/api/minimax/companies/{cid}",headers=accountant,json={"organization_id":"42"}).status_code==403
    assert api.put(f"/api/minimax/companies/{cid}",headers=admin,json={"organization_id":"43"}).status_code==409
    assert ok(api.put(f"/api/minimax/companies/{cid}",headers=admin,json={"organization_id":"42"}))["minimax_org"]=="42"
    with main.SessionLocal() as s:
        owner=s.query(main.User).filter_by(email=main.PRIMARY_ADMIN_EMAIL).one()
        i=main.Invoice(user_id=owner.id,client_id=cid,filename="prejeti.pdf",file=b"%PDF-local-test",mime="application/pdf",
          status="potrjen",revision=1,data={"vrsta_dokumenta":"racun","dobavitelj":{"davcna_stevilka":"12345678"},
          "kupec":{"davcna_stevilka":"87654321"},"stevilka_racuna":"TEST-1"})
        s.add(i);s.commit();iid=i.id
    path=f"/api/invoices/{iid}/minimax/inbox"
    assert api.post(path,headers=scanner,json={"revision":1}).status_code==403
    assert api.post(path,headers=accountant,json={"revision":0}).status_code==409
    assert ok(api.post(path,headers=accountant,json={"revision":1}))["ok"]
    assert api.post(path,headers=accountant,json={"revision":2}).status_code==409
    assert fake.sent==1
    assert ok(api.get("/api/minimax/stats",headers=accountant))["nabiralnik"]==1
    assert ok(api.get("/api/minimax/history",headers=accountant))[0]["kind"]=="nabiralnik"

'''
            r=subprocess.run([sys.executable,"-c",command],cwd=Path(__file__).resolve().parents[1],env=env,capture_output=True,text=True)
            self.assertEqual(r.returncode,0,r.stdout+r.stderr)


if __name__=="__main__":
    unittest.main()
