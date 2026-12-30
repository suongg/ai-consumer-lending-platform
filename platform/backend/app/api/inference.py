"""Experimental new applications. Separate from the frozen Home Credit cohort."""

import hashlib
import json
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text

from packages.lending_engine.features.contract import BASE, DERIVED, prepare
from packages.lending_engine.features.history import SOURCES, from_records, lookup
from packages.lending_engine.inference import bundle as risk_bundle
from packages.lending_engine.inference import score

from .replay import allow, me, one, rows, transaction

router = APIRouter(prefix="/api/v1/applications")
Amount = Annotated[float, Field(ge=0.01, le=1e12, allow_inf_nan=False)]
Index = Annotated[float, Field(ge=0, le=1, allow_inf_nan=False)]
Database = Depends(transaction, scope="function")
Actor = Depends(me)


class Application(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    reference: str = Field(min_length=3, max_length=40, pattern=r"^[a-zA-Z0-9_-]+$")
    history_id: int | None = Field(default=None, gt=0, le=2147483647)
    history: dict[str, list[dict[str, int | float | str | None]]] | None = None
    no_history: bool = False
    credit: Amount
    income: Amount
    goods: Amount
    payment: Amount
    features: dict[str, float | str | None] = Field(
        default_factory=dict, max_length=198
    )
    ext1: Index | None = None
    ext2: Index | None = None
    ext3: Index | None = None


@router.get("/schema")
def schema(user=Actor):
    allow(user, "OFFICER", "MANAGER")
    data, _, _ = risk_bundle()
    return {
        "columns": data["cols"],
        "history": data["cols"][126:],
        "sources": SOURCES,
        "categories": data["cats"],
        "base": BASE,
        "derived": sorted(DERIVED),
    }


@router.get("")
def applications(user=Actor, db=Database):
    allow(user, "OFFICER", "MANAGER")
    return rows(
        db,
        """SELECT c.case_ref AS reference,c.updated_at,i.snapshot->'inputs' AS inputs,
             i.snapshot->'prediction' AS prediction
        FROM loan_case c JOIN analysis_run r ON c.active_run_id=r.id JOIN input_version i ON r.input_id=i.id
        WHERE r.mode='INFERENCE' AND c.branch_id=:branch ORDER BY c.updated_at DESC LIMIT 100""",
        branch=user["branch_id"],
    )


@router.post("", status_code=201)
def create(
    body: Application,
    idempotency_key: Annotated[UUID, Header()],
    user=Actor,
    db=Database,
):
    allow(user, "OFFICER")
    payload = body.model_dump(exclude={"history"})
    ref = "NEW-" + body.reference.upper()
    digest = hashlib.sha256(body.model_dump_json().encode()).hexdigest()
    values = {
        "actor": user["subject"],
        "branch": user["branch_id"],
        "owner": user["id"],
        "ref": ref,
        "key": str(idempotency_key),
        "digest": digest,
    }

    def run(sql, **extra):
        return db.execute(text(sql), {**values, **extra})

    run("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))")
    prior = one(
        db,
        """SELECT digest,result_ref FROM idempotency WHERE actor=:actor AND route='applications'
        AND resource='new' AND key=:key""",
        **values,
    )
    if prior:
        if prior.digest != digest:
            raise HTTPException(409, "Mã giao dịch đã được dùng cho dữ liệu khác.")
        return json.loads(prior.result_ref)
    try:
        data, _, _ = risk_bundle()
        try:
            names = data["cols"][126:]
            if payload["features"].keys() & set(names):
                raise ValueError("Không nhập trực tiếp các biến lịch sử.")
            if (
                sum(
                    [
                        body.history_id is not None,
                        body.history is not None,
                        body.no_history,
                    ]
                )
                > 1
            ):
                raise ValueError("Chỉ chọn một nguồn lịch sử.")
            if body.history is not None:
                hist, source = from_records(body.history, names)
            elif body.history_id is not None or body.no_history:
                hist, source = lookup(body.history_id, names)
            else:
                hist, source = {k: None for k in names}, "UNKNOWN"
            payload["features"].update(hist)
            prepare(payload, data)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        prediction = score(payload)
        prediction["history_source"] = source
        prediction["history_groups"] = [
            k[4:] for k, v in hist.items() if k.startswith("HAS_") and v == 1
        ]
    except (OSError, ValueError, KeyError, RuntimeError) as exc:
        raise HTTPException(
            503, "Mô hình chưa sẵn sàng. Kiểm tra backend.export_model."
        ) from exc
    result = {"reference": ref, "inputs": payload, "prediction": prediction}
    customer = run("""INSERT INTO customer(external_ref,display_name) VALUES (:ref,:ref)
        ON CONFLICT(external_ref) DO NOTHING RETURNING id""").scalar()
    if not customer:
        raise HTTPException(409, "Mã khách hàng đã tồn tại. Vui lòng dùng mã khác.")
    bundle = run(
        """INSERT INTO bundle(manifest_uri,digest,status) VALUES ('NB02-NB02B-NB04/v2',:sha,'INFERENCE')
        ON CONFLICT(digest) DO UPDATE SET digest=EXCLUDED.digest RETURNING id""",
        sha=prediction["digest"],
    ).scalar_one()
    case = run(
        """INSERT INTO loan_case(case_ref,customer_id,branch_id,owner_id,state)
        VALUES (:ref,:customer,:branch,:owner,'READY') RETURNING id""",
        customer=customer,
    ).scalar_one()
    version = run(
        """INSERT INTO input_version(case_id,version,requested,principal,unit,as_of,snapshot)
        VALUES (:case,1,:credit,:credit,'HC_UNIT',now(),CAST(:snapshot AS jsonb)) RETURNING id""",
        case=case,
        credit=body.credit,
        snapshot=json.dumps(result, allow_nan=False),
    ).scalar_one()
    analysis = run(
        """INSERT INTO analysis_run(input_id,case_id,unit,bundle_id,mode,status,pd_base,recommendation,reason)
        VALUES (:version,:case,'HC_UNIT',:bundle,'INFERENCE','SUCCEEDED',:pd,:action,:reason) RETURNING id""",
        version=version,
        case=case,
        bundle=bundle,
        pd=prediction["pd"],
        action=prediction["action"].split("_")[0]
        if prediction["action"].startswith("REDUCE_")
        else prediction["action"],
        reason=prediction["reason"],
    ).scalar_one()
    run(
        "UPDATE loan_case SET active_run_id=:analysis WHERE id=:case",
        analysis=analysis,
        case=case,
    )
    result["workflow_id"] = run(
        """INSERT INTO inference_route(case_id,run_id)
      VALUES (:case,:analysis) RETURNING id""",
        case=case,
        analysis=analysis,
    ).scalar_one()
    for alt in prediction["alternatives"]:
        run(
            """INSERT INTO alternative(run_id,ratio,max_regret,compared) VALUES (:analysis,:ratio,:regret,:compared)""",
            analysis=analysis,
            ratio=alt["percent"] / 100,
            regret=alt["regret"],
            compared=alt["regret"] is not None,
        )
    run(
        """INSERT INTO audit_event(actor,scope,entity,entity_id,after_ref,reason,trace_id)
         VALUES (:actor,'HC','case',:case,'INFERENCE',:reason,gen_random_uuid())""",
        case=case,
        reason=prediction["reason"],
    )
    run(
        """INSERT INTO idempotency VALUES (:actor,'applications','new',:key,:digest,:result)""",
        result=json.dumps(result),
    )
    return result
