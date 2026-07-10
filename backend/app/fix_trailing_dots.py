"""One-off cleanup: normalizes existing record names to end with a trailing
dot (the FQDN convention used everywhere else in this app), for rows created
before that normalization existed (e.g. via direct API calls). Run as:
python -m app.fix_trailing_dots
"""
from app.database import SessionLocal
from app.models import Record


def fix_trailing_dots() -> None:
    db = SessionLocal()
    try:
        malformed = db.query(Record).filter(~Record.name.endswith(".")).all()
        if not malformed:
            print("No records found with a missing trailing dot.")
            return

        fixed = 0
        skipped = 0
        for record in malformed:
            new_name = f"{record.name}."

            same_name_records = (
                db.query(Record)
                .filter(
                    Record.zone_id == record.zone_id,
                    Record.name == new_name,
                    Record.id != record.id,
                )
                .all()
            )
            conflict = next(
                (other for other in same_name_records if record.type == "CNAME" or other.type == "CNAME"),
                None,
            )
            if conflict is not None:
                print(
                    f"SKIPPED {record.id} ({record.type} {record.name!r} -> {new_name!r}): "
                    f"would conflict with existing {conflict.type} record {conflict.id} "
                    "at the same name (CNAME exclusivity)"
                )
                skipped += 1
                continue

            print(f"FIXED   {record.id} ({record.type}): {record.name!r} -> {new_name!r}")
            record.name = new_name
            fixed += 1

        db.commit()
        print(f"\nDone: {fixed} record(s) fixed, {skipped} skipped due to conflicts.")
    finally:
        db.close()


if __name__ == "__main__":
    fix_trailing_dots()
