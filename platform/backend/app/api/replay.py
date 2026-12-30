"""Shared workflow API for notebook and new AI cases."""

import hashlib
import json
import os
import secrets
from decimal import Decimal
from typing import Literal
from uuid import UUID, uuid4

import duckdb
from fastapi import (
    APIRouter,
    Cookie,
    Depends,
    Header,
    HTTPException,
    Query,
    Request,
    Response,
)
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text

from backend.accounts import PORTALS, digest, throttle
from packages.lending_engine.features.history import STORE

from ..core.database import build_engine

# FastAPI uses declarative parameters for dependency injection.
# ruff: noqa: B008
router = APIRouter(prefix="/api/v1")
Role = Literal["OFFICER", "MANAGER", "EXECUTIVE", "ADMIN"]


# Function scope commits writes before the client can follow a redirect.
def transaction():
    with build_engine().begin() as db:
        yield db


def one(db, sql, **values):
    return db.execute(text(sql), values).mappings().first()


def rows(db, sql, **values):
    return db.execute(text(sql), values).mappings().all()


class Login(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=256, repr=False)
    portal: str | None = Field(default=None, max_length=32)


def session_id(cookie):
    if cookie is None:
        return None
    return UUID(bytes=hashlib.sha256(cookie.bytes).digest()[:16])


@router.post("/session")
def login(
    body: Login,
    response: Response,
    request: Request,
    db=Depends(transaction, scope="function"),
    hc: UUID | None = Cookie(None, alias="lending_session"),
):
    username = body.username.strip().lower()
    throttle(username, request.client.host if request.client else "")
    account = one(
        db,
        """SELECT a.staff_id,a.salt,a.password_hash,m.branch_id,m.role
        FROM staff_login a JOIN staff s ON s.id=a.staff_id JOIN membership m ON m.staff_id=s.id
        JOIN branch b ON b.id=m.branch_id WHERE b.code='HC' AND s.active AND a.username=:username FOR SHARE OF s,m,a""",
        username=username,
    )
    candidate = digest(body.password, account.salt if account else bytes(16))
    if (
        not secrets.compare_digest(
            candidate, account.password_hash if account else bytes(32)
        )
        or not account
        or account.role not in PORTALS
        or (body.portal is not None and body.portal != PORTALS[account.role])
    ):
        raise HTTPException(401, "Đăng nhập không thành công.")
    return issue_session(db, response, account, hc)


def issue_session(db, response, account, hc):
    cookie = uuid4()
    db.execute(
        text("""INSERT INTO web_session(token,staff_id,branch_id)
       VALUES (:token,:staff,:branch)"""),
        {
            "token": session_id(cookie),
            "staff": account.staff_id,
            "branch": account.branch_id,
        },
    )
    db.execute(
        text("DELETE FROM web_session WHERE token=:old OR expires_at<now()"),
        {"old": session_id(hc)},
    )
    response.set_cookie(
        "lending_session",
        str(cookie),
        httponly=True,
        secure=os.getenv("LENDING_CLOUD") == "1" or bool(os.getenv("RENDER")),
        samesite="strict",
        max_age=28800,
    )
    return {"role": account.role}


@router.delete("/session")
def logout(
    response: Response,
    db=Depends(transaction, scope="function"),
    hc: UUID | None = Cookie(None, alias="lending_session"),
):
    db.execute(
        text("DELETE FROM web_session WHERE token=:old"), {"old": session_id(hc)}
    )
    response.delete_cookie("lending_session")
    return {"ok": True}


@router.get("/me")
def me(
    hc: UUID | None = Cookie(None, alias="lending_session"),
    db=Depends(transaction, scope="function"),
):
    user = one(
        db,
        """SELECT s.id,s.subject,s.display_name,m.role,m.branch_id,b.name,m.unit
        FROM web_session w JOIN membership m USING(staff_id,branch_id)
        JOIN staff s ON s.id=w.staff_id JOIN branch b ON b.id=w.branch_id
        WHERE w.token=:token AND s.active AND b.code='HC' AND w.expires_at>now()""",
        token=session_id(hc),
    )
    if not user:
        raise HTTPException(401, "Đăng nhập để xem dữ liệu.")
    return dict(user)


