"""Company-scoped document exchange; originals are downloaded, never executed or sent to AI."""
import hashlib,io,os,re,zipfile,unicodedata
from datetime import datetime
from pathlib import PurePath
from urllib.parse import quote
from fastapi import Depends,File,Form,HTTPException,UploadFile
from fastapi.responses import Response
from pydantic import BaseModel,Field
from sqlalchemy import func
from sqlalchemy.orm import defer

MAX_FILE=50*1024*1024
MAX_BATCH=100*1024*1024
MAX_STORAGE=int(os.getenv("CLIENT_DOCUMENT_STORAGE_MB","256"))*1024*1024
EXTENSIONS={".pdf",".jpg",".jpeg",".png",".webp",".heic",".heif",".tif",".tiff",".xml",".csv",".txt",".xlsx",".xls",".docx",".doc",".ods",".odt"}

def clean_name(value,limit):
    value=unicodedata.normalize("NFC",str(value or "")).strip()
    if not value or len(value)>limit or value in (".","..") or any(c in value for c in "/\\:") or any(unicodedata.category(c).startswith("C") for c in value) or value.endswith(("."," ")):
        raise HTTPException(400,"Neveljavno ime datoteke ali mape.")
    return value

def attachment(name):
    return {"Content-Disposition":"attachment; filename*=UTF-8''"+quote(name,safe=""),"X-Content-Type-Options":"nosniff","Cache-Control":"no-store, private","Content-Security-Policy":"sandbox; default-src 'none'"}

class FolderIn(BaseModel):
    name:str=Field(min_length=1,max_length=120)
    parent_id:int|None=None

class Ids(BaseModel):
    ids:list[int]=Field(min_length=1,max_length=100)

