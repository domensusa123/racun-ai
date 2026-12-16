"""Read flat archives without extracting any path on the host."""
import re
import stat
import zipfile
from tempfile import SpooledTemporaryFile
from fastapi import HTTPException, UploadFile


def unpack(source,stack,limit,max_file,sniff):
    invalid=HTTPException(400,"Neveljaven ZIP. Uporabi samo podprte datoteke brez podmap.")
    source.seek(0,2)
    if source.tell()>max_file:
        raise HTTPException(413,"Arhiv je prevelik.")
    source.seek(0)
    try:
        with zipfile.ZipFile(source) as z:
            if not 1<=len(z.filelist)<=limit:
                raise invalid
            remaining=100*1024*1024
            files=[]
            names=set()
            for item in z.infolist():
                name=item.orig_filename
                if (re.search(r"[/\\:\x00-\x1f]",name) or name in (".","..") or len(name)>200
                    or name.casefold() in names or stat.S_ISLNK(item.external_attr>>16)
                    or item.compress_type not in (0,8) or item.flag_bits&1
                    or item.file_size>min(max_file,remaining,100*item.compress_size)):
                    raise invalid
                names.add(name.casefold())
                target=stack.enter_context(SpooledTemporaryFile(max_size=512*1024))
                with z.open(item) as stream:
                    while chunk:=stream.read(65536):
                        remaining-=len(chunk)
                        if remaining<0 or target.tell()+len(chunk)>max_file:
                            raise invalid
                        target.write(chunk)
                target.seek(0)
                if not sniff(target.read(32)):
                    raise invalid
                target.seek(0)
                files.append(UploadFile(target,filename=name))
            return files
    except (OSError,ValueError,RuntimeError,zipfile.BadZipFile,EOFError):
        raise invalid from None
