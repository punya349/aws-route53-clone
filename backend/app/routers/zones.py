"""Hosted zones routes."""
import random

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import HostedZone, Record, User
from app.schemas import HostedZoneCreate, HostedZoneOut, HostedZoneUpdate, PaginatedResponse
from app.utils import generate_record_id, generate_zone_id

router = APIRouter(prefix="/hosted-zones", tags=["hosted-zones"])

_NS_TLDS = ("com", "net", "org", "co.uk")


def get_owned_zone(db: Session, zone_id: str, user: User) -> HostedZone:
    zone = (
        db.query(HostedZone)
        .filter(HostedZone.id == zone_id, HostedZone.user_id == user.id)
        .first()
    )
    if zone is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hosted zone not found")
    return zone


def _record_count(db: Session, zone_id: str) -> int:
    return db.query(func.count(Record.id)).filter(Record.zone_id == zone_id).scalar()


def _to_zone_out(db: Session, zone: HostedZone) -> HostedZoneOut:
    return HostedZoneOut(
        id=zone.id,
        name=zone.name,
        type=zone.type,
        comment=zone.comment,
        created_at=zone.created_at,
        record_count=_record_count(db, zone.id),
    )


def _generate_ns_soa_values(zone_name: str) -> tuple[str, str]:
    nameservers = [
        f"ns-{random.randint(0, 2047)}.awsdns-{random.randint(0, 63):02d}.{tld}."
        for tld in _NS_TLDS
    ]
    ns_value = "\n".join(nameservers)
    soa_value = f"{nameservers[0]} awsdns-hostmaster.amazon.com. 1 7200 900 1209600 86400"
    return ns_value, soa_value


@router.get("", response_model=PaginatedResponse[HostedZoneOut])
def list_zones(
    search: str = Query(default=""),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(HostedZone).filter(HostedZone.user_id == current_user.id)
    if search:
        query = query.filter(HostedZone.name.ilike(f"%{search}%"))

    total = query.count()
    zones = (
        query.order_by(HostedZone.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    items = [_to_zone_out(db, zone) for zone in zones]
    return PaginatedResponse[HostedZoneOut](items=items, total=total, page=page, page_size=page_size)


@router.post("", response_model=HostedZoneOut, status_code=status.HTTP_201_CREATED)
def create_zone(
    payload: HostedZoneCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = (
        db.query(HostedZone)
        .filter(HostedZone.user_id == current_user.id, HostedZone.name == payload.name)
        .first()
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A hosted zone named '{payload.name}' already exists",
        )

    zone = HostedZone(
        id=generate_zone_id(),
        user_id=current_user.id,
        name=payload.name,
        type=payload.type,
        comment=payload.comment,
    )
    db.add(zone)
    db.flush()

    ns_value, soa_value = _generate_ns_soa_values(payload.name)
    db.add_all(
        [
            Record(
                id=generate_record_id(),
                zone_id=zone.id,
                name=payload.name,
                type="NS",
                ttl=172800,
                value=ns_value,
            ),
            Record(
                id=generate_record_id(),
                zone_id=zone.id,
                name=payload.name,
                type="SOA",
                ttl=900,
                value=soa_value,
            ),
        ]
    )
    db.commit()

    return _to_zone_out(db, zone)


@router.get("/{zone_id}", response_model=HostedZoneOut)
def get_zone(
    zone_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    zone = get_owned_zone(db, zone_id, current_user)
    return _to_zone_out(db, zone)


@router.patch("/{zone_id}", response_model=HostedZoneOut)
def update_zone(
    zone_id: str,
    payload: HostedZoneUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    zone = get_owned_zone(db, zone_id, current_user)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(zone, field, value)
    db.commit()
    db.refresh(zone)
    return _to_zone_out(db, zone)


@router.delete("/{zone_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_zone(
    zone_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    zone = get_owned_zone(db, zone_id, current_user)
    db.delete(zone)
    db.commit()
