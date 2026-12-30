"""Initial PostgreSQL schema for the lending blueprint (ERD 11–13)."""

from alembic import op

revision = "0001_lending"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
    CREATE TABLE branch (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        code text NOT NULL UNIQUE, name text NOT NULL
    );
    CREATE TABLE staff (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        subject text NOT NULL UNIQUE, display_name text NOT NULL,
        active boolean NOT NULL DEFAULT true
    );
    CREATE TABLE membership (
        staff_id uuid REFERENCES staff, branch_id uuid REFERENCES branch,
        role text CHECK (role IN ('OFFICER','MANAGER','EXECUTIVE','ADMIN')),
        approval_limit numeric(22,4) CHECK (approval_limit >= 0),
        unit text NOT NULL DEFAULT 'VND',
        PRIMARY KEY (staff_id, branch_id, role)
    );
    CREATE TABLE customer (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        external_ref text NOT NULL UNIQUE, display_name text NOT NULL,
        masked_phone text
    );
    CREATE TABLE loan_case (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        case_ref text NOT NULL UNIQUE,
        customer_id uuid NOT NULL REFERENCES customer,
        branch_id uuid NOT NULL REFERENCES branch,
        owner_id uuid NOT NULL REFERENCES staff,
        state text NOT NULL DEFAULT 'DRAFT' CHECK (state IN
          ('DRAFT','ANALYZING','READY','FAILED','IN_REVIEW','NEEDS_INFO',
           'DECLINED','APPROVED','OFFERED','REFUSED','ACCEPTED','FUNDED')),
        revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
        active_run_id uuid, updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX case_queue ON loan_case(branch_id, state, updated_at, id);
    CREATE INDEX case_customer ON loan_case(customer_id);
    CREATE TABLE case_draft (
        case_id uuid PRIMARY KEY REFERENCES loan_case,
        payload jsonb NOT NULL, revision integer NOT NULL CHECK (revision > 0),
        updated_by uuid NOT NULL REFERENCES staff,
        updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE input_version (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        case_id uuid NOT NULL REFERENCES loan_case,
        version integer NOT NULL CHECK (version > 0),
        requested numeric(22,4) CHECK (requested > 0),
        principal numeric(22,4) NOT NULL CHECK (principal > 0),
        unit text NOT NULL, as_of timestamptz NOT NULL, snapshot jsonb NOT NULL,
        UNIQUE (case_id, version), UNIQUE (id, case_id, unit)
    );
    CREATE TABLE bundle (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        manifest_uri text NOT NULL, digest text NOT NULL UNIQUE, status text NOT NULL
    );
    CREATE TABLE analysis_run (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        input_id uuid NOT NULL, case_id uuid NOT NULL, unit text NOT NULL,
        bundle_id uuid NOT NULL REFERENCES bundle,
        mode text NOT NULL CHECK (mode IN ('SIMULATOR','REPLAY','INFERENCE')),
        status text NOT NULL, pd_base numeric(14,10) CHECK (pd_base BETWEEN 0 AND 1),
        recommendation text CHECK (recommendation IN ('KEEP','REDUCE','REVIEW','NO_LOAN')),
        reason text, created_at timestamptz NOT NULL DEFAULT now(),
        FOREIGN KEY (input_id,case_id,unit) REFERENCES input_version(id,case_id,unit),
        UNIQUE (id,case_id), UNIQUE (id,unit)
    );
    ALTER TABLE loan_case ADD CONSTRAINT active_run_same_case
        FOREIGN KEY (active_run_id,id) REFERENCES analysis_run(id,case_id);
    CREATE TABLE alternative (
        run_id uuid REFERENCES analysis_run,
        ratio numeric(14,10) CHECK (ratio IN (0,0.5,0.6,0.7,0.8,0.9,1)),
        supported boolean, compared boolean, reason text,
        pd_ref numeric(14,10) CHECK (pd_ref BETWEEN 0 AND 1),
        max_regret numeric(22,4) CHECK (max_regret >= 0),
        PRIMARY KEY(run_id,ratio)
    );
    CREATE TABLE evidence (
        run_id uuid REFERENCES analysis_run, comparator text,
        wins int NOT NULL CHECK (wins >= 0), losses int NOT NULL CHECK (losses >= 0),
        ties int NOT NULL CHECK (ties >= 0), label text NOT NULL,
        PRIMARY KEY(run_id,comparator)
    );
    CREATE TABLE review_task (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        case_id uuid NOT NULL, run_id uuid NOT NULL,
        assignee_id uuid REFERENCES staff,
        status text NOT NULL CHECK (status IN ('OPEN','CLAIMED','CLOSED','CANCELLED')),
        reason text NOT NULL, due_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now(),
        FOREIGN KEY (run_id,case_id) REFERENCES analysis_run(id,case_id),
        UNIQUE (id,run_id)
    );
    CREATE UNIQUE INDEX one_active_review ON review_task(case_id)
        WHERE status IN ('OPEN','CLAIMED');
    CREATE INDEX review_queue ON review_task(assignee_id,status,due_at);
    CREATE TABLE proposal (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        run_id uuid NOT NULL, maker_id uuid NOT NULL REFERENCES staff,
        amount numeric(22,4) NOT NULL CHECK (amount >= 0), unit text NOT NULL, reason text,
        FOREIGN KEY (run_id,unit) REFERENCES analysis_run(id,unit),
        UNIQUE (id,run_id,maker_id)
    );
    CREATE TABLE decision (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        task_id uuid NOT NULL UNIQUE, run_id uuid NOT NULL,
        proposal_id uuid UNIQUE, maker_id uuid, checker_id uuid NOT NULL REFERENCES staff,
        outcome text NOT NULL CHECK (outcome IN ('APPROVED','DECLINED','NEEDS_INFO','ESCALATED')),
        amount numeric(22,4) NOT NULL, unit text NOT NULL,
        basis text NOT NULL, source text NOT NULL, reason_code text,
        policy_version text NOT NULL, expires_at timestamptz,
        decided_at timestamptz NOT NULL DEFAULT now(),
        FOREIGN KEY (task_id,run_id) REFERENCES review_task(id,run_id),
        FOREIGN KEY (run_id,unit) REFERENCES analysis_run(id,unit),
        FOREIGN KEY (proposal_id,run_id,maker_id) REFERENCES proposal(id,run_id,maker_id),
        CHECK ((proposal_id IS NULL) = (maker_id IS NULL)),
        CHECK (checker_id <> maker_id),
        CHECK (CASE WHEN outcome='APPROVED' THEN amount>0 ELSE amount=0 END),
        UNIQUE (id,amount,unit)
    );
    CREATE TABLE quote (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), decision_id uuid NOT NULL,
        source text NOT NULL, amount numeric(22,4) NOT NULL CHECK(amount>0), unit text NOT NULL,
        rate numeric(14,10) NOT NULL CHECK (rate>=0), periods int NOT NULL CHECK(periods>0),
        cycle text NOT NULL, interest_type text NOT NULL,
        payment numeric(22,4) NOT NULL CHECK(payment>0), expires_at timestamptz NOT NULL,
        FOREIGN KEY (decision_id,amount,unit) REFERENCES decision(id,amount,unit)
    );
    CREATE TABLE offer (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), quote_id uuid NOT NULL REFERENCES quote,
        presenter_id uuid NOT NULL REFERENCES staff, presented_at timestamptz NOT NULL,
        status text NOT NULL, snapshot jsonb NOT NULL
    );
    CREATE TABLE response (
        offer_id uuid PRIMARY KEY REFERENCES offer,
        result text NOT NULL CHECK (result IN ('ACCEPTED','REFUSED')),
        recorded_by uuid NOT NULL REFERENCES staff, responded_at timestamptz NOT NULL,
        UNIQUE(offer_id,result)
    );
    """)

    op.execute("""
    CREATE TABLE loan (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        offer_id uuid NOT NULL UNIQUE REFERENCES offer,
        response_result text NOT NULL DEFAULT 'ACCEPTED' CHECK(response_result='ACCEPTED'),
        core_ref text NOT NULL UNIQUE, principal numeric(22,4) NOT NULL CHECK(principal>0),
        unit text NOT NULL, funded_at timestamptz NOT NULL, status text NOT NULL,
        FOREIGN KEY (offer_id,response_result) REFERENCES response(offer_id,result)
    );
    CREATE TABLE instalment (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), loan_id uuid NOT NULL REFERENCES loan,
        due_on date NOT NULL, due_principal numeric(22,4) NOT NULL CHECK(due_principal>=0),
        due_interest numeric(22,4) NOT NULL CHECK(due_interest>=0),
        UNIQUE (id,loan_id)
    );
    CREATE INDEX instalment_schedule ON instalment(loan_id,due_on);
    CREATE TABLE source_event (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source text NOT NULL,
        external_id text NOT NULL, occurred_at timestamptz NOT NULL,
        status text NOT NULL, UNIQUE(source,external_id)
    );
    CREATE TABLE payment (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), loan_id uuid NOT NULL REFERENCES loan,
        event_id uuid NOT NULL UNIQUE REFERENCES source_event,
        received_at timestamptz NOT NULL, amount numeric(22,4) NOT NULL CHECK(amount>0),
        UNIQUE (id,loan_id)
    );
    CREATE TABLE allocation (
        payment_id uuid, instalment_id uuid, loan_id uuid NOT NULL,
        principal numeric(22,4) NOT NULL CHECK(principal>=0),
        interest numeric(22,4) NOT NULL CHECK(interest>=0),
        fee numeric(22,4) NOT NULL CHECK(fee>=0),
        PRIMARY KEY(payment_id,instalment_id),
        FOREIGN KEY(payment_id,loan_id) REFERENCES payment(id,loan_id),
        FOREIGN KEY(instalment_id,loan_id) REFERENCES instalment(id,loan_id)
    );
    CREATE VIEW payment_balance AS
        SELECT p.id, p.loan_id, p.amount,
               p.amount - coalesce(sum(a.principal+a.interest+a.fee),0) AS unallocated
        FROM payment p LEFT JOIN allocation a ON a.payment_id=p.id GROUP BY p.id;
    CREATE TABLE ledger_entry (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), loan_id uuid NOT NULL REFERENCES loan,
        event_id uuid NOT NULL REFERENCES source_event, category text NOT NULL,
        signed_value numeric(22,4) NOT NULL, booked_on date NOT NULL,
        mapping_version text NOT NULL
    );
    CREATE INDEX ledger_history ON ledger_entry(loan_id,booked_on);
    CREATE TABLE alert (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), loan_id uuid NOT NULL REFERENCES loan,
        dpd int NOT NULL CHECK(dpd>=0), status text NOT NULL,
        owner_id uuid REFERENCES staff, updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX alert_queue ON alert(owner_id,status,dpd);
    CREATE TABLE loan_snapshot (
        loan_id uuid REFERENCES loan, as_of date, revision int CHECK(revision>0),
        outstanding numeric(22,4) NOT NULL CHECK(outstanding>=0),
        dpd int NOT NULL CHECK(dpd>=0), net_result numeric(22,4),
        PRIMARY KEY(loan_id,as_of,revision)
    );
    CREATE INDEX snapshot_date ON loan_snapshot(as_of,loan_id);
    CREATE VIEW latest_loan_snapshot AS
        SELECT DISTINCT ON (loan_id,as_of) * FROM loan_snapshot
        ORDER BY loan_id,as_of,revision DESC;

    CREATE TABLE audit_event (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor text NOT NULL,
        scope text NOT NULL, entity text NOT NULL, entity_id uuid NOT NULL,
        before_ref text, after_ref text, reason text, occurred_at timestamptz NOT NULL DEFAULT now(),
        trace_id uuid NOT NULL
    );
    CREATE INDEX audit_history ON audit_event(entity,entity_id,occurred_at);
    CREATE FUNCTION reject_changes() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
        RAISE EXCEPTION 'Append-only record' USING ERRCODE = '23514';
    END $$;
    CREATE TRIGGER audit_append_only BEFORE UPDATE OR DELETE ON audit_event
        FOR EACH ROW EXECUTE FUNCTION reject_changes();
    CREATE TRIGGER input_append_only BEFORE UPDATE OR DELETE ON input_version
        FOR EACH ROW EXECUTE FUNCTION reject_changes();
    CREATE TABLE job (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), run_id uuid NOT NULL REFERENCES analysis_run,
        status text NOT NULL, lease_until timestamptz,
        attempts int NOT NULL DEFAULT 0 CHECK(attempts>=0), next_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX one_running_job ON job(run_id) WHERE status='RUNNING';
    CREATE INDEX job_queue ON job(status,next_at);
    CREATE TABLE outbox (
        event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), aggregate_id uuid NOT NULL,
        type text NOT NULL, payload_ref text NOT NULL, sent_at timestamptz
    );
    CREATE TABLE idempotency (
        actor text, route text, resource text, key text, digest text NOT NULL,
        result_ref text NOT NULL, PRIMARY KEY(actor,route,resource,key)
    );
    CREATE TABLE report_snapshot (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), mode text NOT NULL,
        scope text NOT NULL, cohort text NOT NULL, as_of date NOT NULL,
        revision int NOT NULL CHECK(revision>0), metric_version text NOT NULL,
        source_cutoff timestamptz NOT NULL, status text NOT NULL,
        filters jsonb NOT NULL, metrics jsonb NOT NULL,
        UNIQUE(mode,scope,cohort,as_of,revision,metric_version)
    );
    """)


def downgrade() -> None:
    op.execute("""
    DROP VIEW latest_loan_snapshot, payment_balance;
    ALTER TABLE loan_case DROP CONSTRAINT active_run_same_case;
    DROP TABLE report_snapshot, idempotency, outbox, job, audit_event,
        loan_snapshot, alert, ledger_entry, allocation, payment, source_event,
        instalment, loan, response, offer, quote, decision, proposal, review_task,
        evidence, alternative, analysis_run, bundle, input_version, case_draft,
        loan_case, customer, membership, staff, branch;
    DROP FUNCTION reject_changes();
    """)
