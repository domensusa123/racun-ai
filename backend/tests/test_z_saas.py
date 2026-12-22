import unittest
from unittest.mock import patch
from test_workflow import main, TestClient


class SaaS(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(main.os.environ,TRIAL_SIGNUP="1"))
        main._attempts.clear()
        with main.SessionLocal() as s:
            s.query(main.verification.Bucket).delete()
            s.commit()
        self.api = TestClient(main.app)

    def trial(self, name):
        with main.SessionLocal() as s:
            code=main.verification.issue(s,name+"@example.test","trial")
        response = self.api.post("/api/auth/trial",json=dict(verification=code,company=name,email=name+"@example.test",password="test-only-demo"))
        self.assertEqual(response.status_code,201,response.text)
        return {"Authorization":"Bearer "+response.json()["token"]}

    def test_isolation(self):
        a,b = self.trial("alpha"),self.trial("beta")
        client = self.api.post("/api/clients",headers=a,json=dict(name="Alpha",tax="87654321")).json()["id"]
        self.assertEqual(self.api.get("/api/clients",headers=b).json(),[])
        with main.SessionLocal() as s:
            ua,ub = [s.query(main.User).filter_by(email=n+"@example.test").one() for n in ("alpha","beta")]
            i = main.Invoice(org_id=ua.org_id,user_id=ua.id,client_id=client,file=b"%PDF-1.4",filename="a.pdf",mime="application/pdf")
            s.add(i)
            s.commit()
            url=f"/api/invoices/{i.id}/document"
            self.assertEqual(self.api.get(url,headers=a).status_code,200)
            self.assertEqual(self.api.get(url,headers=b).status_code,404)
            self.assertEqual(self.api.get("/api/invoices",headers=b).json(),[])
            s.add(main.Assignment(org_id=ub.org_id,user_id=ub.id,client_id=client))
            with self.assertRaises(main.IntegrityError):
                s.commit()

    def test_credit_race(self):
        from concurrent.futures import ThreadPoolExecutor
        b=main.billing
        h=self.trial("race")
        with main.SessionLocal() as s:
            org=s.query(main.User).filter_by(email="race@example.test").one().org_id
            s.get(b.Subscription,org).custom=1
            s.commit()
        with self.assertRaises(ValueError):
            b.run(main.SessionLocal,org,"bad","fake",lambda: int("bad"))
        def run(n):
            try:
                return b.run(main.SessionLocal,org,str(n),"fake",lambda:1)
            except main.HTTPException as e:
                self.assertEqual(e.status_code,402)
                return 0
        with ThreadPoolExecutor(5) as pool:
            self.assertEqual(sum(pool.map(run,range(10))),1)
        self.assertEqual(self.api.get("/api/subscription",headers=h).json()["warning"],100)

    @patch.dict(main.os.environ,TEST_BILLING="1",TEST_WEBHOOK_SECRET="x"*40,PLATFORM_TOKEN="y"*48)
    def test_payments(self):
        h=self.trial("pay")
        event=dict(event="00000000000000001",action="PRO")
        for expected in ("test","duplicate"):
            self.assertTrue(self.api.post("/api/subscription/test",headers=h,json=event).json()[expected])
        self.assertEqual(self.api.get("/api/platform",headers=h).status_code,403)
        owner={"Authorization":"Bearer "+"y"*48}
        data=self.api.get("/api/platform",headers=owner).json()
        self.assertEqual(data["test_cents"],9990)
        org=next(o["id"] for o in data["organizations"] if o["name"]=="pay")
        self.assertTrue(self.api.put(f"/api/platform/{org}",headers=owner,json=dict(quota=42)).is_success)
        raw=main.json.dumps(dict(event="00000000000000002",action="cancel",org=org)).encode()
        ts=str(int(main.time.time()))
        headers={"timestamp":ts,"signature":"bad"}
        url="/api/test/webhook"
        self.assertEqual(self.api.post(url,headers=headers,content=raw).status_code,401)
        headers["signature"]=main.hmac.new(b"x"*40,ts.encode()+b"."+raw,main.hashlib.sha256).hexdigest()
        for key in ("test","duplicate"):
            self.assertTrue(self.api.post(url,headers=headers,content=raw).json()[key])
        result=self.api.get("/api/subscription",headers=h).json()
        self.assertEqual((result["status"],result["quota"]),("cancelled",42))
        self.assertIn("created",result["history"][0])

    def test_archive(self):
        h=self.trial("archive")
        def upload(name,data):
            buf=main.io.BytesIO()
            with main.zipfile.ZipFile(buf,"w",main.zipfile.ZIP_DEFLATED) as z:
                z.writestr(name,data)
            return self.api.post("/api/invoices/archive",headers=h,files={"file":("a.zip",buf.getvalue())})
        for name,data in [("../a.pdf",b"%PDF-x"),("a.pdf",b"%PDF-"+b"A"*200000),("a.zip",b"PK")]:
            self.assertEqual(upload(name,data).status_code,400)
        r=upload("a.pdf",b"%PDF-1.4 synthetic")
        self.assertEqual(r.status_code,200,r.text)
        row=r.json()[0]
        self.assertEqual(row["status"],"ocr_caka")
        with main.SessionLocal() as s:
            i=s.get(main.Invoice,row["id"])
            i.status="pregled"
            i.data={"vrsta_dokumenta":"dokument"}
            s.commit()
        payload=dict(documents=[row],kind="racun")
        url="/api/invoices/document-kind"
        self.assertEqual(self.api.post(url,headers=h,json=payload).json()["changed"],[row["id"]])
        self.assertEqual(self.api.post(url,headers=h,json=payload).status_code,409)

    def test_messages(self):
        a,b=self.trial("chat"),self.trial("outside")
        with main.SessionLocal() as s:
            org=s.query(main.User).filter_by(email="chat@example.test").one().org_id
            c=main.ClientCompany(org_id=org,name="Chat",tax="56789")
            x,y=[main.User(org_id=org,role="stranka",email=n+"@example.test") for n in ("first","second")]
            s.add_all([c,x,y])
            s.flush()
            for u in (x,y):
                s.add(main.Assignment(org_id=org,user_id=u.id,client_id=c.id))
            s.commit()
            hx,hy=[{"Authorization":"Bearer "+main.token(u)["token"]} for u in (x,y)]
            url=f"/api/messages/{x.id}"
        self.assertTrue(self.api.post(url,headers=a,json={"body":"Hello"}).is_success)
        self.assertEqual(self.api.get("/api/messages/0",headers=hx).json()[0]["body"],"Hello")
        for h in (hy,b):
            self.assertEqual(self.api.get(url,headers=h).status_code,404)

    def test_scoped_raw_sql(self):
        if main.engine.dialect.name!="postgresql":self.skipTest("PostgreSQL RLS")
        with main.SessionLocal() as s:
            if s.execute(main.text("SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname=current_user")).scalar():
                self.skipTest("Role bypasses RLS")
            self.assertGreater(s.query(main.Organization).count(),1)
            main.tenancy.set_scope(s,1)
            for _ in range(2):
                self.assertEqual(s.execute(main.text("SELECT count(*) FROM users WHERE org_id<>1")).scalar(),0)
                s.commit()

    def test_usage_and_limit(self):
        from types import SimpleNamespace
        h=self.trial("cost")
        def result(value):
            return SimpleNamespace(content=[SimpleNamespace(type="text",text=value)],
                                   usage=SimpleNamespace(input_tokens=2000,output_tokens=500))
        with main.SessionLocal() as s:
            org=s.query(main.User).filter_by(email="cost@example.test").one().org_id
            s.get(main.billing.Subscription,org).custom=1
            s.commit()
        with patch.object(main,"_ai_client") as fake,patch.object(main,"MODEL","claude-sonnet-5-5"):
            fake.messages.create.side_effect=[result("bad"),result('{"vrsta_dokumenta":"dokument"}')]
            for n in (1,2):
                r=self.api.post("/api/invoices",headers=h,files={"files":("example.pdf",b"%PDF-test-cost"+bytes([n]))})
                row=r.json()[0]
                self.assertEqual(row["status"],"pregled" if n==1 else "ocr_napaka")
                self.assertEqual(self.api.get(f"/api/invoices/{row['id']}/document",headers=h).status_code,200)
            self.assertEqual(fake.messages.create.call_count,2)
        with main.SessionLocal() as s:
            a=s.query(main.billing.Attempt).filter_by(org=org).one()
            self.assertEqual((a.inputs,a.outputs,a.usd),(4000,1000,0.018))

    @patch.dict(main.os.environ,PLATFORM_TOKEN="w"*45)
    def test_owner(self):
        h=self.trial("control")
        owner={"Authorization":"Bearer "+"w"*45}
        account=self.api.get("/api/me",headers=h).json()["id"]
        payload=self.api.get("/api/platform",headers=owner).json()
        org=next(a["org"] for a in payload["accounts"] if a["id"]==account)
        url="/api/platform/subscriptions/"+str(org)
        self.assertTrue(self.api.put(url,headers=owner,json={"code":"BUSINESS"}).is_success)
        self.assertEqual(self.api.get("/api/subscription",headers=h).json()["quota"],1000)
        url="/api/platform/accounts/"+str(account)
        self.assertTrue(self.api.put(url,headers=owner,json={"active":False}).is_success)
        self.assertEqual(self.api.get("/api/me",headers=h).status_code,401)

    def test_settings(self):
        a,b=self.trial("left"),self.trial("right")
        change=dict(name="New Name",require_2fa=True)
        self.assertEqual(self.api.put("/api/settings",headers=a,json=change).status_code,400)
        change["require_2fa"]=False
        self.assertTrue(self.api.put("/api/settings",headers=a,json=change).is_success)
        self.assertEqual(self.api.get("/api/settings",headers=a).json(),change)
        self.assertEqual(self.api.get("/api/settings",headers=b).json()["name"],"right")

    @patch.object(main.verification,"ready",return_value=True)
    @patch.object(main.verification,"deliver")
    def test_mail(self,send,ready):
        email="verified@example.test"
        payload=dict(email=email,company="Demo",password="test-only-code1")
        self.assertEqual(self.api.post("/api/auth/trial",json=payload).status_code,422)
        for purpose,url in [("trial","trial"),("reset","recover")]:
            self.assertTrue(self.api.post("/api/auth/code",json=dict(email=email,purpose=purpose)).is_success)
            payload["verification"]=send.call_args.args[2]
            response=self.api.post("/api/auth/"+url,json=payload)
            self.assertTrue(response.is_success,response.text)
            if purpose=="trial": headers={"Authorization":"Bearer "+response.json()["token"]}
            self.assertEqual(self.api.post("/api/auth/"+url,json=payload).status_code,400)
        self.assertEqual(self.api.get("/api/me",headers=headers).status_code,401)

    def test_scans(self):
        import scan,io
        from PIL import Image,ImageDraw
        self.assertEqual(scan.boundaries(["Račun št. 123","Račun št. 123","Invoice No. A-88","Terms"]),[3])
        self.assertTrue(any("Nizko" in x for x in main.document_warnings({"ocr_polja":{"sklic":{"zaupanje":"nizko"}}})))
        image=Image.new("RGB",(500,700),"black")
        ImageDraw.Draw(image).polygon([(50,60),(450,25),(420,650),(60,620)],"white")
        stream=io.BytesIO()
        image.save(stream,"JPEG")
        h=self.trial("scan")
        r=self.api.post("/api/scan/photo",files={"file":("a.jpg",stream.getvalue())},headers=h)
        self.assertEqual(r.status_code,200,r.text[:60] if not r.is_success else "")
        self.assertLess(Image.open(io.BytesIO(r.content)).width,500)

    def test_portal_archive(self):
        self.trial("archiveportal")
        with main.SessionLocal() as s:
            org=s.query(main.User).filter_by(email="archiveportal@example.test").one().org_id
            c=main.ClientCompany(org_id=org,name="A",tax="4000")
            x,y=[main.User(org_id=org,role="stranka",email=n+"@example.test") for n in ("archive1","archive2")]
            s.add_all([c,x,y])
            s.flush()
            ids=[]
            for user in (x,y):
                s.add(main.Assignment(org_id=org,user_id=user.id,client_id=c.id))
                i=main.Invoice(org_id=org,user_id=user.id,client_id=c.id,status="pregled",filename="a.pdf",
                    data={"vrsta_dokumenta":"dokument"},mime="application/pdf",file=b"%PDF-1.4 test")
                s.add(i)
                s.flush()
                ids.append(i.id)
            s.commit()
            h={"Authorization":"Bearer "+main.token(x)["token"]}
        snapshot=self.api.get("/api/portal",headers=h).json()
        self.assertEqual(snapshot["months"][0]["total"],1)
        self.assertEqual(snapshot["count"],1)
        for selection,status in [([ids[0]],200),(ids,404)]:
            r=self.api.post("/api/portal/export-batch",json={"ids":selection},headers=h)
            self.assertEqual(r.status_code,status)

    def test_work(self):
        admin=self.trial("board")
        other=self.trial("otherboard")
        with main.SessionLocal() as s:
            org=s.query(main.User).filter_by(email="board@example.test").one().org_id
            c=main.ClientCompany(org_id=org,name="Board",tax="5678912")
            x,y=[main.User(org_id=org,role="stranka",email=n+"@example.test") for n in ("board1","board2")]
            s.add_all([c,x,y])
            s.flush()
            for u in (x,y):s.add(main.Assignment(org_id=org,user_id=u.id,client_id=c.id))
            i=main.Invoice(org_id=org,user_id=x.id,client_id=c.id,filename="abc.pdf")
            s.add(i)
            s.commit()
            hx,hy=[{"Authorization":"Bearer "+main.token(u)["token"]} for u in (x,y)]
            b=dict(recipient=x.id,company=c.id,invoice=i.id,body="Review",kind="revision",due="2027-01-03")
        resp=self.api.post("/api/work",headers=admin,json=b)
        self.assertEqual(resp.status_code,201,resp.text)
        url="/api/work/"+str(resp.json()["id"])
        for h in (hy,other):
            self.assertEqual(self.api.get("/api/work",headers=h).json()["items"],[])
            self.assertEqual(self.api.put(url,headers=h).status_code,404)
        self.assertTrue(self.api.put(url,headers=hx).is_success)
        b["kind"]="comment"
        self.assertEqual(self.api.post("/api/work",headers=hx,json=b).status_code,201)
        self.assertEqual(self.api.post("/api/work",headers=hy,json=b).status_code,403)
        self.assertEqual(self.api.get("/api/branding",headers=hx).json()["name"],"board")
        self.assertEqual(self.api.put("/api/branding",headers=hx,files={"file":("a.png",b"bad")}).status_code,403)

    @patch.dict(main.os.environ,STRIPE_SECRET="sk_test_synthetic",STRIPE_WEBHOOK_SECRET="whsec_synthetic",APP_ORIGIN="https://example.test",PLATFORM_TOKEN="T"*48)
    @patch.object(main.payments.httpx,"post")
    def test_stripe(self,post):
        h=self.trial("store")
        owner={"Authorization":"Bearer "+"T"*48}
        post.return_value.json.return_value={"url":"https://checkout.stripe.com/c/test"}
        r=self.api.post("/api/stripe/checkout",headers=h,json={"code":"BUSINESS"})
        self.assertEqual(r.status_code,200,r.text)
        data=post.call_args.kwargs["data"]
        self.assertEqual(data["line_items[0][price_data][unit_amount]"],"4990")
        meta={k:data[f"subscription_data[metadata][{k}]"] for k in ("org","order","plan")}
        ts=int(main.time.time())
        obj=dict(id="invoice1",amount_paid=4990,currency="eur",customer="cus_1",status="paid",subscription="s1",subscription_details=dict(metadata=meta),
                 status_transitions=dict(paid_at=ts),lines=dict(data=[dict(period=dict(end=ts+2500000))]))
        raw=main.json.dumps(dict(type="invoice.paid",id="evt1",data=dict(object=obj),livemode=False)).encode()
        digest=main.hmac.new(b"whsec_synthetic",str(ts).encode()+b"."+raw,main.hashlib.sha256).hexdigest()
        url="/api/stripe/events"
        self.assertEqual(self.api.post(url,content=raw).status_code,400)
        for k in ("ok","duplicate"):
            self.assertTrue(self.api.post(url,content=raw,headers={"stripe-signature":f"t={ts},v1={digest}"}).json()[k])
        info=self.api.get("/api/subscription",headers=h).json()
        self.assertEqual(len(info["payments"]),1)
        self.assertEqual(info["quota"],1000)
        self.assertEqual(self.api.get("/api/platform",headers=owner).json()["revenue"],0)
        path="/api/platform/controls/"+meta["org"]
        for _ in range(2):
            self.assertTrue(self.api.put(path,headers=owner,json=dict(event="A"*24,extra=50)).is_success)
        self.assertEqual(self.api.get("/api/subscription",headers=h).json()["quota"],1050)
        self.assertTrue(self.api.put(path,headers=owner,json=dict(event="B"*24,blocked=True)).is_success)
        self.assertEqual(self.api.get("/api/me",headers=h).status_code,401)

    def test_workspace_version(self):
        h=self.trial("workspaceversion")
        info=self.api.get("/api/workspace",headers=h).json()
        path="/api/workspace?since="+info["version"]
        self.assertTrue(self.api.get(path,headers=h).json()["unchanged"])
        r=self.api.post("/api/clients",headers=h,json=dict(name="Shop",tax="49001122"))
        self.assertTrue(r.is_success,r.text)
        self.assertNotEqual(info["version"],self.api.get(path,headers=h).json()["version"])

    def test_owner_requires_second_factor(self):
        with main.SessionLocal() as s:
            user=main.User(email="trusted@example.test",role="admin",org_id=1)
            s.add(user)
            s.flush()
            uid=user.id
            s.commit()
            h={"Authorization":"Bearer "+main.token(user)["token"]}
            with patch.dict(main.os.environ,PLATFORM_OWNER_ID=str(uid)):
                self.assertEqual(self.api.get("/api/platform",headers=h).status_code,403)
                user.totp_secret="test-enrollment"
                user.session_version+=1
                s.commit()
                self.assertEqual(self.api.get("/api/platform",headers=h).status_code,403)
                h={"Authorization":"Bearer "+main.token(user)["token"]}
                result=self.api.get("/api/platform",headers=h)
                self.assertTrue(result.is_success)
                self.assertNotIn("trusted@example.test",result.text)

    @patch.object(main.verification,"ready",return_value=True)
    @patch.object(main.verification,"deliver")
    def test_trial_alias_and_purpose(self,send,ready):
        self.trial("alias")
        email="alias+again@example.test"
        payload=dict(email=email,password="synthetic-code-1",company="Alias")
        self.api.post("/api/auth/code",json=dict(email=email,purpose="trial"))
        payload["verification"]=send.call_args.args[2]
        self.assertEqual(self.api.post("/api/auth/register-client",json={**payload,"display_name":"Testna Stranka","tax":"12345679"}).status_code,400)
        self.assertEqual(self.api.post("/api/auth/trial",json=payload).status_code,409)

    def register_portal(self,email,tax,name="Nova Stranka",company="Novo podjetje",verification=None):
        if verification is None:
            with main.SessionLocal() as s:
                verification=main.verification.issue(s,email,"client")
        return self.api.post("/api/auth/register-client",json=dict(
            email=email,password="synthetic-code-1",company=company,
            display_name=name,tax=tax,verification=verification))

    def test_portal_matches_existing_company_only_with_verified_contact_and_tax(self):
        with main.SessionLocal() as s:
            company=main.ClientCompany(org_id=1,name="Pravo podjetje",tax="12345679",
                contact=" OFFICE-CLIENT@example.test ",minimax_org="123")
            s.add(company);s.flush();cid=company.id
            s.commit()
        bad=self.register_portal("wrong-contact@example.test","12345679",company="Pravo podjetje")
        self.assertEqual(bad.status_code,409,bad.text)
        good=self.register_portal("office-client@example.test","SI 12345679",
                                  name="  Testna   Oseba ",company="Pravo podjetje d.o.o.")
        self.assertEqual(good.status_code,201,good.text)
        h={"Authorization":"Bearer "+good.json()["token"]}
        snapshot=self.api.get("/api/portal",headers=h)
        self.assertEqual(snapshot.status_code,200,snapshot.text)
        self.assertEqual(snapshot.json()["company_id"],cid)
        self.assertEqual(snapshot.json()["company"],"Pravo podjetje")
        with main.SessionLocal() as s:
            user=s.query(main.User).filter_by(email="office-client@example.test").one()
            self.assertEqual(user.display_name,"Testna Oseba")
            self.assertEqual(user.requested_tax,"12345679")
            self.assertEqual(main.allowed_ids(s,user),[cid])
            self.assertEqual(s.query(main.ClientCompany).filter_by(org_id=1,tax="12345679").count(),1)
            self.assertIsNone(s.query(main.User).filter_by(email="wrong-contact@example.test").first())
            self.assertEqual(s.get(main.ClientCompany,cid).minimax_org,"123")
        result=self.api.post("/api/portal/upload",headers=h,
            files={"files":("onboard.pdf",b"%PDF-1.4\n","application/pdf")})
        self.assertEqual(result.status_code,200,result.text)
        with main.SessionLocal() as s:
            invoice=s.get(main.Invoice,result.json()[0]["id"])
            self.assertEqual(invoice.client_id,cid)

    def test_portal_new_company_is_isolated_and_does_not_reserve_tax(self):
        tax=next(str(13456780+n) for n in range(10) if main.davcna_ok(str(13456780+n)))
        with main.SessionLocal() as s:
            other=main.Organization(name="Drugo računovodstvo")
            s.add(other);s.flush()
            c=main.ClientCompany(org_id=other.id,name="Tuje podjetje",tax=tax,
                contact="new-portal@example.test",minimax_org="987")
            s.add(c);s.flush();other_cid=c.id;s.commit()
        response=self.register_portal("new-portal@example.test",tax)
        self.assertEqual(response.status_code,201,response.text)
        h={"Authorization":"Bearer "+response.json()["token"]}
        a=self.api.get("/api/portal",headers=h).json()
        self.assertNotEqual(a["company_id"],other_cid)
        self.assertFalse(a["connected"])
        self.assertFalse(a.get("setup_required",False))
        with main.SessionLocal() as s:
            user=s.query(main.User).filter_by(email="new-portal@example.test").one()
            company=s.get(main.ClientCompany,a["company_id"])
            self.assertEqual(company.org_id,1)
            self.assertEqual(company.tax,f"PORTAL-{user.id}")
            self.assertEqual(user.requested_tax,tax)
            self.assertFalse(company.minimax_org)
        self.assertEqual(self.api.post("/api/portal/company",headers=h,json={"company":"Tuje podjetje"}).status_code,409)

    def test_portal_requires_valid_tax_and_email_verification(self):
        self.assertEqual(self.register_portal("invalid-tax@example.test","12345678").status_code,400)
        self.assertEqual(self.register_portal("unverified@example.test","12345679",verification="0000000000").status_code,400)
