"""Local integration tests with fake AI/Minimax; never write to real accounting data."""
import os, sys, tempfile, types, unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
_tmp=tempfile.TemporaryDirectory()
os.environ.update(JWT_SECRET='local-test-secret-only-not-for-production',DATABASE_URL='sqlite:///'+_tmp.name+'/test.db',INVITE_CODE='test-invite',ADMIN_EMAIL='admin@example.test',MINIMAX_CLIENT_ID='test',MINIMAX_CLIENT_SECRET='test',MINIMAX_USERNAME='test',MINIMAX_PASSWORD='test')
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
    def verify_organisation(self,expected_tax):return {'id':'42','name':'Kupec'}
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

    def test_profile_preferences_are_personal(self):
        target = self.headers['reader']
        url = '/api/me/preferences'
        self.assertEqual(self.c.put(url,headers=target,json={'accent':'red'}).status_code,422)
        self.assertEqual(self.c.put(url,headers=target,json={'role':'admin'}).status_code,422)
        r=self.c.put(url,headers=target,json={'theme':'dark','density':'compact'})
        self.assertEqual(r.json()['preferences'],{'theme':'dark','density':'compact','accent':'petrol'})
        self.c.put(url,headers=target,json={'accent':'plum'}).raise_for_status()
        self.assertEqual(self.c.get('/api/workspace',headers=target).json()['profile']['preferences'],{'theme':'dark','density':'compact','accent':'plum'})
        self.assertEqual(self.c.get('/api/me',headers=self.a).json()['preferences'],{'theme':'light','density':'comfortable','accent':'petrol'})

    def test_routing_matches_and_fails_closed(self):
        import copy
        a=self.a; outsider=self.headers['other']
        company=self.c.post('/api/clients',headers=a,json={'name':'Testni prejemnik','tax':'91827361','minimax_org':'43'}).json()
        d=copy.deepcopy(D); d['kupec']['davcna_stevilka']='SI91827361';d['dobavitelj']['davcna_stevilka']='12345679'
        def upload(doc, name, headers):
            with patch.object(main,'extract',return_value=copy.deepcopy(doc)):
                return self.c.post('/api/invoices',headers=headers,files={'files':(name,b'%PDF-'+name.encode(),'application/pdf')}).json()[0]
        matched=upload(d,'auto-routing.pdf',a)
        self.assertEqual(matched['client_id'],company['id'])
        self.assertEqual(matched['routing']['status'],'automatic')
        self.assertEqual(matched['vrsta'],'prejeti')
        isolated=upload(d,'unauthorized-routing.pdf',outsider)
        self.assertEqual(isolated['routing']['status'],'unmatched')
        self.assertIsNone(isolated['routing']['company_name'])
        other=self.c.post('/api/clients',headers=a,json={'name':'Testni dobavitelj','tax':'12345679','minimax_org':'44'}).json()
        ambiguous=upload(d,'ambiguous-routing.pdf',a)
        self.assertIsNone(ambiguous['client_id'])
        self.assertEqual(ambiguous['routing']['status'],'ambiguous')
        destination=f"/api/invoices/{matched['id']}/assign"
        self.assertEqual(self.c.post(destination,headers=outsider,json={'client_id':other['id'],'revision':matched['revision']}).status_code,403)
        self.assertEqual(self.c.post(destination,headers=a,json={'client_id':other['id'],'revision':matched['revision']+1}).status_code,409)
        override=self.c.post(destination,headers=a,json={'client_id':other['id'],'revision':matched['revision']}).json()
        self.assertEqual(override['routing']['status'],'manual')
        self.assertEqual(override['vrsta'],'izdani')

    def test_export_photo_stays_xml_compatible(self):
        import io, zipfile, copy
        from PIL import Image
        import eslog
        photo=io.BytesIO()
        Image.new("RGBA",(24,32),"#556677").save(photo,format="PNG")
        with patch.object(main,'extract',return_value=copy.deepcopy(D)):
            invoice=self.c.post('/api/invoices',headers=self.a,files={'files':('test-fotografija.png',photo.getvalue(),'image/png')},data={'client_id':self.cid}).json()[0]
        response=self.c.get(f"/api/invoices/{invoice['id']}/export",headers=self.a)
        self.assertEqual(response.status_code,200)
        with zipfile.ZipFile(io.BytesIO(response.content)) as bundle:
            self.assertEqual(set(bundle.namelist()),{'test-fotografija.pdf','test-fotografija.xml'})
            self.assertTrue(bundle.read('test-fotografija.pdf').startswith(b'%PDF'))
            self.assertEqual(bundle.read('test-fotografija.xml'),eslog.build_xml(invoice['data']))

    def test_inbox_transport_with_unchanged_xml_and_no_booking(self):
        import base64, copy
        import eslog, minimax
        from unittest.mock import Mock
        doc=copy.deepcopy(D);doc['stevilka_racuna']='INBOX-999'
        original=b'%PDF-inbox-unchanged'
        with patch.object(main,'extract',return_value=doc):
            invoice=self.c.post('/api/invoices',headers=self.a,files={'files':('test-inbox.pdf',original,'application/pdf')},data={'client_id':self.cid}).json()[0]
        path=f"/api/invoices/{invoice['id']}"
        cli=minimax.Client(org_id="42")
        create_result=Mock(headers={'Location':'https://minimax.test/si/api/orgs/42/inbox/887'})
        organization=Mock()
        organization.json.return_value={'OrganisationId':42,'TaxNumber':'87654321','Title':'Kupec','Status':'V'}
        cli.request=Mock(side_effect=lambda method,*args,**kwargs: organization if method=='GET' else create_result)
        cli.find_customer=lambda **kwargs: {'match':'tax','customer':{'CustomerId':12},'kandidati':[]}
        cli.find_duplicate=lambda *args: False
        cli.status=lambda: {'organizacije':[{'id':'42','ime':'Testni Minimax'}]}
        with patch.object(main,'_minimax_client',return_value=cli), patch.dict(os.environ,{'MINIMAX_INBOX_XML_ENABLED':'1'}):
            preview=self.c.post(path+'/minimax/preview',headers=self.a).json()
            self.assertEqual(preview['transport'],'inbox')
            self.assertEqual(preview['organization'],{'id':'42','name':'Kupec'})
            self.assertEqual(self.c.post(path+'/minimax',headers=self.a,json={'revision':0}).status_code,400)
            confirmed=self.c.put(path,headers=self.a,json={'data':invoice['data'],'revision':0,'confirm':True,'acknowledge':True}).json()
            r=self.c.post(path+'/minimax',headers=self.a,json={'revision':confirmed['revision']})
            self.assertEqual(r.status_code,200,r.text)
            self.assertEqual(r.json()['minimax_id'],887)
            self.assertEqual(r.json()['transport'],'inbox')
            self.assertEqual(self.c.post(path+'/minimax',headers=self.a,json={'revision':confirmed['revision']+1}).status_code,409)
        self.assertIn(('GET','orgs/42'),[c.args for c in cli.request.call_args_list])
        post_calls=[c for c in cli.request.call_args_list if c.args[0]=='POST']
        self.assertEqual(len(post_calls),1)
        args,kwargs=post_calls[0]
        self.assertEqual(args,('POST','orgs/42/inbox'))
        self.assertEqual(kwargs['json']['InboxType'],'PR')
        self.assertNotIn('StatusOfReceivedInvoice',kwargs['json'])
        pdf,xml=kwargs['json']['Attachments']
        self.assertEqual(base64.b64decode(pdf['AttachmentData']),original)
        self.assertEqual(base64.b64decode(xml['AttachmentData']),eslog.build_xml(confirmed['data']))

    def test_minimax_cannot_send_to_mismapped_organisation(self):
        import copy, minimax
        from unittest.mock import Mock
        doc=copy.deepcopy(D);doc['stevilka_racuna']='BLOCK-WRONG-ORG'
        with patch.object(main,'extract',return_value=doc):
            invoice=self.c.post('/api/invoices',headers=self.a,files={'files':('wrong-org.pdf',b'%PDF-wrong-org','application/pdf')},data={'client_id':self.cid}).json()[0]
        path=f"/api/invoices/{invoice['id']}"
        confirmed=self.c.put(path,headers=self.a,json={'data':invoice['data'],'revision':0,'confirm':True,'acknowledge':True}).json()
        cli=minimax.Client(org_id="42")
        response=Mock()
        response.json.return_value={'OrganisationId':42,'TaxNumber':'91827361','Title':'Druga družba','Status':'V'}
        cli.request=Mock(return_value=response)
        with patch.object(main,'_minimax_client',return_value=cli):
            refused=self.c.post(path+'/minimax',headers=self.a,json={'revision':confirmed['revision']})
        self.assertEqual(refused.status_code,409)
        cli.request.assert_called_once_with('GET','orgs/42')

if __name__=='__main__':unittest.main()
