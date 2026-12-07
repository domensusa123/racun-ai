"""Local integration tests with fake AI/Minimax; never write to real accounting data."""
import os, sys, tempfile, types, unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
_tmp=tempfile.TemporaryDirectory()
os.environ.update(JWT_SECRET='local-test-secret-only-not-for-production',DATABASE_URL=os.getenv('TEST_DATABASE_URL','sqlite:///'+_tmp.name+'/test.db'),INVITE_CODE='test-invite',ADMIN_EMAIL='admin@example.test',MINIMAX_CLIENT_ID='test',MINIMAX_CLIENT_SECRET='test',MINIMAX_USERNAME='test',MINIMAX_PASSWORD='test')
try:
    import anthropic
except ImportError:
    sys.modules['anthropic']=types.ModuleType('anthropic')
from fastapi.testclient import TestClient
import main
from validation import iban_ok, validate
from minimax import to_payload

D={'dobavitelj':{'naziv':'Dobavitelj','davcna_stevilka':'12345678','iban':'SI56 1910 0000 0123 438'},'kupec':{'naziv':'Kupec','davcna_stevilka':'87654321'},'stevilka_racuna':'R-1','datum_racuna':'2026-11-01','datum_storitve':'2026-10-31','datum_zapadlosti':'2026-12-01','datum_prejema':'2026-11-02','valuta':'EUR','skupaj_neto':100,'skupaj_ddv':22,'skupaj_bruto':122,'ddv_razclenitev':[{'stopnja':22,'osnova':100,'ddv':22}]}

class FakeMinimax:
    def __init__(self):self.created=0
    def find_customer(self,**kw):return {'match':'tax','customer':{'CustomerId':12},'kandidati':[]}
    def find_duplicate(self,*a):return False
    def currency_id(self,*a):return 1
    def create_received_invoice(self,payload):self.created+=1;return 234
    def add_attachment(self,*a):pass