def register_document_routes(app,db,auth,Company,Folder,Doc,Audit,can_client,portal_company,shared,allowed_ids,write_lock):
    def company(s,u,cid):
        if u.role=="stranka":
            c=portal_company(s,u)
            if cid!=c.id: raise HTTPException(404,"Podjetje ne obstaja.")
            return c
        return can_client(s,u,cid)
    def folder(s,cid,fid):
        if fid is None:return None
        f=s.query(Folder).filter_by(id=fid,client_id=cid).first()
        if not f:raise HTTPException(404,"Mapa ne obstaja.")
        return f
    def doc(s,cid,did,metadata=False):
        q=s.query(Doc).filter_by(id=did,client_id=cid)
        if metadata:q=q.options(defer(Doc.blob))
        d=q.first()
        if not d:raise HTTPException(404,"Dokument ne obstaja.")
        return d
    def log(s,u,cid,action,details):
        s.add(Audit(user_id=u.id,client_id=cid,action=action,details=details))
    def row(d):
        return {"id":d.id,"filename":d.filename,"size":d.size,"created":d.created.isoformat()+"Z","transferred":d.transferred_at is not None}
    def editable(u):
        if u.role not in ("admin","racunovodja","zaposleni","stranka"):raise HTTPException(403,"Nimaš pravic za oddajo.")
    def accountant(u):
        if u.role not in ("admin","racunovodja"):raise HTTPException(403,"Samo računovodja lahko označi prenos.")
    def selected(s,cid,ids):
        if len(set(ids))!=len(ids):raise HTTPException(400,"Podvojen izbor.")
        return [doc(s,cid,x,True) for x in ids]

    @app.get("/api/document-workspace")
    def workspace(u=Depends(auth),s=Depends(db)):
        if u.role=="stranka":
            cs=[portal_company(s,u)]
        else:
            q=s.query(Company)
            if not shared(u):q=q.filter(Company.id.in_(allowed_ids(s,u)))
            cs=q.order_by(Company.name).all()
        return {"companies":[{"id":c.id,"name":c.name} for c in cs],"portal":u.role=="stranka","can_upload":u.role in ("admin","racunovodja","zaposleni","stranka"),"can_mark":u.role in ("admin","racunovodja")}

    @app.get("/api/document-workspace/{cid}")
    def browse(cid:int,folder_id:int|None=None,after:int=0,u=Depends(auth),s=Depends(db)):
        c=company(s,u,cid);f=folder(s,cid,folder_id)
        trail=[];seen=set()
        while f:
            if f.id in seen or len(trail)>=20:raise HTTPException(409,"Neveljavna struktura map.")
            seen.add(f.id);trail.insert(0,{"id":f.id,"name":f.name})
            f=folder(s,cid,f.parent_id)
        folders=s.query(Folder).filter_by(client_id=cid,parent_id=folder_id).order_by(Folder.name,Folder.id).limit(501).all()
        if len(folders)>500:raise HTTPException(409,"Preveč map.")
        docs=s.query(Doc).options(defer(Doc.blob)).filter(Doc.client_id==cid,Doc.folder_id==folder_id,Doc.id>max(0,after)).order_by(Doc.id).limit(201).all()
        return {"company":c.name,"trail":trail,"folders":[{"id":x.id,"name":x.name} for x in folders],"documents":[row(x) for x in docs[:200]],"next":docs[199].id if len(docs)>200 else None}

    @app.post("/api/document-workspace/{cid}/folders")
    def create_folder(cid:int,b:FolderIn,u=Depends(auth),s=Depends(db)):
        editable(u);write_lock(s);company(s,u,cid);f=folder(s,cid,b.parent_id)
        depth=0
        while f:
            depth+=1
            if depth>=20:raise HTTPException(400,"Največ 20 ravni map.")
            f=folder(s,cid,f.parent_id)
        name=clean_name(b.name,120)
        if s.query(Folder.id).filter_by(client_id=cid,parent_id=b.parent_id).count()>=500:raise HTTPException(409,"Največ 500 podmap.")
        if s.query(Folder.id).filter(Folder.client_id==cid,Folder.parent_id==b.parent_id,func.lower(Folder.name)==name.lower()).first():raise HTTPException(409,"Mapa že obstaja.")
        f=Folder(client_id=cid,parent_id=b.parent_id,name=name,created_by=u.id)
        s.add(f);s.flush();log(s,u,cid,"mapa_ustvarjena",{"folder_id":f.id});s.commit()
        return {"id":f.id,"name":f.name}

    @app.post("/api/document-workspace/{cid}/upload")
    def upload(cid:int,files:list[UploadFile]=File(...),folder_id:int|None=Form(None),u=Depends(auth),s=Depends(db)):
        editable(u);company(s,u,cid);folder(s,cid,folder_id)
        if not 1<=len(files)<=10:raise HTTPException(400,"Izberi od 1 do 10 dokumentov.")
        # Read each file once; cap memory and prevent a partial over-quota batch.
        prepared=[];total=0
        for f in files:
            name=clean_name(f.filename,240);ext=PurePath(name).suffix.lower()
            if ext not in EXTENSIONS:raise HTTPException(400,"Nepodprta vrsta dokumenta: "+name)
            data=f.file.read(MAX_FILE+1)
            if not data or len(data)>MAX_FILE:raise HTTPException(400,"Dokument je prazen ali večji od 50 MB.")
            total+=len(data)
            if total>MAX_BATCH:raise HTTPException(400,"Oddaja je večja od 100 MB.")
            if ext==".pdf" and not data.startswith(b"%PDF-"):raise HTTPException(400,"Datoteka ni veljaven PDF po podpisu.")
            prepared.append((name,data,hashlib.sha256(data).hexdigest()))
        write_lock(s);s.refresh(u);editable(u)
        if not u.active:raise HTTPException(403,"Račun ni aktiven.")
        company(s,u,cid);folder(s,cid,folder_id)
        used=s.query(func.coalesce(func.sum(Doc.size),0)).scalar()
        results=[]
        for name,data,sha in prepared:
            old=s.query(Doc.id).filter_by(client_id=cid,folder_id=folder_id,sha=sha).first()
            if old:
                results.append({"filename":name,"error":"Isti dokument je že v tej mapi."});continue
            if used+len(data)>MAX_STORAGE:raise HTTPException(413,"Prostor za dokumente je zapolnjen. Obrni se na računovodski servis.")
            d=Doc(client_id=cid,folder_id=folder_id,user_id=u.id,filename=name,blob=data,size=len(data),sha=sha)
            s.add(d);s.flush();used+=len(data);log(s,u,cid,"dokument_oddan",{"document_id":d.id,"folder_id":folder_id});results.append(row(d))
        s.commit()
        return results

    @app.get("/api/document-workspace/{cid}/files/{did}")
    def download(cid:int,did:int,u=Depends(auth),s=Depends(db)):
        company(s,u,cid);d=doc(s,cid,did)
        return Response(d.blob,media_type="application/octet-stream",headers=attachment(d.filename))

    @app.post("/api/document-workspace/{cid}/zip")
    def download_zip(cid:int,b:Ids,u=Depends(auth),s=Depends(db)):
        company(s,u,cid);docs=selected(s,cid,b.ids)
        if sum(d.size for d in docs)>MAX_BATCH:raise HTTPException(400,"Paket je večji od 100 MB. Izberi manj datotek.")
        out=io.BytesIO()
        with zipfile.ZipFile(out,"w",compression=zipfile.ZIP_STORED) as z:
            seen=set()
            for d in docs:
                name=d.filename
                if name.casefold() in seen:name=str(d.id)+"_"+name
                while name.casefold() in seen:name="_"+name
                seen.add(name.casefold())
                z.writestr(name,d.blob)
                s.expire(d,["blob"])
        return Response(out.getvalue(),media_type="application/zip",headers=attachment("dokumenti.zip"))

    @app.post("/api/document-workspace/{cid}/mark")
    def mark(cid:int,b:Ids,u=Depends(auth),s=Depends(db)):
        accountant(u);write_lock(s);company(s,u,cid);docs=selected(s,cid,b.ids);n=0
        for d in docs:
            if d.transferred_at is None:
                d.transferred_at=datetime.utcnow();d.transferred_by=u.id;n+=1
                log(s,u,cid,"rocno_preneseno_v_minimax",{"document_id":d.id})
        s.commit()
        return {"marked":n}
