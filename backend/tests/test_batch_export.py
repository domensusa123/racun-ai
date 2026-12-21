"""Regression coverage for mixed document downloads and restricted selections."""
import io
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

from fastapi.testclient import TestClient



class BatchExportTest(unittest.TestCase):
    @unittest.skipUnless(__name__ == "__main__", "Run in an isolated application process")
    def test_combines_pdf_and_invoice_without_disclosing_other_documents(self):
        pdf = b"%PDF-1.4\n"
        with main.SessionLocal() as session:
            admin = main.User(email="batch-export-admin@example.test", role="admin")
            employee = main.User(email="batch-export-employee@example.test", role="pregledovalec")
            session.add_all([admin, employee])
            session.flush()
            ids = []
            for kind in ("racun", "dokument"):
                document = main.Invoice(
                    user_id=admin.id, filename="primer.pdf", mime="application/pdf",
                    file=pdf, data={"vrsta_dokumenta": kind}, status="pregled",
                )
                session.add(document)
                session.flush()
                ids.append(document.id)
            admin_id, employee_id = admin.id, employee.id
            headers = {"Authorization": "Bearer " + main.token(admin)["token"]}
            restricted = {"Authorization": "Bearer " + main.token(employee)["token"]}
            session.commit()
        try:
            api = TestClient(main.app)
            response = api.post("/api/invoices/export-batch", json={"ids": ids}, headers=headers)
            self.assertEqual(response.status_code, 200)
            single = api.get(f"/api/invoices/{ids[0]}/export?include_json=false", headers=headers)
            self.assertEqual(single.status_code, 200)
            with ZipFile(io.BytesIO(response.content)) as batch, ZipFile(io.BytesIO(single.content)) as individual:
                self.assertEqual(batch.namelist(), [f"{ids[0]}_primer.pdf", f"{ids[0]}_primer.xml", f"{ids[1]}_primer.pdf"])
                self.assertEqual(batch.read(f"{ids[0]}_primer.pdf"), pdf)
                self.assertEqual(batch.read(f"{ids[0]}_primer.xml"), individual.read("primer.xml"))
                from xml.etree import ElementTree
                root = ElementTree.fromstring(individual.read("primer.xml"))
                self.assertEqual(root.tag, "{urn:eslog:2.00}Invoice")
                self.assertIsNotNone(root.find("{urn:eslog:2.00}M_INVOIC"))
            with main.SessionLocal() as session:
                session.get(main.Invoice,ids[0]).status = "obdelava"
                session.commit()
            partial = api.post("/api/invoices/export-batch", json={"ids": ids}, headers=headers)
            self.assertEqual(partial.headers["X-Exported-Documents"], "1")
            with ZipFile(io.BytesIO(partial.content)) as batch:
                self.assertEqual(batch.namelist(), [f"{ids[1]}_primer.pdf","opozorila.txt"])
                self.assertIn(f"Dokument #{ids[0]}",batch.read("opozorila.txt").decode())
            denied = api.post("/api/invoices/export-batch", json={"ids": ids}, headers=restricted)
            self.assertEqual(denied.status_code, 404)
            # Native attachment download: no login token in the URL or attachment contents.
            ticket_response=api.post("/api/downloads/ticket",json={"ids":ids},headers=headers)
            self.assertEqual(ticket_response.status_code,200,ticket_response.text)
            ticket=ticket_response.json()["ticket"]
            native=api.post("/api/downloads/file",data={"ticket":ticket})
            self.assertEqual(native.status_code,200,native.text)
            self.assertEqual(native.headers["Content-Disposition"],'attachment; filename="izbrani_dokumenti.zip"')
            self.assertEqual(native.headers["X-Exported-Documents"],"1")
            self.assertEqual(native.headers["Cache-Control"],"no-store, private")
            with ZipFile(io.BytesIO(native.content)) as batch:
                self.assertEqual(batch.namelist(),[f"{ids[1]}_primer.pdf","opozorila.txt"])
            self.assertEqual(api.post("/api/downloads/ticket",json={"ids":ids},headers=restricted).status_code,404)
            self.assertEqual(api.get("/api/me",headers={"Authorization":"Bearer "+ticket}).status_code,401)
            self.assertEqual(api.post("/api/downloads/file",data={"ticket":headers["Authorization"].split()[1]}).status_code,401)
            self.assertEqual(api.post("/api/downloads/file",data={"ticket":ticket+"tampered"}).status_code,401)
            single_ticket=api.post("/api/downloads/ticket",json={"ids":[ids[1]],"single":True},headers=headers).json()["ticket"]
            single_native=api.post("/api/downloads/file",data={"ticket":single_ticket})
            self.assertEqual(single_native.headers["Content-Type"],"application/pdf")
            self.assertEqual(single_native.content,pdf)
            with main.SessionLocal() as session:
                session.get(main.User,admin_id).session_version+=1
                session.commit()
            self.assertEqual(api.post("/api/downloads/file",data={"ticket":ticket}).status_code,401)
        finally:
            with main.SessionLocal() as session:
                session.query(main.Invoice).filter(main.Invoice.id.in_(ids)).delete(synchronize_session=False)
                session.query(main.User).filter(main.User.id.in_([admin_id, employee_id])).delete(synchronize_session=False)
                session.commit()

if __name__ == "__main__":
    sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
    import main
    unittest.main()
else:
    class BatchExportIntegrationTest(unittest.TestCase):
        def test_against_isolated_application(self):
            with TemporaryDirectory() as directory:
                env = {**os.environ,"JWT_SECRET":"test-batch-export-only-not-for-production",
                       "DATABASE_URL":f"sqlite:///{directory}/test.db"}
                result = subprocess.run([sys.executable,__file__],env=env,capture_output=True,text=True,timeout=60)
                self.assertEqual(result.returncode,0,result.stdout+result.stderr)
