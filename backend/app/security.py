import hashlib
import hmac
import secrets


# The scrypt work factor. The tests lower it to stay fast.
SCRYPT_N = 2**14


def _digest(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, n=SCRYPT_N, r=8, p=1)


def hash_password(password: str) -> str:
    """Return "salt$hash" (both hex), using scrypt."""
    salt = secrets.token_bytes(16)
    return f"{salt.hex()}${_digest(password, salt).hex()}"


def verify_password(password: str, stored: str) -> bool:
    salt, _, expected = stored.partition("$")
    return hmac.compare_digest(_digest(password, bytes.fromhex(salt)).hex(), expected)
