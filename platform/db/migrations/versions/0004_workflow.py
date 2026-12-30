"""Stable route IDs for AI cases and a shared operational view."""

from alembic import op

revision = "0004_workflow"
down_revision = "0003_quotes"


def upgrade():
    op.execute("""
    CREATE TABLE inference_route(
       id integer GENERATED ALWAYS AS IDENTITY (START WITH 1000000) PRIMARY KEY,
       case_id uuid NOT NULL UNIQUE REFERENCES loan_case,
       run_id uuid NOT NULL UNIQUE,
       FOREIGN KEY(run_id,case_id) REFERENCES analysis_run(id,case_id)
    );
    INSERT INTO inference_route(case_id,run_id)
      SELECT case_id,id FROM analysis_run WHERE mode='INFERENCE' ORDER BY created_at;
    ALTER TABLE quote DROP CONSTRAINT quote_source,
      ADD CONSTRAINT quote_source CHECK(source IN ('REPLAY','SIMULATED') OR (rate IS NOT NULL AND expires_at IS NOT NULL));
    CREATE VIEW operational_record AS
    SELECT sk_id_curr,case_id,run_id,action,principal,proposed,pd,detail,'REPLAY'::text AS source
    FROM replay_record
    UNION ALL
    SELECT x.id,x.case_id,x.run_id,p->>'action',i.principal,(p->>'recommended')::numeric(22,4),a.pd_base,
      jsonb_build_object(
        'requested',i.requested,'payment_base',i.snapshot->'inputs'->'payment',
        'payment_final',round((i.snapshot->'inputs'->>'payment')::numeric*(p->>'recommended')::numeric/i.principal,4),
        'term',coalesce(p->'term'->'term_point',i.snapshot->'inputs'->'periods'),
        'term_lower',p->'term'->'term_lower','term_upper',p->'term'->'term_upper',
        'reason',p->'reason','scenarios',p->'scenarios','features',p->'features',
        'regrets',jsonb_path_query_array(p,'$.alternatives[*].regret'),
        'income',i.snapshot->'inputs'->'income','history_id',i.snapshot->'inputs'->'history_id'
      ),'INFERENCE'
    FROM inference_route x JOIN analysis_run a ON a.id=x.run_id
      JOIN input_version i ON i.id=a.input_id
      CROSS JOIN LATERAL (SELECT i.snapshot->'prediction' AS p) prediction;
    """)


def downgrade():
    op.execute("""
    DROP VIEW operational_record;
    DROP TABLE inference_route;
    ALTER TABLE quote DROP CONSTRAINT quote_source,
      ADD CONSTRAINT quote_source CHECK(source='REPLAY' OR (rate IS NOT NULL AND expires_at IS NOT NULL));
    """)
