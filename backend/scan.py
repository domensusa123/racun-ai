"""Generate previews only. No filesystem writes or network calls."""
import io
import re
from PIL import Image, ImageOps, ImageFilter, ImageStat


def photo(data, crop=False):
    with Image.open(io.BytesIO(data),formats=["JPEG","WEBP","PNG"]) as source:
        if source.width*source.height>20000000: raise ValueError("Too many pixels")
        source.draft("RGB",(2200,2200))
        source.thumbnail((2600,2600))
        image=ImageOps.exif_transpose(source).convert("RGB")
    if crop:
        small=image.convert("L")
        small.thumbnail((300,300))
        small=small.filter(ImageFilter.MedianFilter(5))
        w,h=small.size
        corners=[small.getpixel(p) for p in [(0,0),(0,h-1),(w-1,0),(w-1,h-1)]]
        cutoff=max(115,sum(corners)/4+35)
        bright=[(x,y) for y in range(h) for x in range(w) if small.getpixel((x,y))>cutoff]
        if len(bright)>w*h*.22:
            quad=[]
            for a,b in [(-1,-1),(-1,1),(1,1),(1,-1)]:
                x,y=max(bright,key=lambda p:a*p[0]+b*p[1])
                quad.append((max(0,min(w,x+3*a))*image.width/w,max(0,min(h,y+3*b))*image.height/h))
            if all(quad[j][0]-quad[i][0]>.35*image.width for i,j in [(0,3),(1,2)]) and all(
                    quad[j][1]-quad[i][1]>.35*image.height for i,j in [(0,1),(3,2)]):
                width=int((quad[2][0]+quad[3][0]-quad[0][0]-quad[1][0])/2)
                height=int((quad[1][1]+quad[2][1]-quad[0][1]-quad[3][1])/2)
                image=image.transform((width,height),Image.Transform.QUAD,
                    tuple(v for p in quad for v in p),Image.Resampling.BICUBIC)
    if ImageStat.Stat(image.convert("L")).stddev[0]<50:
        image=ImageOps.autocontrast(image,cutoff=.2)
    image=image.filter(ImageFilter.UnsharpMask(radius=1,percent=65,threshold=5))
    buf=io.BytesIO()
    image.save(buf,"JPEG",quality=92)
    return buf.getvalue()


def boundaries(texts):
    pattern=r"(?im)^\s*(?:št\.?\s*računa|račun|invoice|rechnung|fattura|facture)\s*(?:(?:št(?:evilka)?|number|no|nr|numéro)\.?)?\s*[:#-]?\s*([a-z0-9./_-]*\d[a-z0-9./_-]*)"
    previous=None
    starts=[]
    for page,value in enumerate(texts,1):
        m=re.search(pattern,value[:1600])
        if not m: continue
        current=m.group(1).upper()
        if page>1 and previous and current!=previous: starts.append(page)
        previous=current
    return starts


if __name__=="__main__":
    import resource, sys, json
    resource.setrlimit(resource.RLIMIT_AS,(300*1024**2,300*1024**2))
    resource.setrlimit(resource.RLIMIT_CPU,(10,10))
    data=sys.stdin.buffer.read(50*1024**2+1)
    if sys.argv[1]=="pdf":
        from pypdf import PdfReader
        pdf=PdfReader(io.BytesIO(data))
        if pdf.is_encrypted or len(pdf.pages)>150: raise ValueError
        print(json.dumps(boundaries(p.extract_text() for p in pdf.pages)))
    else:
        sys.stdout.buffer.write(photo(data,True))
