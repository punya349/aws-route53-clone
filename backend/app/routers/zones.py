"""Hosted zones routes."""
import json
import random
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from pydantic import ValidationError
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import HostedZone, Record, User
from app.schemas import (
    HostedZoneCreate,
    HostedZoneOut,
    HostedZoneUpdate,
    ImportSummary,
    PaginatedResponse,
    RecordCreate,
    RecordOut,
)
from app.utils import generate_record_id, generate_zone_id

MAX_IMPORT_BYTES = 1024 * 1024  # 1MB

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


def _format_soa_record(record: Record) -> str:
    primary_ns, hostmaster, serial, refresh, retry, expire, minimum = record.value.split()
    return (
        f"{record.name}\t{record.ttl}\tIN\tSOA\t{primary_ns} {hostmaster} (\n"
        f"\t\t\t\t\t{serial}\t; serial\n"
        f"\t\t\t\t\t{refresh}\t; refresh\n"
        f"\t\t\t\t\t{retry}\t; retry\n"
        f"\t\t\t\t\t{expire}\t; expire\n"
        f"\t\t\t\t\t{minimum} )\t; minimum"
    )


def _format_ns_lines(record: Record) -> list[str]:
    # The auto-created apex NS record stores all 4 nameservers newline-joined
    # in one row; a delegation NS record a user creates has just one. Either
    # way, BIND syntax wants one "NS <value>" line per nameserver.
    nameservers = [ns for ns in record.value.split("\n") if ns]
    return [f"{record.name}\t{record.ttl}\tIN\tNS\t{ns}" for ns in nameservers]


def _format_record_value(record: Record) -> str:
    if record.type == "MX":
        return f"{record.priority} {record.value}"
    if record.type == "SRV":
        return f"{record.priority} {record.weight} {record.port} {record.value}"
    if record.type == "TXT":
        # TXT values are DNS character-strings and must be quoted in zone
        # file syntax, or a value containing spaces parses as multiple fields.
        return '"{}"'.format(record.value.replace('"', '\\"'))
    # CAA's value is already stored pre-composed as `<flag> <tag> "<value>"`
    # by the record form, which is exactly BIND's own CAA syntax.
    return record.value


def _format_bind_zone(zone: HostedZone, records: list[Record]) -> str:
    soa_records = [r for r in records if r.type == "SOA"]
    ns_records = sorted((r for r in records if r.type == "NS"), key=lambda r: r.name)
    other_records = sorted(
        (r for r in records if r.type not in ("SOA", "NS")),
        key=lambda r: (r.name, r.type, r.value),
    )

    lines = [f"$ORIGIN {zone.name}", "$TTL 300", ""]
    lines.extend(_format_soa_record(r) for r in soa_records)
    for r in ns_records:
        lines.extend(_format_ns_lines(r))
    lines.extend(f"{r.name}\t{r.ttl}\tIN\t{r.type}\t{_format_record_value(r)}" for r in other_records)

    return "\n".join(lines) + "\n"