def allow(user, *roles):
    if user["role"] not in roles:
        raise HTTPException(
            403, "Vai trò hiện tại không có quyền thực hiện thao tác này."
        )


COLUMNS = """r.sk_id_curr,c.case_ref,r.source,r.action,r.principal::text,r.proposed::text,r.pd,
           c.state,c.revision,c.updated_at,t.status AS task"""
SOURCE = """ FROM operational_record r JOIN loan_case c ON c.id=r.case_id
 LEFT JOIN review_task t ON t.case_id=c.id AND t.status IN ('OPEN','CLAIMED') """


@router.get("/portfolio")
def portfolio(user=Depends(me), db=Depends(transaction, scope="function")):
    allow(user, "OFFICER", "MANAGER", "EXECUTIVE")
    return dict(
        one(
            db,
            """SELECT count(*) AS total,count(*) FILTER(WHERE state='IN_REVIEW') AS waiting,
        count(*) FILTER(WHERE state='NEEDS_INFO') AS returned,
        count(*) FILTER(WHERE state='APPROVED') AS approved,
        count(*) FILTER(WHERE state='OFFERED') AS offered,
        count(*) FILTER(WHERE state='ACCEPTED') AS accepted
        FROM loan_case WHERE branch_id=:branch""",
            branch=user["branch_id"],
        )
    )


@router.get("/work")
@router.get("/cases")
@router.get("/customers")
def directory(
    q: str = Query("", pattern=r"^[A-Za-z0-9_-]{0,44}$"),
    action: str = "",
    state: str = "",
    cursor: int = Query(0, ge=0, le=2147483647),
    limit: int = Query(20, ge=1, le=100),
    user=Depends(me),
    db=Depends(transaction, scope="function"),
):
    allow(user, "OFFICER", "MANAGER")
    q = q.upper().removeprefix("HC-")
    where = " WHERE c.branch_id=:branch"
    if cursor:
        where += " AND r.sk_id_curr<:cursor"
    if q:
        where += " AND ((r.sk_id_curr>=1000000 AND strpos(upper(c.case_ref),upper(:q))>0) OR r.sk_id_curr=:id OR (r.sk_id_curr<1000000 AND r.sk_id_curr BETWEEN :low AND :high))"
    if action:
        where += " AND r.action=:action"
    if state:
        where += " AND c.state=:state"
    result = rows(
        db,
        "SELECT " + COLUMNS + SOURCE + where + " ORDER BY r.sk_id_curr DESC LIMIT :n",
        branch=user["branch_id"],
        cursor=cursor,
        q=q,
        low=int(q.ljust(6, "0")) if q.isdigit() and len(q) <= 6 else -1,
        high=int(q.ljust(6, "9")) if q.isdigit() and len(q) <= 6 else -1,
        id=int(q) if q.isdigit() and len(q) < 10 else -1,
        action=action,
        state=state,
        n=limit + 1,
    )
    return {
        "items": result[:limit],
        "next": result[limit - 1].sk_id_curr if len(result) > limit else None,
        "unit": "HC_UNIT",
    }


@router.get("/reviews")
def reviews(
    cursor: int = Query(0, ge=0, le=2147483647),
    limit: int = Query(20, ge=1, le=100),
    q: str = Query("", pattern=r"^[A-Za-z0-9_-]{0,44}$"),
    action: str = "",
    user=Depends(me),
    db=Depends(transaction, scope="function"),
):
    allow(user, "MANAGER")
    return directory(q, action, "IN_REVIEW", cursor, limit, user, db)


def estimated_payment(row):
    if row.quoted is not None:
        return row.quoted
    if not row.amount or not row.detail.get("payment_base"):
        return None
    return (
        Decimal(str(row.detail["payment_base"])) * row.amount / Decimal(row.principal)
    ).quantize(Decimal("0.0001"))


