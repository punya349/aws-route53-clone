"""Password hashing, JWT creation/decoding, and the get_current_user dependency.

Environment variables (with defaults used when unset):
- JWT_SECRET_KEY: secret used to sign tokens (default: "dev-secret-change-me")
- JWT_EXPIRE_MINUTES: token lifetime in minutes (default: "1440", i.e. 24h)
- ENVIRONMENT: "development" (default) or "production" — controls the
  access_token cookie's SameSite/Secure attributes (see COOKIE_SAMESITE /
  COOKIE_SECURE below). Set to "production" when the frontend and backend
  are deployed on different domains (e.g. Vercel + Render), since browsers
  only send SameSite=None cookies cross-site, and SameSite=None requires
  Secure (HTTPS-only).
"""
import os
import warnings
from datetime import datetime, timedelta, timezone

from fastapi import Cookie, Depends, HTTPException, status
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User

_DEV_JWT_SECRET = "dev-secret-change-me"
JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", _DEV_JWT_SECRET)
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "1440"))

if JWT_SECRET_KEY == _DEV_JWT_SECRET:
    warnings.warn(
        "JWT_SECRET_KEY is not set — using an insecure default. "
        "Set a real JWT_SECRET_KEY env var before deploying.",
        stacklevel=1,
    )

ENVIRONMENT = os.getenv("ENVIRONMENT", "development")
# Local dev: frontend and backend share localhost, so SameSite=Lax works
# and Secure=False is required (plain http://). Production: frontend and
# backend are on different domains, so the cookie must be SameSite=None,
# which browsers only honor alongside Secure (HTTPS-only).
COOKIE_SAMESITE = "none" if ENVIRONMENT == "production" else "lax"
COOKIE_SECURE = ENVIRONMENT == "production"

COOKIE_NAME = "access_token"

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    return pwd_context.verify(password, password_hash)


def create_access_token(subject: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=JWT_EXPIRE_MINUTES)
    payload = {"sub": subject, "exp": expire}
    return jwt.encode(payload, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> str:
    payload = jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])
    return payload["sub"]


def get_current_user(
    access_token: str | None = Cookie(default=None),
    db: Session = Depends(get_db),
) -> User:
    not_authenticated = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated"
    )
    if access_token is None:
        raise not_authenticated

    try:
        email = decode_access_token(access_token)
    except JWTError:
        raise not_authenticated

    user = db.query(User).filter(User.email == email).first()
    if user is None:
        raise not_authenticated

    return user
