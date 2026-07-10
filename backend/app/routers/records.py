"""DNS records routes."""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import Record, User
from app.routers.zones import get_owned_zone
from app.schemas import PaginatedResponse, RecordCreate, RecordOut, RecordUpdate, validate_record_type_fields
from app.utils import generate_record_id

router = APIRouter(prefix="/hosted-zones/{zone_id}/records", tags=["records"])


def _get_owned_record(db: Session, zone_id: str, record_id: str) -> Record:
    record = (
        db.query(Record)
        .filter(Record.id == record_id, Record.zone_id == zone_id)
        .first()
    )
    if record is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found")
    return record


def _check_cname_conflict(
    db: Session,
    zone_id: str,
    name: str,
    record_type: str,
    exclude_record_id: str | None = None,
) -> None:
    query = db.query(Record).filter(Record.zone_id == zone_id, Record.name == name)
    if exclude_record_id is not None:
        query = query.filter(Record.id != exclude_record_id)

    if record_type == "CNAME":
        if query.first() is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Cannot create a CNAME record: another record already exists with name '{name}'",
            )
    else:
        if query.filter(Record.type == "CNAME").first() is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Cannot create record of type '{record_type}': a CNAME record already exists with name '{name}'",
            )


@router.get("", response_model=PaginatedResponse[RecordOut])
def list_records(
    zone_id: str,
    search: str = Query(default=""),
    type: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    get_owned_zone(db, zone_id, current_user)

    query = db.query(Record).filter(Record.zone_id == zone_id)
    if search:
        query = query.filter(Record.name.ilike(f"%{search}%"))
    if type:
        query = query.filter(Record.type == type)

    total = query.count()
    records = (
        query.order_by(Record.created_at.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return PaginatedResponse[RecordOut](items=records, total=total, page=page, page_size=page_size)


@router.post("", response_model=RecordOut, status_code=status.HTTP_201_CREATED)
def create_record(
    zone_id: str,
    payload: RecordCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    get_owned_zone(db, zone_id, current_user)
    _check_cname_conflict(db, zone_id, payload.name, payload.type)

    record = Record(
        id=generate_record_id(),
        zone_id=zone_id,
        name=payload.name,
        type=payload.type,
        ttl=payload.ttl,
        value=payload.value,
        priority=payload.priority,
        weight=payload.weight,
        port=payload.port,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


@router.patch("/{record_id}", response_model=RecordOut)
def update_record(
    zone_id: str,
    record_id: str,
    payload: RecordUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    get_owned_zone(db, zone_id, current_user)
    record = _get_owned_record(db, zone_id, record_id)

    updates = payload.model_dump(exclude_unset=True)
    merged_type = updates.get("type", record.type)
    merged_name = updates.get("name", record.name)
    merged_value = updates.get("value", record.value)
    merged_priority = updates.get("priority", record.priority)
    merged_weight = updates.get("weight", record.weight)
    merged_port = updates.get("port", record.port)

    try:
        validate_record_type_fields(merged_type, merged_value, merged_priority, merged_weight, merged_port)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc))

    _check_cname_conflict(db, zone_id, merged_name, merged_type, exclude_record_id=record.id)

    for field, value in updates.items():
        setattr(record, field, value)
    db.commit()
    db.refresh(record)
    return record


@router.delete("/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_record(
    zone_id: str,
    record_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    get_owned_zone(db, zone_id, current_user)
    record = _get_owned_record(db, zone_id, record_id)
    db.delete(record)
    db.commit()
