"""Versioned Home Credit replay and scoped local sessions."""

from alembic import op

revision = "0002_replay"
down_revision = "0001_lending"
branch_labels = depends_on = None


def upgrade():
    op.execute("""
    CREATE TABLE replay_import (
        bundle_id uuid PRIMARY KEY REFERENCES bundle,
        manifest jsonb NOT NULL, reports jsonb NOT NULL,
        imported_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE replay_record (
        sk_id_curr integer PRIMARY KEY,
        split text NOT NULL CHECK(split IN ('dev','test')),
        case_id uuid UNIQUE NOT NULL REFERENCES loan_case,
        run_id uuid UNIQUE NOT NULL,
        bundle_id uuid NOT NULL REFERENCES replay_import,
        action text NOT NULL, principal numeric(22,4) NOT NULL,
        proposed numeric(22,4), pd numeric(14,10) NOT NULL CHECK(pd BETWEEN 0 AND 1),
        detail jsonb NOT NULL,
        FOREIGN KEY (run_id,case_id) REFERENCES analysis_run(id,case_id)
    );
    CREATE INDEX replay_filter ON replay_record(split,action,sk_id_curr);
    CREATE INDEX replay_split ON replay_record(split,sk_id_curr);
    CREATE TRIGGER replay_frozen BEFORE UPDATE OR DELETE ON replay_record
        FOR EACH ROW EXECUTE FUNCTION reject_changes();
    CREATE TABLE web_session (
        token uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid NOT NULL REFERENCES staff,
        branch_id uuid NOT NULL REFERENCES branch, expires_at timestamptz NOT NULL DEFAULT now()+interval '8 hours'
    );
    CREATE INDEX session_expiry ON web_session(expires_at);
    CREATE INDEX review_case_history ON review_task(case_id);
    CREATE INDEX proposal_run ON proposal(run_id);
    """)


def downgrade():
    op.execute("""
    DROP INDEX proposal_run,review_case_history;
    DROP TABLE web_session,replay_record,replay_import;
    """)
