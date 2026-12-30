# ruff: noqa: B008
"""Staff administration and Google Identity Services."""

import os
import secrets
from uuid import UUID, uuid4

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from google.auth.exceptions import GoogleAuthError
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2.id_token import verify_oauth2_token
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from backend.accounts import PORTALS, digest, throttle

from .replay import Role, allow, issue_session, me, one, rows, transaction

router = APIRouter(prefix="/api/v1")
DB = Depends(transaction, scope="function")


class Payload(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)


class Create(Payload):
    username: str = Field(pattern=r"^[a-zA-Z0-9._-]{3,64}$")
    display_name: str = Field(min_length=1, max_length=100, pattern=r"\S")
    password: str = Field(min_length=12, max_length=128, repr=False, pattern=r"\S")
    role: Role
    email: EmailStr | None = None


class Update(Payload):
    revision: int = Field(ge=1)
    role: Role
    active: bool
    email: EmailStr | None = None


class GoogleSettings(Payload):
    client_id: str = Field(
        pattern=r"^(?:[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com)?$",
        max_length=256,
    )


class Credential(Payload):
    credential: str = Field(min_length=1, max_length=8192, repr=False)
    portal: str | None = None


def admin(user=Depends(me)):
    allow(user, "ADMIN")
    return user


ADMIN = Depends(admin)


def client_id(db):
    return db.scalar(text("SELECT client_id FROM login_settings WHERE singleton")) or ""


def authorize_write(db, user):
    # Serialize administrator changes and re-check permission after waiting.
    db.execute(text("SELECT pg_advisory_xact_lock(3814752)"))
    if not one(
        db,
        """SELECT 1 FROM staff s JOIN membership m ON s.id=m.staff_id
        WHERE s.id=:actor AND s.active AND m.branch_id=:branch AND m.role='ADMIN'""",
        actor=user["id"],
        branch=user["branch_id"],
    ):
        raise HTTPException(403, "Không có quyền quản trị.")


def record(db, user, target, event):
    db.execute(
        text(
            "INSERT INTO access_history(actor,target,event) VALUES(:actor,:target,:event)"
        ),
        {"actor": user["id"], "target": target, "event": event},
    )
    return {"ok": True}


@router.get("/staff")
def listing(user=ADMIN, db=DB):
    return {
        "client_id": client_id(db),
        "self": user["id"],
        "items": rows(
            db,
            """SELECT s.id,s.display_name,s.active,m.role,a.username,a.google_email AS email,a.revision
      FROM staff s JOIN membership m ON m.staff_id=s.id JOIN staff_login a ON a.staff_id=s.id
      WHERE m.branch_id=:branch ORDER BY s.display_name,a.username""",
            branch=user["branch_id"],
        ),
    }


@router.post("/staff", status_code=201)
def create(body: Create, user=ADMIN, db=DB):
    authorize_write(db, user)
    target = uuid4()
    salt = secrets.token_bytes(16)
    data = {
        "id": target,
        "subject": "staff:" + str(target),
        "name": body.display_name.strip(),
        "branch": user["branch_id"],
        "role": body.role,
        "username": body.username.lower(),
        "salt": salt,
        "digest": digest(body.password, salt),
        "email": body.email.lower() if body.email else None,
    }
    db.execute(
        text("INSERT INTO staff(id,subject,display_name) VALUES(:id,:subject,:name)"),
        data,
    )
    db.execute(
        text(
            "INSERT INTO membership(staff_id,branch_id,role,unit) VALUES(:id,:branch,:role,'HC_UNIT')"
        ),
        data,
    )
    try:
        db.execute(
            text(
                "INSERT INTO staff_login(staff_id,username,salt,password_hash,google_email) VALUES(:id,:username,:salt,:digest,:email)"
            ),
            data,
        )
    except IntegrityError:
        raise HTTPException(409, "Tên đăng nhập hoặc email đã được sử dụng.") from None
    return record(db, user, target, "create:" + body.role)


