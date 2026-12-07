"""RFC 6238 TOTP and encrypted secrets."""
import base64, hashlib, hmac, re, secrets, struct, time
from cryptography.fernet import Fernet, InvalidToken

def key(root,label):
    return hmac.new(root.encode(),label,hashlib.sha256).digest()

def cipher(root):
    return Fernet(base64.urlsafe_b64encode(key(root,b"racun-ai/totp/v1")))

def new_secret():
    return base64.b32encode(secrets.token_bytes(20)).decode()

def seal(root,secret):
    return cipher(root).encrypt(secret.encode()).decode()

def unseal(root,value):
    try: return cipher(root).decrypt(value.encode()).decode()
    except (InvalidToken,ValueError,TypeError,AttributeError): return None

def code_at(secret,counter,digits=6):
    digest=hmac.new(base64.b32decode(secret,casefold=True),struct.pack(">Q",counter),hashlib.sha1).digest()
    n=digest[-1]&15
    return str((struct.unpack(">I",digest[n:n+4])[0]&0x7fffffff)%(10**digits)).zfill(digits)

def counter_for(secret,code,last=-1,now=None):
    if not secret or not re.fullmatch(r"[0-9]{6}",str(code or "")): return None
    counter=int((time.time() if now is None else now)//30)
    for step in (counter,counter-1,counter+1):
        if step>=0 and step>last and hmac.compare_digest(code_at(secret,step),code): return step
    return None

def recovery_hash(root,code):
    normalized=re.sub(r"[\s-]","",str(code or "")).upper()
    return hmac.new(key(root,b"racun-ai/recovery/v1"),normalized.encode(),hashlib.sha256).hexdigest()

def recovery_codes(root):
    codes=[]
    for _ in range(10):
        code=secrets.token_hex(10).upper()
        codes.append("-".join(code[i:i+5] for i in range(0,20,5)))
    return codes,[recovery_hash(root,c) for c in codes]
