"""Database seed script for the mocked demo user. Idempotent; run as: python -m app.seed"""
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.database import Base, SessionLocal, engine
from app.models import HostedZone, Record, User
from app.utils import generate_record_id, generate_zone_id

DEMO_EMAIL = "demo@route53.dev"
DEMO_PASSWORD = "Demo@1234"


def _seed_user(db: Session) -> User:
    user = db.query(User).filter(User.email == DEMO_EMAIL).first()
    if user is None:
        user = User(email=DEMO_EMAIL, password_hash=hash_password(DEMO_PASSWORD))
        db.add(user)
        db.commit()
        db.refresh(user)
    return user


def _seed_zone(
    db: Session,
    user: User,
    name: str,
    comment: str,
    ns_value: str,
    soa_value: str,
    sample_records: list[dict],
) -> None:
    existing = (
        db.query(HostedZone)
        .filter(HostedZone.user_id == user.id, HostedZone.name == name)
        .first()
    )
    if existing is not None:
        return

    zone = HostedZone(
        id=generate_zone_id(),
        user_id=user.id,
        name=name,
        type="public",
        comment=comment,
    )
    db.add(zone)
    db.flush()

    records = [
        Record(
            id=generate_record_id(),
            zone_id=zone.id,
            name=name,
            type="NS",
            ttl=172800,
            value=ns_value,
        ),
        Record(
            id=generate_record_id(),
            zone_id=zone.id,
            name=name,
            type="SOA",
            ttl=900,
            value=soa_value,
        ),
    ]
    for sample in sample_records:
        records.append(Record(id=generate_record_id(), zone_id=zone.id, **sample))

    db.add_all(records)
    db.commit()


def seed() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        user = _seed_user(db)

        _seed_zone(
            db,
            user,
            name="example.com.",
            comment="Primary marketing site",
            ns_value=(
                "ns-1.awsdns-01.org.\n"
                "ns-2.awsdns-02.co.uk.\n"
                "ns-3.awsdns-03.com.\n"
                "ns-4.awsdns-04.net."
            ),
            soa_value="ns-1.awsdns-01.org. awsdns-hostmaster.amazon.com. 1 7200 900 1209600 86400",
            sample_records=[
                {"name": "example.com.", "type": "A", "ttl": 300, "value": "93.184.216.34"},
                {"name": "www.example.com.", "type": "CNAME", "ttl": 300, "value": "example.com."},
                {
                    "name": "example.com.",
                    "type": "MX",
                    "ttl": 300,
                    "value": "mail.example.com.",
                    "priority": 10,
                },
            ],
        )

        _seed_zone(
            db,
            user,
            name="myapp.io.",
            comment="Application backend",
            ns_value=(
                "ns-501.awsdns-62.net.\n"
                "ns-1502.awsdns-59.org.\n"
                "ns-234.awsdns-29.com.\n"
                "ns-1789.awsdns-31.co.uk."
            ),
            soa_value="ns-501.awsdns-62.net. awsdns-hostmaster.amazon.com. 1 7200 900 1209600 86400",
            sample_records=[
                {"name": "myapp.io.", "type": "A", "ttl": 300, "value": "76.76.21.21"},
                {"name": "www.myapp.io.", "type": "CNAME", "ttl": 300, "value": "myapp.io."},
                {
                    "name": "myapp.io.",
                    "type": "MX",
                    "ttl": 300,
                    "value": "aspmx.l.google.com.",
                    "priority": 1,
                },
            ],
        )
    finally:
        db.close()


if __name__ == "__main__":
    seed()