def actions(row, user):
    if user["role"] == "OFFICER":
        if row.state in ("READY", "NEEDS_INFO"):
            return ["draft", "propose"]
        if (
            row.state == "APPROVED"
            and row.amount
            and estimated_payment(row)
            and estimated_payment(row) > 0
            and row.detail["term"]
        ):
            return ["present"]
        if row.state == "OFFERED":
            return ["accept", "later", "refuse"]
    elif row.state == "IN_REVIEW":
        if row.task == "OPEN":
            return ["claim"]
        if row.assignee_id == user["id"] and row.maker_id != user["id"]:
            return (["approve"] if row.amount else []) + ["decline", "return"]
    return []


def record(db, user, sk, lock=False):
    allow(user, "OFFICER", "MANAGER")
    if lock:
        one(
            db,
            """SELECT c.id FROM loan_case c JOIN operational_record r ON r.case_id=c.id
            WHERE r.sk_id_curr=:sk AND c.branch_id=:branch FOR UPDATE OF c""",
            sk=sk,
            branch=user["branch_id"],
        )
    row = one(
        db,
        "SELECT "
        + COLUMNS
        + """,r.detail,r.case_id,r.run_id,t.id AS task_id,t.assignee_id,
          p.id AS proposal_id,p.maker_id,p.amount AS submitted,coalesce(dec.amount,p.amount) AS amount,p.reason,qt.payment AS quoted,resp.result AS response,d.payload->>'note' AS note,
          dec.id AS decision_id,o.id AS offer_id,dec.basis,dec.outcome
          """
        + SOURCE
        + """
          LEFT JOIN case_draft d ON d.case_id=c.id
          LEFT JOIN proposal p ON p.id=(d.payload->>'proposal')::uuid
          LEFT JOIN decision dec ON dec.proposal_id=p.id
          LEFT JOIN quote qt ON qt.decision_id=dec.id LEFT JOIN offer o ON o.quote_id=qt.id LEFT JOIN response resp ON resp.offer_id=o.id
          WHERE r.sk_id_curr=:sk AND c.branch_id=:branch""",
        sk=sk,
        branch=user["branch_id"],
    )
    if not row:
        raise HTTPException(404, "Không tìm thấy hồ sơ trong bộ dữ liệu.")
    return row


@router.get("/customers/{sk}")
@router.get("/cases/{sk}")
@router.get("/reviews/{sk}")
@router.get("/runs/{sk}")
@router.get("/cases/{sk}/history")
def detail(sk: int, user=Depends(me), db=Depends(transaction, scope="function")):
    r = record(db, user, sk)
    detail_data = dict(r.detail)
    index = STORE.with_name("applications.duckdb")
    if r.source == "REPLAY" and index.is_file():
        with duckdb.connect(str(index), read_only=True) as catalog:
            profile = catalog.execute(
                "SELECT AMT_INCOME_TOTAL, AMT_GOODS_PRICE FROM applications WHERE SK_ID_CURR=?",
                [sk],
            ).fetchone()
        if profile:
            detail_data.update(income=profile[0], goods=profile[1])
    history = rows(
        db,
        """SELECT actor,before_ref,after_ref,reason,occurred_at FROM audit_event
        WHERE entity='case' AND entity_id=:id ORDER BY occurred_at DESC""",
        id=r.case_id,
    )
    return {
        **r,
        "detail": detail_data,
        "amount": str(r.amount) if r.amount is not None else None,
        "unit": "HC_UNIT",
        "allowed_actions": actions(r, user),
        "payment": estimated_payment(r),
        "history": history,
    }