@router.get("/{zone_id}/export")
def export_zone(
    zone_id: str,
    format: Literal["bind", "json"] = Query(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    zone = get_owned_zone(db, zone_id, current_user)
    records = db.query(Record).filter(Record.zone_id == zone.id).all()
    filename_stem = zone.name.rstrip(".")

    if format == "bind":
        content = _format_bind_zone(zone, records)
        return Response(
            content=content,
            media_type="text/plain",
            headers={"Content-Disposition": f'attachment; filename="{filename_stem}.zone"'},
        )

    payload = {
        "zone": _to_zone_out(db, zone).model_dump(mode="json"),
        "records": [RecordOut.model_validate(r).model_dump(mode="json") for r in records],
    }
    return Response(
        content=json.dumps(payload, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{filename_stem}.json"'},
    )


def _check_cname_conflict(
    db: Session,
    zone_id: str,
    name: str,
    record_type: str,
    exclude_record_id: str | None = None,
) -> None:
    # Duplicated from routers/records.py rather than imported, since records.py
    # already imports get_owned_zone from this module — importing back would
    # create a circular import.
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


def _format_validation_error(exc: ValidationError) -> str:
    msg = exc.errors()[0]["msg"]
    prefix = "Value error, "
    return msg[len(prefix):] if msg.startswith(prefix) else msg


def _parse_bind_zone(content: str) -> tuple[list[dict], int, list[dict]]:
    """Parses BIND zone file text into importable record dicts.

    Returns (records, ns_soa_skipped_count, errors). Each record dict has
    name/type/ttl/value/priority/weight/port keys ready for RecordCreate.
    $ORIGIN/$TTL directives are recognized but only used for context — every
    record line in our own export format carries its own explicit TTL.
    """
    records: list[dict] = []
    errors: list[dict] = []
    skipped = 0

    lines = content.splitlines()
    i = 0
    n = len(lines)

    while i < n:
        line_no = i + 1
        # Strip a trailing unquoted ';' comment.
        raw = lines[i]
        in_quotes = False
        comment_at = len(raw)
        for pos, ch in enumerate(raw):
            if ch == '"':
                in_quotes = not in_quotes
            elif ch == ";" and not in_quotes:
                comment_at = pos
                break
        stripped = raw[:comment_at].strip()

        if not stripped or stripped.startswith("$ORIGIN") or stripped.startswith("$TTL"):
            i += 1
            continue

        tokens = stripped.split()
        if len(tokens) < 5 or not tokens[1].isdigit() or tokens[2].upper() != "IN":
            errors.append(
                {
                    "line": line_no,
                    "reason": "Expected '<name> <ttl> IN <type> <value>' format",
                }
            )
            i += 1
            continue

        name, ttl, record_type = tokens[0], int(tokens[1]), tokens[3].upper()
        value_tokens = tokens[4:]

        if record_type == "SOA":
            skipped += 1
            value_part = " ".join(value_tokens)
            if "(" in value_part and ")" not in value_part:
                i += 1
                while i < n and ")" not in lines[i]:
                    i += 1
                i += 1
            else:
                i += 1
            continue

        if record_type == "NS":
            skipped += 1
            i += 1
            continue

        priority = weight = port = None
        if record_type == "MX":
            if len(value_tokens) < 2 or not value_tokens[0].isdigit():
                errors.append(
                    {"line": line_no, "reason": "MX record requires '<priority> <target>'"}
                )
                i += 1
                continue
            priority = int(value_tokens[0])
            value = " ".join(value_tokens[1:])
        elif record_type == "SRV":
            if len(value_tokens) < 4 or not all(t.isdigit() for t in value_tokens[:3]):
                errors.append(
                    {
                        "line": line_no,
                        "reason": "SRV record requires '<priority> <weight> <port> <target>'",
                    }
                )
                i += 1
                continue
            priority, weight, port = (int(value_tokens[0]), int(value_tokens[1]), int(value_tokens[2]))
            value = " ".join(value_tokens[3:])
        elif record_type == "TXT":
            raw_value = " ".join(value_tokens)
            if len(raw_value) >= 2 and raw_value.startswith('"') and raw_value.endswith('"'):
                value = raw_value[1:-1].replace('\\"', '"')
            else:
                value = raw_value
        else:
            # A, AAAA, CNAME, PTR, CAA (CAA's value is already the composed
            # `<flag> <tag> "<value>"` string, which is exactly BIND syntax).
            value = " ".join(value_tokens)

        if not value:
            errors.append({"line": line_no, "reason": "Record is missing a value"})
            i += 1
            continue

        records.append(
            {
                "line": line_no,
                "name": name,
                "type": record_type,
                "ttl": ttl,
                "value": value,
                "priority": priority,
                "weight": weight,
                "port": port,
            }
        )
        i += 1

    return records, skipped, errors


@router.post("/{zone_id}/import", response_model=ImportSummary)
def import_zone(
    zone_id: str,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    zone = get_owned_zone(db, zone_id, current_user)

    raw = file.file.read(MAX_IMPORT_BYTES + 1)
    if len(raw) > MAX_IMPORT_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Import file exceeds the 1MB size limit",
        )

    try:
        content = raw.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Import file must be UTF-8 text"
        )

    parsed_records, ns_soa_skipped, errors = _parse_bind_zone(content)
    created = 0

    for item in parsed_records:
        try:
            payload = RecordCreate(
                name=item["name"],
                type=item["type"],
                ttl=item["ttl"],
                value=item["value"],
                priority=item["priority"],
                weight=item["weight"],
                port=item["port"],
            )
        except ValidationError as exc:
            errors.append({"line": item["line"], "reason": _format_validation_error(exc)})
            continue

        try:
            _check_cname_conflict(db, zone_id, payload.name, payload.type)
        except HTTPException as exc:
            errors.append({"line": item["line"], "reason": str(exc.detail)})
            continue

        record = Record(
            id=generate_record_id(),
            zone_id=zone.id,
            name=payload.name,
            type=payload.type,
            ttl=payload.ttl,
            value=payload.value,
            priority=payload.priority,
            weight=payload.weight,
            port=payload.port,
        )
        db.add(record)
        db.flush()  # so later lines in this same import see it for CNAME-conflict checks
        created += 1

    db.commit()

    return ImportSummary(created=created, skipped=ns_soa_skipped, errors=errors)
