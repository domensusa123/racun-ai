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
            r=cls.c.post('/api/auth/change-initial-password',json={'challenge':r.json()['challenge'],'password':'Changed-test-123'})
            assert r.status_code==200,r.text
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
            self.assertEqual(self.c.get(path+'/document',headers=other).status_code,404)
            snap=self.c.get('/api/workspace?view=audit',headers=other).json()
            self.assertFalse(snap['profile']['shared_access'])
            self.assertNotIn(iid,[i['id'] for i in snap['invoices']])
            self.assertIsNone(snap["events"])
            self.assertTrue(self.c.get('/api/me',headers=reader).json()['shared_access'])
            self.assertEqual(self.c.put(path,headers=reader,json={'data':D,'revision':doc['revision']}).status_code,403)
            self.assertEqual(self.c.put(path,headers=accountant,json={'data':{**D,'stevilka_racuna':'MAJA-1'},'revision':doc['revision']}).status_code,200)
            snap=self.c.get('/api/workspace',headers=a).json()
            changed=next(i for i in snap['invoices'] if i['id']==iid)
            self.assertEqual(changed['data']['stevilka_racuna'],'MAJA-1')
            self.assertEqual(changed['user_id'],doc['user_id'])
            self.assertEqual(self.c.put(path,headers=accountant,json={'data':D,'revision':doc['revision']}).status_code,409)
        finally:
            self.c.put('/api/employees/shared-access',headers=a,json={'user_ids':[oid,rid],'enabled':False})
        self.assertEqual(self.c.get(path+'/document',headers=other).status_code,404)
        self.assertNotIn(iid,[i['id'] for i in self.c.get('/api/workspace',headers=other).json()['invoices']])

    def test_accountant_can_delete_accessible_colleague_uploads(self):
        accountant=self.headers['accountant']; other=self.headers['other']; reader=self.headers['reader']
        with patch.object(main,'extract',return_value=D.copy()):
            mine=self.c.post('/api/invoices',headers=accountant,files={'files':('delete-mine.pdf',b'%PDF-delete-mine','application/pdf')},data={'client_id':self.cid})
            theirs=self.c.post('/api/invoices',headers=self.a,files={'files':('delete-theirs.pdf',b'%PDF-delete-theirs','application/pdf')},data={'client_id':self.cid})
            hidden=self.c.post('/api/invoices',headers=self.a,files={'files':('delete-hidden.pdf',b'%PDF-delete-hidden','application/pdf')})
        for result in (mine,theirs,hidden):
            self.assertEqual(result.status_code,200,result.text)
        mine=mine.json()[0]; theirs=theirs.json()[0]; hidden=hidden.json()[0]
        payload=lambda d: {k:d[k] for k in ('id','revision','created')}
        route='/api/invoices/permanent-delete'
        ownpath=f"/api/invoices/{mine['id']}/document"
        theirpath=f"/api/invoices/{theirs['id']}/document"
        hiddenpath=f"/api/invoices/{hidden['id']}/document"
        self.assertEqual(self.c.get(theirpath,headers=accountant).status_code,200)
        self.assertEqual(self.c.get(hiddenpath,headers=accountant).status_code,404)
        self.assertEqual(self.c.post(route,headers=reader,json=[payload(mine)]).status_code,403)
        self.assertEqual(self.c.post(route,headers=other,json=[payload(mine)]).status_code,404)
        self.assertEqual(self.c.post(route,headers=accountant,json=[payload(hidden)]).status_code,404)
        self.assertEqual(self.c.post(route,headers=accountant,json=[payload(mine),payload(theirs),payload(hidden)]).status_code,404)
        self.assertEqual(self.c.get(ownpath,headers=accountant).content,b'%PDF-delete-mine')
        self.assertEqual(self.c.get(theirpath,headers=accountant).content,b'%PDF-delete-theirs')
        self.assertEqual(self.c.post(route,headers=accountant,json=[{**payload(mine),'revision':mine['revision']+1}]).status_code,409)
        result=self.c.post(route,headers=accountant,json=[payload(mine),payload(theirs)])
        self.assertEqual(result.status_code,200,result.text)
        self.assertEqual(result.json(),{'deleted':2})
        self.assertEqual(self.c.get(ownpath,headers=self.a).status_code,404)
        self.assertEqual(self.c.get(theirpath,headers=self.a).status_code,404)
        self.assertEqual(self.c.get(hiddenpath,headers=self.a).content,b'%PDF-delete-hidden')
        self.assertEqual(self.c.post(route,headers=self.a,json=[payload(hidden)]).status_code,200)
        self.assertEqual(self.c.get(hiddenpath,headers=self.a).status_code,404)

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
        r=self.c.put(path,headers=self.headers['accountant'],json={'data':D,'revision':0,'confirm':True,'acknowledge':True});self.assertEqual(r.status_code,403,r.text)
        r=self.c.put(path,headers=self.a,json={'data':D,'revision':0,'confirm':True,'acknowledge':True});self.assertEqual(r.status_code,200,r.text)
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
        r=self.c.get('/api/invoices-xlsx',headers=self.headers['other']);self.assertEqual(r.status_code,403)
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

    def test_z_parallel_ocr(self):
        from copy import deepcopy
        from threading import Barrier, Lock
        from time import monotonic, sleep
        from types import SimpleNamespace
        import base64, json

        originals = [b"%PDF-parallel-ocr-a", b"%PDF-parallel-ocr-b"]
        expected = {}
        for n, original in enumerate(originals):
            d = deepcopy(D)
            d.update(vrsta_dokumenta="racun",stevilka_racuna=f"PARALLEL-{n}",
                     ocr_polja={"datum_zapadlosti":{"zaupanje":"nizko","stran":2,"izvor":"Rok placila"}})
            expected[original] = d
        files = [("files",(f"parallel-{n}.pdf",original,"application/pdf"))
                 for n,original in enumerate(originals)]
        before = self.c.get("/api/subscription",headers=self.a).json()["used"]
        r = self.c.post("/api/invoices",headers=self.a,data={"client_id":self.cid,"defer_ocr":"true"},files=files)
        self.assertEqual(r.status_code,200,r.text)
        rows = r.json()
        self.assertTrue(all(row["status"]=="ocr_caka" for row in rows),rows)
        barrier,lock,requests = Barrier(2),Lock(),[]

        def complete(**kwargs):
            block = kwargs["messages"][0]["content"][0]
            original = base64.b64decode(block["source"]["data"])
            with lock:
                requests.append((original,kwargs["model"],kwargs["max_tokens"],
                                 kwargs["messages"][0]["content"][1]["text"]))
            # Both calls must be in flight at once: the old single worker
            # could never pass this barrier. No external API or credits used.
            barrier.wait(timeout=8)
            return SimpleNamespace(content=[SimpleNamespace(type="text",text=json.dumps(expected[original]))],
                                   usage=SimpleNamespace(input_tokens=100,output_tokens=200))

        with patch.object(main,"_ai_client",SimpleNamespace(messages=SimpleNamespace(create=complete))), \
                patch.dict(os.environ,OCR_WORKERS="2"):
            main.start_ocr_worker()
            try:
                end = monotonic()+12
                while monotonic()<end:
                    with main.SessionLocal() as s:
                        current = [s.get(main.Invoice,row["id"]).status for row in rows]
                    if all(status in ("pregled","ocr_napaka") for status in current):
                        break
                    sleep(.03)
                self.assertEqual(current,["pregled","pregled"])
            finally:
                main.stop_ocr_worker()
                for worker in main._queue_threads:
                    worker.join(timeout=10)
        self.assertFalse(any(worker.is_alive() for worker in main._queue_threads))
        self.assertCountEqual([request[0] for request in requests],originals)
        for original, model, tokens, prompt in requests:
            self.assertEqual(model,main.MODEL)
            self.assertEqual(tokens,6000)
            self.assertIn(main.PROMPT,prompt)
            self.assertIn(main.documents.CLASSIFICATION_PROMPT,prompt)
        with main.SessionLocal() as s:
            for row, original in zip(rows,originals):
                i = s.get(main.Invoice,row["id"])
                self.assertEqual(i.file,original)
                self.assertEqual(i.data,main.normalize(deepcopy(expected[original])))
                self.assertIn("Nizko zaupanje AI · preveri datum_zapadlosti",i.warnings)
                self.assertIsNone(i.ocr_lease)
                key = f"{i.id}-{i.created}-{i.ocr_job}"
                attempt = s.query(main.billing.Attempt).filter_by(org=i.org_id,document=key).one()
                self.assertEqual((attempt.state,attempt.inputs,attempt.outputs),("used",100,200))
        self.assertEqual(self.c.get("/api/subscription",headers=self.a).json()["used"],before+2)

    def test_z_queue_memory_budget(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Event
        from copy import deepcopy
        originals = [b"%PDF-memory-first",b"%PDF-memory-second"]
        files = [("files",(f"memory-{n}.pdf",original,"application/pdf")) for n,original in enumerate(originals)]
        r = self.c.post("/api/invoices",headers=self.a,data={"client_id":self.cid,"defer_ocr":"true"},files=files)
        self.assertEqual(r.status_code,200,r.text)
        ids = [row["id"] for row in r.json()]
        started,release = Event(),Event()

        def extract(original,mime):
            if original==originals[0]:
                started.set()
                if not release.wait(8):
                    raise RuntimeError("test timed out")
            return deepcopy(D)

        # Simulate oversized files with a tiny budget to avoid huge test blobs.
        with patch.object(main,"OCR_PARALLEL_BYTES",20),patch.object(main,"extract",side_effect=extract) as ai:
            with ThreadPoolExecutor(max_workers=1) as pool:
                future = pool.submit(main.process_queued_invoice)
                try:
                    self.assertTrue(started.wait(5))
                    self.assertFalse(main.process_queued_invoice())
                    with main.SessionLocal() as s:
                        self.assertEqual(s.get(main.Invoice,ids[1]).status,"ocr_caka")
                finally:
                    release.set()
                self.assertTrue(future.result(timeout=10))
            self.assertTrue(main.process_queued_invoice())
            self.assertEqual(ai.call_count,2)
        with main.SessionLocal() as s:
            self.assertEqual([s.get(main.Invoice,iid).status for iid in ids],["pregled","pregled"])
        self.assertEqual(main._queue_active,{})

    def test_zz_portal_isolation(self):
        from copy import deepcopy
        r=self.c.post("/api/employees",headers=self.a,json={"email":"portal@example.test","password":"Strong-test-123","role":"stranka","clients":[self.cid],"shared_access":False})
        self.assertEqual(r.status_code,200,r.text)
        login=self.c.post("/api/auth/login",json={"email":"portal@example.test","password":"Strong-test-123"})
        login=self.c.post("/api/auth/change-initial-password",json={"challenge":login.json()["challenge"],"password":"Changed-test-123"})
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
                conn.execute(text("SELECT set_config('racun.org','1',true)"))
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

if __name__=='__main__':unittest.main()