@router.get("/reports/{kind}")
def report(
    kind: Literal["operations", "profit", "ai", "cohorts", "summary"],
    user=Depends(me),
    db=Depends(transaction, scope="function"),
):
    if kind != "summary":
        allow(user, "MANAGER", "EXECUTIVE")
    if kind in ("operations", "cohorts", "summary"):
        counts = rows(
            db,
            """SELECT 'all' AS split,r.action,count(*) AS n
            FROM operational_record r JOIN loan_case c ON c.id=r.case_id
            WHERE c.branch_id=:branch GROUP BY r.action ORDER BY r.action""",
            branch=user["branch_id"],
        )
    else:
        counts = rows(
            db,
            """SELECT split,action,count(*) AS n FROM replay_record GROUP BY split,action ORDER BY split,action""",
        )
    source = one(db, "SELECT imported_at,reports FROM replay_import")
    if not source:
        raise HTTPException(503, "Chưa nạp dữ liệu.")
    return {
        "counts": counts,
        "imported_at": source.imported_at,
        "unit": "HC_UNIT",
        "reports": {
            k: source.reports[k]
            for k in {
                "ai": ["quality", "metrics", "coverage"],
                "profit": ["profit"],
            }.get(kind, [])
        },
    }


@router.get("/admin/{kind}")
def admin(
    kind: Literal["access", "releases", "health"],
    user=Depends(me),
    db=Depends(transaction, scope="function"),
):
    allow(user, "ADMIN")
    if kind == "access":
        return rows(
            db,
            """SELECT display_name,role,active,unit FROM staff JOIN membership ON staff.id=staff_id
        WHERE branch_id=:branch""",
            branch=user["branch_id"],
        )
    if kind == "releases":
        return rows(
            db,
            "SELECT manifest_uri,digest,status,imported_at,manifest FROM bundle JOIN replay_import ON bundle_id=id",
        )
    return rows(
        db,
        """SELECT (SELECT count(*) FROM replay_record) AS records,
        (SELECT count(*) FROM job WHERE status='FAILED') AS failed,
        (SELECT count(*) FROM outbox WHERE sent_at IS NULL) AS pending,
        (SELECT count(*) FROM audit_event) AS events""",
    )


SERVICING = """
    FROM loan l JOIN offer o ON l.offer_id=o.id
    JOIN quote q ON o.quote_id=q.id JOIN decision d ON d.id=q.decision_id
    JOIN operational_record r ON r.run_id=d.run_id JOIN loan_case c ON r.case_id=c.id
    LEFT JOIN LATERAL (SELECT outstanding,dpd,as_of FROM latest_loan_snapshot
      WHERE loan_id=l.id ORDER BY as_of DESC LIMIT 1) snap ON true
"""


@router.get("/history-summary")
def credit_history(
    q: str = Query("", pattern=r"^[0-9]{0,6}$"),
    overdue: bool = False,
    offset: int = Query(0, ge=0, le=300000),
    user=Depends(me),
):
    """Historical NB01 aggregates by anonymized borrower, not live loan events."""
    allow(user, "MANAGER", "EXECUTIVE", "OFFICER")
    if not STORE.is_file():
        raise HTTPException(503, "Chưa có lịch sử NB01.")
    with duckdb.connect(str(STORE), read_only=True) as catalog:
        params = [int(q.ljust(6, "0")), int(q.ljust(6, "9")), overdue]
        where = """ FROM history WHERE SK_ID_CURR BETWEEN ? AND ?
             AND (NOT ? OR BUR_CREDIT_DAY_OVERDUE_MAX>0)"""
        total = catalog.execute("SELECT count(*)" + where, params).fetchone()[0]
        result = catalog.execute(
            """SELECT SK_ID_CURR AS sk, BUR_ACTIVE_SUM AS active,
            BUR_CLOSED_SUM AS closed, BUR_AMT_CREDIT_SUM_DEBT_SUM AS debt,
            BUR_CREDIT_DAY_OVERDUE_MAX AS dpd, BUR_AMT_CREDIT_SUM_OVERDUE_SUM AS overdue,
            INS_DPD_MAX AS late_max, INS_LATE_SUM AS late_count,
            INS_DAYS_INSTALMENT_COUNT AS records, PREV_APPROVED_SUM AS approved,
            PREV_REFUSED_SUM AS refused"""
            + where
            + " ORDER BY SK_ID_CURR LIMIT 10 OFFSET ?",
            [*params, offset],
        )
        fields = [d[0] for d in result.description]
        return {
            "total": total,
            "items": [dict(zip(fields, row, strict=True)) for row in result.fetchall()],
        }


