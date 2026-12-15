from sqlalchemy import Column, Integer, ForeignKey, event, text
from sqlalchemy.orm import with_loader_criteria


class Scoped:
    org_id = Column(Integer, ForeignKey("organizations.id"), nullable=False, default=1)


def install(factory):
    @event.listens_for(factory, "do_orm_execute")
    def filter_rows(state):
        org = state.session.info.get("org")
        if org is not None and (state.is_select or state.is_update or state.is_delete):
            state.statement = state.statement.options(with_loader_criteria(
                Scoped, lambda row: row.org_id == org, include_aliases=True,
                propagate_to_loaders=False))

    @event.listens_for(factory, "before_flush")
    def enforce(session, *_):
        org = session.info.get("org")
        if org is None:
            return
        for row in session.new | session.dirty | session.deleted:
            if isinstance(row, Scoped):
                if row in session.new and row.org_id is None:
                    row.org_id = org
                if row.org_id != org:
                    raise ValueError("Invalid organization")


def constraints(conn):
    for table in ("users","clients","invoices"):
        conn.execute(text(f"CREATE UNIQUE INDEX IF NOT EXISTS uq_{table}_org ON {table}(org_id,id)"))
    for table, field, parent in [
        ("invoices","user_id","users"), ("invoices","client_id","clients"),
        ("client_assignments","user_id","users"), ("client_assignments","client_id","clients"),
        ("portal_messages","account","users"), ("portal_messages","sender","users"), ("portal_messages","client_id","clients"),
        ("doc_hashes","invoice_id","invoices")]:
        name = f"fk_{table}_{field}_org"
        if conn.dialect.name == "sqlite":
            for op in ("INSERT","UPDATE"):
                conn.execute(text(f"""CREATE TRIGGER IF NOT EXISTS {name}_{op} BEFORE {op} ON {table}
                    WHEN NEW.{field} IS NOT NULL AND NOT EXISTS
                    (SELECT 1 FROM {parent} WHERE id=NEW.{field} AND org_id=NEW.org_id)
                    BEGIN SELECT RAISE(ABORT,'invalid organization'); END"""))
        else:
            conn.execute(text(f"""DO $$ BEGIN
                ALTER TABLE {table} ADD CONSTRAINT {name} FOREIGN KEY (org_id,{field})
                REFERENCES {parent}(org_id,id);
                EXCEPTION WHEN duplicate_object THEN NULL; END $$"""))