@router.patch("/staff/{target}")
def update(target: UUID, body: Update, user=ADMIN, db=DB):
    authorize_write(db, user)
    data = {
        "id": target,
        "branch": user["branch_id"],
        "role": body.role,
        "active": body.active,
        "email": body.email.lower() if body.email else None,
    }
    old = one(
        db,
        """SELECT s.active,m.role,a.revision,a.google_email FROM staff s JOIN staff_login a ON a.staff_id=s.id
     JOIN membership m ON m.staff_id=s.id WHERE s.id=:id AND m.branch_id=:branch FOR UPDATE""",
        **data,
    )
    if not old:
        raise HTTPException(404, "Không tìm thấy tài khoản.")
    if old.revision != body.revision:
        raise HTTPException(409, "Tài khoản vừa thay đổi. Hãy tải lại trang.")
    if target == user["id"] and (not body.active or body.role != "ADMIN"):
        raise HTTPException(409, "Không thể tự khóa hoặc hạ quyền của bạn.")
    if old.role == "MANAGER" and (not body.active or body.role != "MANAGER"):
        db.execute(
            text("""UPDATE review_task SET status='OPEN',assignee_id=NULL,updated_at=now()
          WHERE assignee_id=:id AND status='CLAIMED'"""),
            data,
        )
    db.execute(text("UPDATE staff SET active=:active WHERE id=:id"), data)
    db.execute(
        text(
            "UPDATE membership SET role=:role WHERE staff_id=:id AND branch_id=:branch"
        ),
        data,
    )
    try:
        db.execute(
            text("""UPDATE staff_login SET revision=revision+1,
          google_sub=CASE WHEN google_email IS DISTINCT FROM CAST(:email AS text) THEN NULL ELSE google_sub END,
          google_email=:email WHERE staff_id=:id"""),
            data,
        )
    except IntegrityError:
        raise HTTPException(409, "Email đã được sử dụng.") from None
    db.execute(text("DELETE FROM web_session WHERE staff_id=:id"), data)
    return record(db, user, target, f"update:{body.role}:{body.active}")


@router.put("/settings/google")
def configure(body: GoogleSettings, user=ADMIN, db=DB):
    authorize_write(db, user)
    db.execute(
        text("""INSERT INTO login_settings VALUES(true,:client)
        ON CONFLICT(singleton) DO UPDATE SET client_id=excluded.client_id"""),
        {"client": body.client_id},
    )
    return record(db, user, None, "google:on" if body.client_id else "google:off")


@router.get("/google/config")
def config(response: Response, db=DB):
    client = client_id(db)
    if not client:
        return {"client_id": ""}
    nonce = secrets.token_urlsafe(32)
    response.set_cookie(
        "google_nonce",
        nonce,
        httponly=True,
        secure=bool(os.getenv("RENDER") or os.getenv("LENDING_CLOUD")),
        samesite="strict",
        max_age=600,
    )
    return {"client_id": client, "nonce": nonce}


@router.post("/google/session")
def google(
    body: Credential,
    response: Response,
    request: Request,
    db=DB,
    google_nonce: str | None = Cookie(None),
    lending_session: UUID | None = Cookie(None),
):
    denied = HTTPException(401, "Không thể đăng nhập bằng tài khoản Google này.")
    client = client_id(db)
    if not client or not google_nonce:
        raise denied
    throttle("google:" + google_nonce, request.client.host if request.client else "")
    try:
        claims = verify_oauth2_token(body.credential, GoogleRequest(), client)
    except (ValueError, GoogleAuthError, TypeError, KeyError):
        raise denied from None
    email = claims.get("email", "").lower()
    subject = claims.get("sub")
    if (
        not subject
        or not email
        or claims.get("email_verified") is not True
        or claims.get("nonce") != google_nonce
        or not (email.endswith("@gmail.com") or claims.get("hd"))
    ):
        raise denied
    account = one(
        db,
        """SELECT s.id AS staff_id,a.google_sub,m.branch_id,m.role FROM staff_login a
        JOIN staff s ON s.id=a.staff_id JOIN membership m ON m.staff_id=s.id
        JOIN branch b ON b.id=m.branch_id WHERE b.code='HC' AND s.active
        AND a.google_email=:email FOR UPDATE""",
        email=email,
    )
    if (
        not account
        or account.google_sub not in (None, subject)
        or (body.portal is not None and body.portal != PORTALS[account.role])
        or client != client_id(db)
    ):
        raise denied
    if not account.google_sub:
        try:
            db.execute(
                text("UPDATE staff_login SET google_sub=:sub WHERE staff_id=:id"),
                {"sub": subject, "id": account.staff_id},
            )
        except IntegrityError:
            raise denied from None
    response.delete_cookie("google_nonce")
    return issue_session(db, response, account, lending_session)