@router.get("/loans")
@router.get("/loans/{sk}")
def loans(
    sk: int | None = None, user=Depends(me), db=Depends(transaction, scope="function")
):
    allow(user, "MANAGER", "EXECUTIVE", "OFFICER")
    items = rows(
        db,
        """SELECT l.id,l.core_ref,l.status,l.principal::text,l.unit,r.sk_id_curr,
        snap.outstanding::text,snap.dpd,snap.as_of"""
        + SERVICING
        + " WHERE c.branch_id=:branch AND (:sk=0 OR r.sk_id_curr=:sk) ORDER BY l.funded_at DESC LIMIT 100",
        sk=sk if sk is not None else 0,
        branch=user["branch_id"],
    )
    schedule = []
    if sk is not None and items:
        schedule = rows(
            db,
            """SELECT due_on,due_principal::text,due_interest::text FROM instalment
            WHERE loan_id=:loan ORDER BY due_on""",
            loan=items[0].id,
        )
    return {"items": items, "schedule": schedule}


@router.get("/alerts")
def alerts(user=Depends(me), db=Depends(transaction, scope="function")):
    allow(user, "MANAGER", "EXECUTIVE", "OFFICER")
    return {
        "items": rows(
            db,
            """SELECT l.core_ref,a.status,l.principal::text,l.unit,r.sk_id_curr,
        snap.outstanding::text,a.dpd"""
            + SERVICING
            + """
        JOIN alert a ON a.loan_id=l.id WHERE c.branch_id=:branch
        ORDER BY a.dpd DESC,a.updated_at DESC LIMIT 100""",
            branch=user["branch_id"],
        )
    }


