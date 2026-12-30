from alembic import context

from app.core.database import Base, build_engine, database_url


def migrate() -> None:
    with context.begin_transaction():
        context.run_migrations()


if context.is_offline_mode():
    context.configure(url=database_url(), target_metadata=Base.metadata, literal_binds=True)
    migrate()
else:
    with build_engine().connect() as connection:
        context.configure(connection=connection, target_metadata=Base.metadata)
        migrate()
