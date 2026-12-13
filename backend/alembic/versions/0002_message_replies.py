"""Add an optional reference to the quoted message without rewriting existing rows."""

from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # SQLite can add a nullable inline foreign key without rebuilding messages.
    op.execute(
        "ALTER TABLE messages ADD COLUMN reply_to_id INTEGER "
        "CONSTRAINT fk_messages_reply_to_id_messages REFERENCES messages(id)"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE messages DROP COLUMN reply_to_id")
