"""Replay quotes have no confirmed interest rate or expiry."""

from alembic import op

revision = "0003_quotes"
down_revision = "0002_replay"


def upgrade():
    op.execute("""ALTER TABLE quote ALTER COLUMN rate DROP NOT NULL,
        ALTER COLUMN expires_at DROP NOT NULL,
        ADD CONSTRAINT quote_source CHECK(source='REPLAY' OR (rate IS NOT NULL AND expires_at IS NOT NULL));
        CREATE INDEX quote_decision ON quote(decision_id);
        CREATE INDEX offer_quote ON offer(quote_id)""")


def downgrade():
    op.execute("""DROP INDEX quote_decision, offer_quote;
        ALTER TABLE quote DROP CONSTRAINT quote_source, ALTER COLUMN rate SET NOT NULL,
        ALTER COLUMN expires_at SET NOT NULL""")
