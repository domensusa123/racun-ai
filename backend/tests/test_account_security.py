"""Exercise the authentication flow against an isolated application database."""
from pathlib import Path
import os
import subprocess
import sys
import unittest


class AccountSecurityTest(unittest.TestCase):
    def test_password_change_totp_and_scanner_permissions(self):
        env = {**os.environ,"PYTHONPATH":str(Path(__file__).resolve().parents[1])}
        result = subprocess.run([sys.executable,__file__],env=env,capture_output=True,text=True,timeout=60)
        self.assertEqual(result.returncode,0,result.stdout+result.stderr)


if __name__ == "__main__":
    import os,tempfile
    import pyotp
    from fastapi.testclient import TestClient
    td=tempfile.TemporaryDirectory()
    os.environ.update(DATABASE_URL="sqlite:///"+td.name+"/test.db",JWT_SECRET="local-auth-testing-only-0000000000")
    import main
    api=TestClient(main.app)
    def check(r,code=200):
     assert r.status_code==code,r.text
     return r.json()
    def auth(data):
     return {"Authorization":"Bearer "+data["token"]}
    def login(email,password,**kw):
     return api.post("/api/auth/login",json=dict(email=email,password=password,**kw))
    adminmail="root@example.test"
    scanmail="scanner@example.test"
    clientmail="client@example.test"
    password="test-password-initial"
    with main.SessionLocal() as s:
     admin=main.User(email=adminmail,pw=main.hpw(password),role="admin")
     scan=main.User(email=scanmail,pw=main.hpw(password),role="racunovodja",shared_access=True)
     pending=main.User(email=clientmail,pw=main.hpw(password),role="stranka",password_change=True)
     s.add_all([admin,scan,pending]);s.flush(); pid=pending.id;s.commit()
    check(login(adminmail,password,portal="client"),401)
    check(login(clientmail,password,portal="staff"),401)
    ah=auth(check(login(adminmail,password,portal="staff")))
    sh=auth(check(login(scanmail,password,portal="staff")))
    assert not check(api.get("/api/me",headers=sh))["shared_access"]
    for path in ("employees","minimax/status","invoices-csv","dashboard","audit"):
     check(api.get("/api/"+path,headers=sh),403)
    check(api.get("/api/workspace",headers=sh))
    check(api.post("/api/invoices/export-batch",headers=sh,json={"ids":[1]}),403)
    check(api.post("/api/invoices",headers=sh,files={"files":("test.pdf",b"%PDF-1.4")},data={"defer_ocr":"true"}))
    tmp=check(login(clientmail,password,portal="client"))
    assert tmp["password_change"] and "token" not in tmp
    check(api.get("/api/portal",headers={"Authorization":"Bearer "+tmp["challenge"]}),401)
    newpassword="test-password-replaced"
    payload={"challenge":tmp["challenge"],"password":newpassword,"portal":"client"}
    check(api.post("/api/auth/change-initial-password",json={**payload,"portal":"staff"}),401)
    ch=auth(check(api.post("/api/auth/change-initial-password",json=payload)))
    check(api.get("/api/me",headers=ch),403)
    check(api.get("/api/portal",headers=sh),403)
    # The portal checks make extra login attempts; begin the 2FA phase in a fresh rate-limit window.
    main._attempts.clear()
    check(api.post("/api/auth/change-initial-password",json=payload),401)
    os.environ["REQUIRE_ADMIN_2FA"]="1"
    check(api.get("/api/workspace",headers=ah),428)
    setup=check(api.post("/api/auth/security/setup",headers=ah,json={"password":password}))
    assert setup["qr"].startswith("data:image/svg+xml;base64,")
    code=pyotp.TOTP(setup["seed"]).now()
    enabled=check(api.post("/api/auth/security/enable",headers=ah,json={"setup":setup["setup"],"code":code}))
    check(api.get("/api/me",headers=ah),401)
    ah=auth(enabled)
    assert len(enabled["recovery_codes"])==10
    assert check(login(adminmail,password))=={"second_factor":True}
    check(login(adminmail,password,second_factor=code),401)
    recovery=enabled["recovery_codes"][0]
    check(login(adminmail,password,second_factor=recovery))
    check(login(adminmail,password,second_factor=recovery),401)
    check(api.post(f"/api/employees/{pid}/reset-password",json={"password":"test-reset-password"},headers=ah))
    check(api.get("/api/portal",headers=ch),401)
    print("Temporary password, single-use 2FA and recovery, account reset, and server-side scanner restrictions passed")
