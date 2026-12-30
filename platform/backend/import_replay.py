"""Load the pinned notebook outputs, never execute notebook or model code."""

import csv
import hashlib
import json
import shutil
import tempfile
import zipfile
from pathlib import Path

import duckdb
import psycopg
from psycopg.types.json import Jsonb

from backend.app.core.database import database_url

ROOT = Path(__file__).resolve().parents[1]
FILES = {
    "nb01": {"manifest": "split_manifest.csv"},
    "nb02": {
        "dev": "risk_dev_oof_predictions.csv",
        "test": "risk_test_predictions.csv",
    },
    "nb02b": {"term": "current_term_estimates.csv"},
    "nb03": {"reference_policy": "application_recommendations.csv"},
    "nb04": {"mmr": "primary_87/minimax_regret.csv"},
    "nb05": {"evidence": "policy_evidence.parquet"},
    "nb06": {
        "e8": "E8_application_by_customer.csv",
        "metrics": "E7_portfolio_metrics.csv",
        "profit": "E9_loi_nhuan_ky_vong.csv",
        "coverage": "E3_action_coverage.csv",
        "quality": "E1_nb02_model_metrics.csv",
    },
}


def stage(folder, db):
    manifest, reports = {}, {}
    for nb, files in FILES.items():
        paths = [
            p
            for p in ROOT.parent.glob("results*.zip")
            if nb in p.name and not (nb == "nb02" and "nb02b" in p.name)
        ]
        if len(paths) != 1:
            raise ValueError(f"{nb}: expected one source, got {paths}")
        with zipfile.ZipFile(paths[0]) as z:
            for key, suffix in files.items():
                (name,) = [
                    n for n in z.namelist() if n == suffix or n.endswith("/" + suffix)
                ]
                target = folder / (key + Path(name).suffix)
                with z.open(name) as source, target.open("wb") as out:
                    shutil.copyfileobj(source, out)
                with target.open("rb") as f:
                    manifest[key] = [
                        paths[0].name,
                        name,
                        hashlib.file_digest(f, "sha256").hexdigest(),
                    ]
                if key in ("metrics", "profit", "coverage", "quality"):
                    with target.open(encoding="utf-8-sig") as f:
                        reports[key] = list(csv.DictReader(f))
                else:
                    relation = (
                        db.read_parquet(str(target))
                        if name.endswith(".parquet")
                        else db.read_csv(str(target))
                    )
                    relation.create_view(key)
    return manifest, reports


