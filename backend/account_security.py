"""Encrypt authenticator seeds and hash single-use recovery codes."""
import hashlib
import hmac
import secrets
from base64 import urlsafe_b64encode

from cryptography.fernet import Fernet
import pyotp


def _key(secret, purpose):
    return hmac.digest(secret.encode(), purpose, "sha256")


def encrypt(seed, secret):
    return Fernet(urlsafe_b64encode(_key(secret, b"racun-ai totp encryption"))).encrypt(seed.encode()).decode()


def decrypt(value, secret):
    return Fernet(urlsafe_b64encode(_key(secret, b"racun-ai totp encryption"))).decrypt(value.encode()).decode()


def recovery_hash(code, secret):
    return hmac.new(_key(secret, b"racun-ai recovery"), code.strip().upper().encode(), hashlib.sha256).hexdigest()


def new_recovery_codes():
    return [secrets.token_hex(8).upper() for _ in range(10)]


def counter_for(seed, code, now, last_counter):
    if len(code) != 6 or not code.isascii() or not code.isdigit():
        return None
    otp = pyotp.TOTP(seed)
    current = int(now // otp.interval)
    for counter in (current, current - 1, current + 1):
        if counter > last_counter and hmac.compare_digest(otp.generate_otp(counter), code):
            return counter
    return None