class Command(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    action: Literal[
        "draft",
        "propose",
        "claim",
        "approve",
        "decline",
        "return",
        "present",
        "later",
        "accept",
        "refuse",
    ]
    reason: str = Field(min_length=1, max_length=1000)
    amount: Decimal | None = Field(default=None, ge=0, max_digits=22, decimal_places=4)


@router.post("/cases/{sk}/commands")
def mutate(
    sk: int,
    body: Command,
    if_match: int = Header(ge=1),
    idempotency_key: UUID = Header(),
    user=Depends(me),
    db=Depends(transaction, scope="function"),
):
    r = record(db, user, sk, True)
    op = body.action
    params = {
        "sk": str(sk),
        "actor": user["subject"],
        "staff": user["id"],
        "key": str(idempotency_key),
        "digest": hashlib.sha256(
            f"{if_match}:{body.model_dump_json()}".encode()
        ).hexdigest(),
        "case": r.case_id,
        "run": r.run_id,
        "task": r.task_id,
        "reason": body.reason,
        "operation": op,
        "proposal": r.proposal_id,
        "maker": r.maker_id,
        "decision": r.decision_id,
        "offer": r.offer_id,
    }
    cached = one(
        db,
        """SELECT digest,result_ref FROM idempotency WHERE actor=:actor AND route='commands'
        AND resource=:sk AND key=:key""",
        **params,
    )
    if cached:
        if cached.digest != params["digest"]:
            raise HTTPException(409, "Khóa lệnh đã dùng cho nội dung khác.")
        return json.loads(cached.result_ref)
    if r.revision != if_match:
        raise HTTPException(409, "Hồ sơ đã thay đổi. Tải lại trước khi tiếp tục.")
    if op not in actions(r, user):
        raise HTTPException(403, "Thao tác không được phép ở trạng thái hiện tại.")

    def execute(sql, **extra):
        return db.execute(text(sql), {**params, **extra})

    state = r.state
    params.update(
        source=r.source,
        policy="NB06" if r.source == "REPLAY" else "NB02-NB04",
        quote_source="SIMULATED"
        if r.source == "INFERENCE" or not r.proposed or Decimal(r.proposed) != r.amount
        else "REPLAY",
    )
    if op in ("draft", "propose"):
        payload = {"note": body.reason}
        if op == "propose":
            if body.amount is None or body.amount > Decimal(r.principal):
                raise HTTPException(422, "Số tiền phải nằm trong hạn mức gốc.")
            proposal = execute(
                """INSERT INTO proposal(run_id,maker_id,amount,unit,reason)
                VALUES (:run,:staff,:amount,'HC_UNIT',:reason) RETURNING id""",
                amount=body.amount,
            ).scalar_one()
            payload["proposal"] = str(proposal)
            execute(
                """INSERT INTO review_task(run_id,case_id,status,reason) VALUES (:run,:case,'OPEN',:reason)"""
            )
            state = "IN_REVIEW"
        execute(
            """INSERT INTO case_draft(case_id,payload,revision,updated_by)
            VALUES (:case,CAST(:payload AS jsonb),:revision,:staff)
            ON CONFLICT(case_id) DO UPDATE SET payload=excluded.payload,revision=excluded.revision,
            updated_by=excluded.updated_by,updated_at=now()""",
            payload=json.dumps(payload),
            revision=r.revision + 1,
        )
    elif op == "claim":
        execute(
            "UPDATE review_task SET assignee_id=:staff,status='CLAIMED',updated_at=now() WHERE id=:task"
        )
    elif op in ("approve", "decline", "return"):
        state = {"approve": "APPROVED", "decline": "DECLINED", "return": "NEEDS_INFO"}[
            op
        ]
        approved = body.amount if body.amount is not None else r.amount
        if op == "approve" and (not approved or approved > Decimal(r.principal)):
            raise HTTPException(422, "Số tiền duyệt phải dương và không vượt vốn gốc.")
        execute(
            """INSERT INTO decision(task_id,run_id,proposal_id,maker_id,checker_id,outcome,amount,unit,basis,source,policy_version)
            VALUES (:task,:run,:proposal,:maker,:staff,:state,:amount,'HC_UNIT',:reason,:source,:policy)""",
            state=state,
            amount=approved if op == "approve" else 0,
        )
        execute(
            "UPDATE review_task SET status='CLOSED',updated_at=now() WHERE id=:task"
        )
    elif op == "present":
        state = "OFFERED"
        execute(
            """WITH q AS (INSERT INTO quote(decision_id,source,amount,unit,periods,cycle,interest_type,payment)
            VALUES (:decision,:quote_source,:amount,'HC_UNIT',:periods,'UNKNOWN','UNKNOWN',:payment) RETURNING *)
            INSERT INTO offer(quote_id,presenter_id,presented_at,status,snapshot)
            SELECT id,:staff,now(),'OFFERED',to_jsonb(q) FROM q""",
            amount=r.amount,
            periods=r.detail["term"],
            payment=estimated_payment(r),
        )
    elif op == "later":
        state = "OFFERED"
    else:
        state = "ACCEPTED" if op == "accept" else "REFUSED"
        execute("INSERT INTO response VALUES (:offer,:state,:staff,now())", state=state)
        execute("UPDATE offer SET status=:state WHERE id=:offer", state=state)
    execute(
        "UPDATE loan_case SET state=:state,revision=revision+1,updated_at=now() WHERE id=:case",
        state=state,
    )
    execute(
        """INSERT INTO audit_event(actor,scope,entity,entity_id,before_ref,after_ref,reason,trace_id)
        VALUES (:actor,'HC','case',:case,:old,:new,:reason,:trace)""",
        old=r.state,
        new=op + " / " + state,
        trace=uuid4(),
    )
    execute(
        "INSERT INTO outbox(aggregate_id,type,payload_ref) VALUES (:case,:operation,:ref)",
        ref=str(r.revision + 1),
    )
    result = {"state": state, "revision": r.revision + 1}
    execute(
        """INSERT INTO idempotency VALUES (:actor,'commands',:sk,:key,:digest,:result)""",
        result=json.dumps(result),
    )
    return result