def prepare(folder):
    db = duckdb.connect()
    manifest, reports = stage(folder, db)
    db.execute("""CREATE VIEW risk AS
        SELECT SK_ID_CURR,'dev' AS SPLIT,p_final FROM dev
        UNION ALL SELECT SK_ID_CURR,'test',p_final FROM test""")
    for table in [
        "manifest",
        "term",
        "reference_policy",
        "mmr",
        "evidence",
        "risk",
        "e8",
    ]:
        counts = db.execute(
            f"select count(*),count(distinct SK_ID_CURR) from {table}"
        ).fetchone()
        if counts != (278232, 278232):
            raise ValueError((table, counts))
    db.execute("""
    CREATE TABLE combined AS
    SELECT e.SK_ID_CURR AS sk,e.SPLIT AS part,e.primary_action AS action,
           e.credit_observed AS principal,e.credit_after_action AS proposed,
           e.p_observed_contract AS pd,
           to_json(struct_pack(
             requested:=e.requested_amount_current, payment_base:=e.installment_keep,
             payment_final:=e.installment_final,term:=e.term_estimate_periods,
             pd_final:=e.pd_after_action_ref_L1_beta_0_5,reason:=e.mmr_reason,
             reference_action:=p.reference_action, reference_reason:=p.reference_reason,
             term_method:=t.term_method,term_lower:=t.term_lower,term_upper:=t.term_upper,
             scenarios:=m.n_scenarios_evaluated,assessment:=b.assessment,
             regrets:=[CAST(m.worst_regret_NO_LOAN AS DOUBLE),CAST(m.worst_regret_REDUCE_50 AS DOUBLE),CAST(m.worst_regret_REDUCE_60 AS DOUBLE),
                       CAST(m.worst_regret_REDUCE_70 AS DOUBLE),CAST(m.worst_regret_REDUCE_80 AS DOUBLE),CAST(m.worst_regret_REDUCE_90 AS DOUBLE),CAST(m.worst_regret_KEEP AS DOUBLE)],
             vs_keep:=[b.keep_wins,b.keep_losses,b.keep_ties],
             vs_no_loan:=[b.no_loan_wins,b.no_loan_losses,b.no_loan_ties])) AS detail,
           (m.mmr_action IS DISTINCT FROM e.primary_action OR b.primary_action IS DISTINCT FROM e.primary_action
            OR p.reference_action IS DISTINCT FROM e.reference_action
            OR abs(r.p_final-e.p_observed_contract)>0.000001 OR m.n_scenarios_required<>87
            OR (b.keep_wins+b.keep_losses+b.keep_ties)<>87
            OR (b.no_loan_wins+b.no_loan_losses+b.no_loan_ties)<>87
            OR (e.primary_action='REVIEW' AND e.credit_after_action IS NOT NULL)
            OR (e.primary_action<>'REVIEW' AND e.credit_after_action IS NULL)) AS mismatch
    FROM e8 e JOIN manifest USING(SK_ID_CURR,SPLIT)
    JOIN term t USING(SK_ID_CURR,SPLIT) JOIN risk r USING(SK_ID_CURR,SPLIT)
    JOIN reference_policy p USING(SK_ID_CURR,SPLIT) JOIN mmr m USING(SK_ID_CURR,SPLIT)
    JOIN evidence b USING(SK_ID_CURR,SPLIT)
    """)
    counts = db.execute(
        "SELECT count(*), countif(mismatch),countif(part='test') FROM combined"
    ).fetchone()
    print("Joined / mismatches / test:", counts, flush=True)
    if counts != (278232, 0, 55647):
        raise ValueError("Replay parity check failed")
    for metric in reports["metrics"]:
        if metric["metric"] in ("reduction_share", "review_share"):
            prefix = "REDUCE_%" if metric["metric"] == "reduction_share" else "REVIEW"
            share = db.execute(
                "SELECT avg((action LIKE ?)::int) FROM combined WHERE part=?",
                [prefix, metric["split"]],
            ).fetchone()[0]
            if abs(share - float(metric["estimate"])) > 1e-9:
                raise ValueError("E7 mismatch")
    db.execute(
        "COPY (SELECT * EXCLUDE(mismatch) FROM combined ORDER BY sk) TO ? (FORMAT CSV)",
        [str(folder / "stage.csv")],
    )
    db.close()
    return manifest, reports