class Workflow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.c=TestClient(main.app)
        r=cls.c.post('/api/auth/register',json={'email':'admin@example.test','password':'Strong-test-123','code':'test-invite'}); assert r.status_code==200,r.text
        cls.a={'Authorization':'Bearer '+r.json()['token']}
        r=cls.c.post('/api/clients',headers=cls.a,json={'name':'Kupec','tax':'87654321','minimax_org':'42'}); assert r.status_code==200,r.text
        cls.cid=r.json()['id']
        for email,role,assigned in [('reader@example.test','pregledovalec',[cls.cid]),('other@example.test','racunovodja',[]),('accountant@example.test','racunovodja',[cls.cid])]:
            r=cls.c.post('/api/employees',headers=cls.a,json={'email':email,'password':'Strong-test-123','role':role,'clients':assigned}); assert r.status_code==200,r.text
        cls.headers={}
        for name in ['reader','other','accountant']:
            r=cls.c.post('/api/auth/login',json={'email':name+'@example.test','password':'Strong-test-123'});assert r.status_code==200,r.text
            cls.headers[name]={'Authorization':'Bearer '+r.json()['token']}
    def test_migration(self):
        from sqlalchemy import create_engine,text,inspect
        legacy=create_engine('sqlite:///'+_tmp.name+'/legacy.db')
        with legacy.begin() as conn:
            conn.execute(text('CREATE TABLE users (id INTEGER PRIMARY KEY,email VARCHAR UNIQUE,pw VARCHAR)'))
            conn.execute(text('CREATE TABLE invoices (id INTEGER PRIMARY KEY,user_id INTEGER,filename VARCHAR,mime VARCHAR,file BLOB,data JSON,warnings JSON,status VARCHAR,created DATETIME)'))
            conn.execute(text("INSERT INTO users VALUES (1,'legacy@example.test','old-hash')"))
            conn.execute(text("INSERT INTO invoices (id,user_id,filename,status) VALUES (9,1,'old.pdf','pregled')"))
        from sqlalchemy.orm import sessionmaker
        with patch.object(main,'engine',legacy),patch.object(main,'SessionLocal',sessionmaker(legacy)):
            main.migrate();main.migrate()
        with legacy.connect() as conn:
            self.assertEqual(conn.execute(text('SELECT filename FROM invoices WHERE id=9')).scalar(),'old.pdf')
            self.assertEqual(conn.execute(text('SELECT role FROM users WHERE id=1')).scalar(),'racunovodja')
            self.assertEqual(conn.execute(text('SELECT display_name FROM users WHERE id=1')).scalar(),'')
            self.assertIn('last_login',{c['name'] for c in inspect(conn).get_columns('users')})
            self.assertIn('last_seen',{c['name'] for c in inspect(conn).get_columns('users')})
            self.assertIn('client_id',{c['name'] for c in inspect(conn).get_columns('invoices')})
            self.assertIn('ocr_lease',{c['name'] for c in inspect(conn).get_columns('invoices')})
    def test_employee_display_names(self):
        rows=self.c.get('/api/employees',headers=self.a).json()
        admin=next(x for x in rows if x['email']=='admin@example.test')
        path=f"/api/employees/{admin['id']}/name"
        self.assertEqual(self.c.put(path,headers=self.headers['reader'],json={'display_name':'Fake'}).status_code,403)
        self.assertEqual(self.c.put(path,headers=self.a,json={'display_name':'  Maja  Novak  '}).status_code,200)
        self.assertEqual(self.c.get('/api/me',headers=self.a).json()['display_name'],'Maja Novak')
        self.assertEqual(self.c.get('/api/audit',headers=self.a).json()[0]['user_name'],'Maja Novak')
        with patch.object(main,'extract',return_value=D.copy()):
            r=self.c.post('/api/invoices',headers=self.a,files={'files':('names.pdf',b'%PDF-names','application/pdf')},data={'client_id':self.cid})
        self.assertEqual(r.json()[0]['user_name'],'Maja Novak')
    def test_own_display_name(self):
        h=self.headers['reader']
        self.assertEqual(self.c.put('/api/me/name',headers=h,json={'display_name':'   '}).status_code,400)
        self.assertEqual(self.c.put('/api/me/name',json={'display_name':'Mirko'}).status_code,401)
        r=self.c.put('/api/me/name',headers=h,json={'display_name':'  Mirko  Novak  '})
        self.assertEqual(r.status_code,200,r.text)
        self.assertEqual(r.json()['display_name'],'Mirko Novak')
        self.assertEqual(r.json()['role'],'pregledovalec')
        self.assertEqual(self.c.get('/api/me',headers=h).json()['display_name'],'Mirko Novak')
        self.assertNotEqual(self.c.get('/api/me',headers=self.a).json()['display_name'],'Mirko Novak')
    def test_user_directory_presence(self):
        self.assertEqual(self.c.get('/api/employees',headers=self.headers['reader']).status_code,403)
        self.assertEqual(self.c.post('/api/me/presence').status_code,401)
        self.assertEqual(self.c.post('/api/me/presence',headers=self.headers['reader']).status_code,200)
        rows=self.c.get('/api/employees',headers=self.a).json()
        self.assertGreaterEqual(len(rows),4)
        reader=next(x for x in rows if x['email']=='reader@example.test')
        self.assertTrue(reader['recently_active'])
        self.assertTrue(reader['last_login'])
        self.assertTrue(reader['last_seen'])
        self.assertNotIn('pw',reader)
        from datetime import datetime,timedelta
        with main.SessionLocal() as db:
            u=db.get(main.User,reader['id']);u.last_seen=datetime.utcnow()-timedelta(minutes=3);db.commit()
        reader=next(x for x in self.c.get('/api/employees',headers=self.a).json() if x['id']==reader['id'])
        self.assertFalse(reader['recently_active'])

    def test_shared_workspace(self):
        a=self.a; other=self.headers['other']; reader=self.headers['reader']; accountant=self.headers['accountant']
        rows=self.c.get('/api/employees',headers=a).json()
        oid=next(x['id'] for x in rows if x['email']=='other@example.test')
        rid=next(x['id'] for x in rows if x['email']=='reader@example.test')
        self.assertEqual(self.c.put('/api/employees/shared-access',headers=other,json={'user_ids':[oid]}).status_code,403)
        with patch.object(main,'extract',return_value=D.copy()):
            doc=self.c.post('/api/invoices',headers=accountant,files={'files':('shared-test.pdf',b'%PDF-shared-test','application/pdf')}).json()[0]
        iid=doc['id']; path=f'/api/invoices/{iid}'
        self.assertEqual(self.c.get(path+'/document',headers=other).status_code,404)
        self.assertEqual(self.c.put('/api/employees/shared-access',headers=a,json={'user_ids':[oid,rid]}).status_code,200)
        try:
            self.c.put('/api/me/name',headers=other,json={'display_name':'Maja'})
            self.assertEqual(self.c.get(path+'/document',headers=other).status_code,200)
            snap=self.c.get('/api/workspace?view=audit',headers=other).json()
            self.assertTrue(snap['profile']['shared_access']);self.assertIn(iid,[i['id'] for i in snap['invoices']]);self.assertIn(self.cid,[c['id'] for c in snap['clients']])
            self.assertEqual(self.c.put(path,headers=reader,json={'data':D,'revision':doc['revision']}).status_code,403)
            self.assertEqual(self.c.put(path,headers=other,json={'data':{**D,'stevilka_racuna':'MAJA-1'},'revision':doc['revision']}).status_code,200)
            snap=self.c.get('/api/workspace?view=audit',headers=accountant).json()
            changed=next(i for i in snap['invoices'] if i['id']==iid)
            self.assertEqual(changed['data']['stevilka_racuna'],'MAJA-1');self.assertEqual(changed['user_id'],doc['user_id'])
            self.assertEqual(self.c.put(path,headers=accountant,json={'data':D,'revision':doc['revision']}).status_code,409)
            with patch.object(main,'extract',return_value=D.copy()):
                new=self.c.post('/api/invoices',headers=other,files={'files':('maja.pdf',b'%PDF-maja','application/pdf')}).json()[0]
                duplicate=self.c.post('/api/invoices',headers=a,files={'files':('maja.pdf',b'%PDF-maja','application/pdf')}).json()[0]
            self.assertIn('error',duplicate);self.assertEqual(new['user_name'],'Maja')
            snap=self.c.get(f'/api/workspace?view=audit&actor_id={oid}',headers=a).json()
            self.assertTrue(any(i['id']==new['id'] and i['user_id']==oid for i in snap['invoices']))
            self.assertTrue(any(e['invoice_id']==iid and e['action']=='urejen' for e in snap['events']))
            self.assertTrue(all(e['user_id']==oid for e in snap['events']))
            self.assertIn({'id':oid,'name':'Maja'},snap['team']);self.assertNotIn('email',snap['team'][0])
        finally:
            self.c.put('/api/employees/shared-access',headers=a,json={'user_ids':[oid,rid],'enabled':False})
        self.assertEqual(self.c.get(path+'/document',headers=other).status_code,404)
        self.assertNotIn(iid,[i['id'] for i in self.c.get('/api/workspace',headers=other).json()['invoices']])

    def test_validation(self):
        self.assertTrue(iban_ok('GB82 WEST 1234 5698 7654 32'))
        self.assertFalse(iban_ok('GB82 WEST 1234 5698 7654 33'))
        self.assertTrue(any('Neto + DDV' in w for w in validate({**D,'skupaj_bruto':123})))
        self.assertNotIn('DateTransaction',to_payload({'skupaj_bruto':122,'datum_racuna':'2026-11-01'},12,1))
    def test_workflow(self):
        with patch.object(main,'extract',return_value=D.copy()):
            r=self.c.post('/api/invoices',headers=self.a,files={'files':('test.pdf',b'%PDF-test','application/pdf')},data={'client_id':self.cid});self.assertEqual(r.status_code,200,r.text)
        i=r.json()[0]; iid=i['id']; path=f'/api/invoices/{iid}'
        self.assertEqual(self.c.get(path+'/document',headers=self.headers['other']).status_code,404)
        self.assertEqual(self.c.get(path+'/document',headers=self.headers['reader']).status_code,200)
        self.assertEqual(self.c.put(path,headers=self.headers['reader'],json={'data':D,'revision':0,'confirm':True}).status_code,403)
        self.assertEqual(self.c.post(path+'/minimax',headers=self.a,json={}).status_code,400)
        r=self.c.put(path,headers=self.headers['accountant'],json={'data':D,'revision':0,'confirm':True,'acknowledge':True});self.assertEqual(r.status_code,200,r.text)
        self.assertEqual(self.c.put(path,headers=self.a,json={'data':D,'revision':0}).status_code,409)
        fake=FakeMinimax()
        with patch.object(main,'_minimax_client',return_value=fake):
            r=self.c.post(path+'/minimax',headers=self.a,json={});self.assertEqual(r.status_code,200,r.text);self.assertEqual(r.json()['minimax_id'],234)
            self.assertEqual(self.c.post(path+'/minimax',headers=self.a,json={}).status_code,409)
        self.assertEqual(fake.created,1)
        self.assertEqual(self.c.delete(path,headers=self.a).status_code,200)
        self.assertEqual(self.c.get(path+'/document',headers=self.a).content,b'%PDF-test')
        self.assertEqual(self.c.post(path+'/restore',headers=self.a).status_code,200)
        self.assertGreater(len(self.c.get('/api/audit',headers=self.a).json()),3)
        from openpyxl import load_workbook
        from io import BytesIO
        r=self.c.get('/api/invoices-xlsx',headers=self.a);self.assertEqual(r.status_code,200)
        self.assertGreater(load_workbook(BytesIO(r.content)).active.max_row,1)
        r=self.c.get('/api/invoices-xlsx',headers=self.headers['other']);self.assertEqual(load_workbook(BytesIO(r.content)).active.max_row,1+len(self.c.get('/api/invoices',headers=self.headers['other']).json()))
    def test_ocr_failure(self):
        with patch.object(main,'extract',side_effect=RuntimeError('test')):
            r=self.c.post('/api/invoices',headers=self.a,files={'files':('failed.pdf',b'%PDF-failed','application/pdf')},data={'client_id':self.cid})
        i=r.json()[0];self.assertEqual(i['status'],'ocr_napaka');self.assertEqual(self.c.get(f"/api/invoices/{i['id']}/document",headers=self.a).content,b'%PDF-failed')
        with patch.object(main,'extract',return_value=D.copy()):
            r=self.c.post(f"/api/invoices/{i['id']}/retry",headers=self.a);self.assertEqual(r.json()['status'],'pregled')

    def test_z_durable_queue_and_suggestion(self):
        from datetime import datetime, timedelta
        from validation import davcna_ok
        from copy import deepcopy
        valid = [str(n) for n in range(10000000,10000200) if davcna_ok(str(n))]
        data=deepcopy(D); data["kupec"]["davcna_stevilka"]=valid[0]
        data["dobavitelj"]["davcna_stevilka"]=valid[1]
        data["stevilka_racuna"]="QUEUE-TEST"
        c=self.c.post("/api/clients",headers=self.a,json={"name":"Queue company","tax":valid[0]})
        self.assertEqual(c.status_code,200,c.text); cid=c.json()["id"]
        with patch.object(main,"extract",return_value=data) as extract:
            r=self.c.post("/api/invoices",headers=self.a,data={"defer_ocr":"true"},files={"files":("queue-test.pdf",b"%PDF-queue-test","application/pdf")})
            self.assertEqual(r.status_code,200,r.text); row=r.json()[0]; iid=row["id"]
            self.assertEqual(row["status"],"ocr_caka")
            extract.assert_not_called()
            self.assertEqual(self.c.get(f"/api/invoices/{iid}/export",headers=self.a).status_code,409)
            self.assertEqual(self.c.get(f"/api/invoices/{iid}/document",headers=self.a).content,b"%PDF-queue-test")
            self.assertEqual(self.c.get(f"/api/invoices/{iid}/client-suggestion",headers=self.headers["other"]).status_code,404)
            self.assertTrue(main.process_queued_invoice())
            extract.assert_called_once()
            current=next(x for x in self.c.get("/api/invoices",headers=self.a).json() if x["id"]==iid)
            self.assertEqual(current["status"],"pregled")
            self.assertEqual(self.c.get(f"/api/invoices/{iid}/client-suggestion",headers=self.a).json()["suggestion"]["id"],cid)
            # Expired lease can be processed after a restart; the original is preserved.
            with main.SessionLocal() as s:
                i=s.get(main.Invoice,iid); i.status="obdelava"; i.ocr_lease=datetime.utcnow()-timedelta(minutes=21); s.commit()
            self.assertTrue(main.process_queued_invoice())
            self.assertEqual(extract.call_count,2)
            current=next(x for x in self.c.get("/api/invoices",headers=self.a).json() if x["id"]==iid)
            # If both parties are clients, never choose automatically.
            c2=self.c.post("/api/clients",headers=self.a,json={"name":"Other queue company","tax":valid[1]})
            self.assertEqual(c2.status_code,200,c2.text)
            self.assertIsNone(self.c.get(f"/api/invoices/{iid}/client-suggestion",headers=self.a).json()["suggestion"])
            assigned=self.c.post(f"/api/invoices/{iid}/assign",headers=self.a,json={"client_id":cid,"revision":current["revision"]})
            self.assertEqual(assigned.status_code,200,assigned.text)

    def test_zz_portal_isolation(self):
        from copy import deepcopy
        r=self.c.post("/api/employees",headers=self.a,json={"email":"portal@example.test","password":"Strong-test-123","role":"stranka","clients":[self.cid],"shared_access":False})
        self.assertEqual(r.status_code,200,r.text)
        login=self.c.post("/api/auth/login",json={"email":"portal@example.test","password":"Strong-test-123"})
        self.assertEqual(login.status_code,200,login.text)
        h={"Authorization":"Bearer "+login.json()["token"]}
        self.assertEqual(self.c.get("/api/workspace",headers=h).status_code,403)
        self.assertEqual(self.c.get("/api/invoices",headers=h).status_code,403)
        self.assertEqual(self.c.get("/api/portal",headers=self.a).status_code,403)
        self.assertEqual(self.c.get("/api/portal",headers=h).json()["documents"],[])
        with patch.object(main,"extract",return_value=deepcopy(D)) as extract:
            r=self.c.post("/api/portal/upload",headers=h,files={"files":("portal-test.pdf",b"%PDF-portal-test","application/pdf")})
            self.assertEqual(r.status_code,200,r.text)
            row=r.json()[0]; iid=row["id"]
            self.assertNotIn("data",row); self.assertEqual(row["status"],"ocr_caka")
            self.assertEqual(self.c.get(f"/api/invoices/{iid}/document",headers=h).status_code,403)
            self.assertTrue(main.process_queued_invoice())
            self.assertEqual(self.c.get("/api/portal",headers=h).json()["documents"][0]["id"],iid)
            extract.assert_called_once()

    def test_zzz_history_and_email_gateway(self):
        import hashlib,json
        from copy import deepcopy
        from validation import davcna_ok
        valid=[str(n) for n in range(20000000,20000200) if davcna_ok(str(n))]
        data=deepcopy(D); data["dobavitelj"]["davcna_stevilka"]=valid[0]; data["kupec"]["davcna_stevilka"]=valid[1]
        cr=self.c.post("/api/clients",headers=self.a,json={"name":"History test company","tax":valid[1]})
        self.assertEqual(cr.status_code,200,cr.text); cid=cr.json()["id"]
        with patch.object(main,"extract",return_value=deepcopy(data)):
            for idx in range(2):
                r=self.c.post("/api/invoices",headers=self.a,data={"client_id":cid},files={"files":(f"history-{idx}.pdf",f"%PDF-history-{idx}".encode(),"application/pdf")})
                i=r.json()[0]; d=deepcopy(i["data"]); d["interni_konto"]="4100"; d["dobavitelj"]["naziv"]="Preverjeni dobavitelj"; d["stevilka_racuna"]=f"H-{idx}"
                r=self.c.put(f"/api/invoices/{i['id']}",headers=self.a,json={"data":d,"revision":i["revision"],"confirm":True,"acknowledge":True})
                self.assertEqual(r.status_code,200,r.text)
            r=self.c.post("/api/invoices",headers=self.a,data={"client_id":cid},files={"files":("history-new.pdf",b"%PDF-history-new","application/pdf")})
            i=r.json()[0]
            hints=self.c.get(f"/api/invoices/{i['id']}/review-hints",headers=self.a).json()["hints"]
            self.assertTrue(any(x["field"]=="interni_konto" and x["value"]=="4100" for x in hints),hints)
            self.assertNotIn("interni_konto",i["data"])
            self.assertEqual(self.c.get(f"/api/invoices/{i['id']}/review-hints",headers=self.headers["other"]).status_code,404)
        portal=next(x for x in self.c.get("/api/employees",headers=self.a).json() if x["email"]=="portal@example.test")
        key="test-mailbox-token-not-for-production-12345"
        cfg=json.dumps({"dedicated":{"user_id":portal["id"],"token_sha256":hashlib.sha256(key.encode()).hexdigest()}})
        def send(key):
            return self.c.post("/api/email-ingest/dedicated",headers={"Authorization":"Bearer "+key},files={"files":("mail-test.pdf",b"%PDF-mail-test","application/pdf")})
        with patch.dict(os.environ,{"EMAIL_INGEST_CONFIG":cfg}):
            self.assertEqual(send("invalid").status_code,401)
            r=send(key); self.assertEqual(r.status_code,200,r.text); self.assertNotIn("data",r.json()[0]); self.assertEqual(r.json()[0]["status"],"ocr_caka")
            self.assertEqual(send(key).json()[0]["error"],"Dokument je že oddan.")
        with patch.object(main,"extract",return_value=deepcopy(data)):
            self.assertTrue(main.process_queued_invoice())

    def test_api_security_headers(self):
        for path in ("/api/invoices","/api/workspace","/api/clients","/api/me"):
            r=self.c.get(path,headers=self.a)
            self.assertEqual(r.status_code,200)
            self.assertIn("no-store",r.headers["cache-control"])
            self.assertEqual(r.headers["x-content-type-options"],"nosniff")
            self.assertEqual(r.headers["x-frame-options"],"DENY")

    def test_postgres_legacy_migration(self):
        if main.engine.dialect.name!="postgresql": self.skipTest("PostgreSQL CI only")
        from sqlalchemy import create_engine,text,inspect
        from sqlalchemy.orm import sessionmaker
        from uuid import uuid4
        schema="legacy_"+uuid4().hex
        with main.engine.begin() as conn: conn.execute(text("CREATE SCHEMA "+schema))
        legacy=create_engine(main.engine.url,connect_args={"options":"-csearch_path="+schema})
        try:
            with legacy.begin() as conn:
                conn.execute(text("CREATE TABLE users (id INTEGER PRIMARY KEY,email VARCHAR UNIQUE,pw VARCHAR)"))
                conn.execute(text("CREATE TABLE invoices (id INTEGER PRIMARY KEY,user_id INTEGER,filename VARCHAR,mime VARCHAR,file BYTEA,data JSON,warnings JSON,status VARCHAR,created TIMESTAMP)"))
                conn.execute(text("INSERT INTO users VALUES (1,'legacy@example.test','old-hash')"))
                conn.execute(text("INSERT INTO invoices (id,user_id,filename,status,file) VALUES (9,1,'old.pdf','pregled',decode('25504446','hex'))"))
            with patch.object(main,'engine',legacy),patch.object(main,'SessionLocal',sessionmaker(legacy)):
                main.migrate();main.migrate()
            with legacy.connect() as conn:
                self.assertEqual(conn.execute(text("SELECT encode(file,'hex') FROM invoices WHERE id=9")).scalar(),"25504446")
                self.assertEqual(conn.execute(text("SELECT role FROM users WHERE id=1")).scalar(),"racunovodja")
                self.assertIn("ocr_lease",{c["name"] for c in inspect(conn).get_columns("invoices")})
        finally:
            legacy.dispose()
            with main.engine.begin() as conn: conn.execute(text("DROP SCHEMA "+schema+" CASCADE"))

    def test_zzzz_parallel_upload(self):
        if main.engine.dialect.name!="postgresql": self.skipTest("PostgreSQL CI only")
        from concurrent.futures import ThreadPoolExecutor
        # TestClient without lifespan prevents the real worker calling external AI.
        def submit(_):
            c=TestClient(main.app)
            return c.post("/api/invoices",headers=self.a,data={"client_id":self.cid,"defer_ocr":"true"},files={"files":("parallel.pdf",b"%PDF-parallel","application/pdf")})
        with ThreadPoolExecutor(max_workers=4) as pool:
            rows=[r.json()[0] for r in pool.map(submit,range(4))]
        self.assertEqual(sum("id" in row for row in rows),1,rows)
        self.assertEqual(sum("error" in row for row in rows),3,rows)

    def test_zzzzz_two_factor_security(self):
        import security
        from time import time
        self.assertEqual(security.code_at("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",1,8),"94287082")
        with patch.object(main,"throttle",return_value=None):
            email="2fa-test@example.test";pw="Strong-test-123"
            r=self.c.post("/api/employees",headers=self.a,json={"email":email,"password":pw,"role":"stranka","clients":[self.cid]})
            self.assertEqual(r.status_code,200,r.text)
            def login(otp=""):
                return self.c.post("/api/auth/login",json={"email":email,"password":pw,"otp":otp})
            initial=login();self.assertEqual(initial.status_code,200)
            h={"Authorization":"Bearer "+initial.json()["token"]}
            self.assertEqual(self.c.post("/api/security/setup",headers=h,json={"password":"wrong"}).status_code,403)
            setup=self.c.post("/api/security/setup",headers=h,json={"password":pw});self.assertEqual(setup.status_code,200,setup.text)
            secret=setup.json()["secret"];otp=security.code_at(secret,int(time()//30))
            enabled=self.c.post("/api/security/enable",headers=h,json={"password":pw,"otp":otp});self.assertEqual(enabled.status_code,200,enabled.text)
            self.assertEqual(self.c.get("/api/security",headers=h).status_code,401)
            self.assertEqual(login().status_code,401);self.assertEqual(login(otp).status_code,401)
            codes=enabled.json()["recovery_codes"];self.assertEqual(len(codes),10)
            valid=login(codes[0]);self.assertEqual(valid.status_code,200,valid.text)
            self.assertEqual(login(codes[0]).status_code,401)
            h={"Authorization":"Bearer "+valid.json()["token"]}
            self.assertEqual(self.c.get("/api/security",headers=h).json(),{"enabled":True,"recovery_remaining":9})
            with main.SessionLocal() as s:
                u=s.query(main.User).filter_by(email=email).one()
                self.assertNotEqual(u.totp_secret,secret);self.assertNotIn(codes[1],u.recovery_hashes)
            disabled=self.c.post("/api/security/disable",headers=h,json={"password":pw,"otp":codes[1]});self.assertEqual(disabled.status_code,200,disabled.text)
            self.assertEqual(self.c.get("/api/security",headers=h).status_code,401)
            again=login();self.assertEqual(again.status_code,200)
            h={"Authorization":"Bearer "+again.json()["token"]}
            self.assertEqual(self.c.post("/api/security/logout-all",headers=h,json={"password":pw}).status_code,200)
            self.assertEqual(self.c.get("/api/security",headers=h).status_code,401)

    def test_quality_warnings(self):
        from copy import deepcopy
        from validation import dec
        d=deepcopy(D);d["datum_zapadlosti"]="2026-01-01";d["ocr_polja"]={"dobavitelj.iban":{"zaupanje":"nizko"},"vec_racunov":True}
        warnings=validate(d)
        self.assertTrue(any("Nizka zanesljivost OCR" in w for w in warnings))
        self.assertTrue(any("več samostojnih računov" in w for w in warnings))
        self.assertTrue(any("pred datumom izdaje" in w for w in warnings))
        self.assertIsNone(dec("1e999999999"))

    def test_zzzzzz_bulk_approval(self):
        from copy import deepcopy
        from validation import davcna_ok
        valid=[str(n) for n in range(30000000,30000200) if davcna_ok(str(n))]
        data=deepcopy(D);data["dobavitelj"]["davcna_stevilka"]=valid[0];data["kupec"]["davcna_stevilka"]=valid[1]
        cr=self.c.post("/api/clients",headers=self.a,json={"name":"Bulk approval test","tax":valid[1]})
        self.assertEqual(cr.status_code,200,cr.text);cid=cr.json()["id"]
        rows=[]
        for idx in range(3):
            d=deepcopy(data);d["stevilka_racuna"]="BULK-"+str(idx if idx<2 else 1)
            with patch.object(main,"extract",return_value=d):
                r=self.c.post("/api/invoices",headers=self.a,data={"client_id":cid},files={"files":(f"bulk-{idx}.pdf",f"%PDF-bulk-{idx}".encode(),"application/pdf")})
            self.assertEqual(r.status_code,200,r.text);row=r.json()[0];self.assertEqual(row["warnings"],[]);rows.append({"id":row["id"],"revision":row["revision"]})
        path="/api/invoices/bulk-confirm"
        self.assertEqual(self.c.post(path,headers=self.headers["reader"],json={"documents":[rows[0]]}).status_code,403)
        self.assertEqual(self.c.post(path,headers=self.a,json={"documents":rows[:2]}).status_code,400)
        with main.SessionLocal() as s:
            self.assertEqual(s.get(main.Invoice,rows[0]["id"]).status,"pregled")
        r=self.c.post(path,headers=self.a,json={"documents":[rows[0]]})
        self.assertEqual(r.status_code,200,r.text);self.assertEqual(r.json()["confirmed"],1)
        self.assertEqual(self.c.post(path,headers=self.a,json={"documents":[rows[0]]}).status_code,409)

    def test_zzzzzzz_document_workspace(self):
        import io,zipfile
        with patch.object(main,"throttle",return_value=None):
            email="docs-portal@example.test";pw="Strong-test-123"
            r=self.c.post("/api/employees",headers=self.a,json={"email":email,"password":pw,"role":"stranka","clients":[self.cid]});self.assertEqual(r.status_code,200,r.text)
            h={"Authorization":"Bearer "+self.c.post("/api/auth/login",json={"email":email,"password":pw}).json()["token"]}
        base=f"/api/document-workspace/{self.cid}"
        other=self.c.post("/api/clients",headers=self.a,json={"name":"Other documents","tax":"99887766"}).json()["id"]
        otherpath=f"/api/document-workspace/{other}"
        self.assertEqual(self.c.get("/api/document-workspace",headers=h).json()["companies"],[{"id":self.cid,"name":"Kupec"}])
        self.assertEqual(self.c.get(otherpath,headers=h).status_code,404)
        alien=self.c.post(otherpath+"/folders",headers=self.a,json={"name":"Private"}).json()["id"]
        self.assertEqual(self.c.post(base+"/folders",headers=h,json={"name":"Leak","parent_id":alien}).status_code,404)
        self.assertEqual(self.c.post(base+"/folders",headers=h,json={"name":"../escape"}).status_code,400)
        f=self.c.post(base+"/folders",headers=h,json={"name":"2026"});self.assertEqual(f.status_code,200,f.text)
        fid=f.json()["id"]
        sub=self.c.post(base+"/folders",headers=h,json={"name":"December","parent_id":fid}).json()["id"]
        content=b"%PDF-1.4 synthetic original"
        with patch.object(main,"extract") as extract:
            r=self.c.post(base+"/upload",headers=h,data={"folder_id":sub},files={"files":("original.pdf",content,"application/pdf")})
            self.assertEqual(r.status_code,200,r.text);did=r.json()[0]["id"]
            self.assertIn("error",self.c.post(base+"/upload",headers=h,data={"folder_id":sub},files={"files":("copy.pdf",content,"application/pdf")}).json()[0])
            extract.assert_not_called()
        self.assertEqual(self.c.post(base+"/upload",headers=h,data={"folder_id":alien},files={"files":("a.pdf",content,"application/pdf")}).status_code,404)
        self.assertEqual(self.c.post(base+"/upload",headers=h,files={"files":("bad.exe",b"bad","application/octet-stream")}).status_code,400)
        self.assertEqual(self.c.get(base,headers=h,params={"folder_id":sub}).json()["trail"],[{"id":fid,"name":"2026"},{"id":sub,"name":"December"}])
        self.assertEqual(self.c.get(base+"/files/"+str(did),headers=self.headers["other"]).status_code,404)
        self.assertEqual(self.c.get(otherpath+"/files/"+str(did),headers=self.a).status_code,404)
        download=self.c.get(base+"/files/"+str(did),headers=self.a)
        self.assertEqual(download.content,content);self.assertIn("attachment",download.headers["content-disposition"])
        archive=self.c.post(base+"/zip",headers=self.a,json={"ids":[did]})
        self.assertEqual(archive.status_code,200,archive.text[:100] if archive.status_code!=200 else "")
        with zipfile.ZipFile(io.BytesIO(archive.content)) as z:self.assertEqual(z.read("original.pdf"),content)
        self.assertEqual(self.c.post(base+"/mark",headers=h,json={"ids":[did]}).status_code,403)
        self.assertEqual(self.c.post(base+"/mark",headers=self.a,json={"ids":[did]}).json()["marked"],1)
        self.assertTrue(self.c.get(base,headers=h,params={"folder_id":sub}).json()["documents"][0]["transferred"])

if __name__=='__main__':unittest.main()