def load(folder, manifest, reports):
    url = database_url()
    digest = hashlib.sha256(json.dumps(manifest, sort_keys=True).encode()).hexdigest()
    with psycopg.connect(
        **url.translate_connect_args(username="user", database="dbname")
    ) as conn:
        conn.execute("SELECT pg_advisory_xact_lock(170028)")
        prior = conn.execute(
            "SELECT digest FROM bundle JOIN replay_import ON bundle.id=bundle_id"
        ).fetchone()
        if prior:
            if (
                prior[0] == digest
                and conn.execute("SELECT count(*) FROM replay_record").fetchone()[0]
                == 278232
            ):
                print("Dataset already loaded")
                return
            raise ValueError("Unexpected existing replay. Keep datasets isolated.")
        conn.execute("""CREATE TEMP TABLE stage (
            sk integer PRIMARY KEY, part text, action text, principal numeric(22,4),
            proposed numeric(22,4),pd numeric(14,10), detail jsonb,
            customer_id uuid DEFAULT gen_random_uuid(), case_id uuid DEFAULT gen_random_uuid(),
            input_id uuid DEFAULT gen_random_uuid(),run_id uuid DEFAULT gen_random_uuid()
        ) ON COMMIT DROP""")
        with (
            conn.cursor().copy(
                "COPY stage(sk,part,action,principal,proposed,pd,detail) FROM STDIN WITH CSV HEADER"
            ) as copy,
            (folder / "stage.csv").open("rb") as f,
        ):
            while block := f.read(1024 * 1024):
                copy.write(block)
        conn.execute("ANALYZE stage")
        bid = conn.execute(
            """INSERT INTO bundle(manifest_uri,digest,status)
            VALUES ('home-credit/NB06/E8',%s,'REPLAY') RETURNING id""",
            (digest,),
        ).fetchone()[0]
        conn.execute(
            "INSERT INTO replay_import(bundle_id,manifest,reports) VALUES (%s,%s,%s)",
            (bid, Jsonb(manifest), Jsonb(reports)),
        )
        branch = conn.execute(
            "INSERT INTO branch(code,name) VALUES ('HC','Home Credit · REPLAY') RETURNING id"
        ).fetchone()[0]
        for role, label in [
            ("OFFICER", "Nhân viên tín dụng"),
            ("MANAGER", "Quản lý"),
            ("EXECUTIVE", "Ban lãnh đạo"),
            ("ADMIN", "Quản trị viên"),
        ]:
            staff = conn.execute(
                "INSERT INTO staff(subject,display_name) VALUES (%s,%s) RETURNING id",
                ("replay:" + role, label),
            ).fetchone()[0]
            conn.execute(
                "INSERT INTO membership VALUES (%s,%s,%s,NULL,'HC_UNIT')",
                (staff, branch, role),
            )
            if role == "OFFICER":
                owner = staff
        print("Writing customers and cases", flush=True)
        conn.execute("""INSERT INTO customer(id,external_ref,display_name)
            SELECT customer_id,'HC-'||sk,'Hồ sơ '||sk FROM stage""")
        conn.execute(
            """INSERT INTO loan_case(id,case_ref,customer_id,branch_id,owner_id,state)
            SELECT case_id,'HC-'||sk,customer_id,%s,%s,CASE WHEN action='REVIEW' THEN 'IN_REVIEW' ELSE 'READY' END
            FROM stage""",
            (branch, owner),
        )
        conn.execute("""INSERT INTO input_version(id,case_id,version,requested,principal,unit,as_of,snapshot)
            SELECT input_id,case_id,1,(detail->>'requested')::numeric,principal,'HC_UNIT',now(),
            jsonb_build_object('dataset','Home Credit','split',part,'SK_ID_CURR',sk,'as_of_source','import')
            FROM stage""")
        print("Writing runs and evidence", flush=True)
        conn.execute(
            """INSERT INTO analysis_run(id,input_id,case_id,unit,bundle_id,mode,status,pd_base,recommendation,reason)
            SELECT run_id,input_id,case_id,'HC_UNIT',%s,'REPLAY','SUCCEEDED',pd,
            CASE WHEN action LIKE 'REDUCE%%' THEN 'REDUCE' ELSE action END, detail->>'reason' FROM stage""",
            (bid,),
        )
        conn.execute(
            """UPDATE loan_case c SET active_run_id=s.run_id FROM stage s WHERE c.id=s.case_id"""
        )
        conn.execute(
            """INSERT INTO replay_record SELECT sk,part,case_id,run_id,%s,action,principal,proposed,pd,detail FROM stage""",
            (bid,),
        )
        conn.execute("""INSERT INTO review_task(case_id,run_id,status,reason)
            SELECT case_id,run_id,'OPEN',detail->>'reason' FROM stage WHERE action='REVIEW'""")
        conn.execute("""INSERT INTO evidence(run_id,comparator,wins,losses,ties,label)
            SELECT run_id,key,(value->>0)::numeric::int,(value->>1)::numeric::int,(value->>2)::numeric::int,
               CASE WHEN (value->>0)::numeric::int>0 AND (value->>1)::numeric::int>0 THEN 'MIXED'
                    WHEN (value->>0)::numeric::int>0 THEN 'WIN' WHEN (value->>1)::numeric::int>0 THEN 'LOSS' ELSE 'TIE' END
            FROM stage CROSS JOIN LATERAL (VALUES ('KEEP',detail->'vs_keep'),('NO_LOAN',detail->'vs_no_loan')) AS v(key,value)
            WHERE value->>0 IS NOT NULL""")
        conn.execute("""INSERT INTO alternative(run_id,ratio,max_regret,pd_ref,compared)
            SELECT run_id,(ARRAY[0,0.5,0.6,0.7,0.8,0.9,1])[i+1],
            (detail->'regrets'->>i)::numeric,CASE WHEN i=6 THEN pd
              WHEN action='REDUCE_'||((i+4)*10) THEN (detail->>'pd_final')::numeric END,
            CASE WHEN detail->'regrets'->>i IS NOT NULL THEN true END
            FROM stage CROSS JOIN generate_series(0,6) i
            WHERE detail->'regrets'->>i IS NOT NULL""")
        print("Committing replay", flush=True)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(dir=ROOT / "data") as tmp:
        folder = Path(tmp)
        load(folder, *prepare(folder))
