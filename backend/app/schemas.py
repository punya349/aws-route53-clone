"""Pydantic request/response schemas."""
import re
from datetime import datetime
from ipaddress import IPv4Address, IPv6Address
from typing import Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, field_validator, model_validator

ZoneType = Literal["public", "private"]
RecordType = Literal["A", "AAAA", "CNAME", "TXT", "MX", "NS", "PTR", "SRV", "CAA"]

_CAA_VALUE_RE = re.compile(r'^\d+\s+(issue|issuewild|iodef)\s+"[^"]*"$')


def normalize_dns_name(name: str) -> str:
    """Ensure a DNS name ends with a trailing dot (fully-qualified form).

    Enforced server-side (not just in the frontend form) so a client bug or a
    direct API call can't leave a relative-looking name in the DB.
    """
    name = name.strip()
    return name if name.endswith(".") else f"{name}."


def validate_record_type_fields(
    record_type: str,
    value: str,
    priority: int | None,
    weight: int | None,
    port: int | None,
) -> None:
    """Per-type field rules, shared by RecordCreate and the PATCH merge-and-revalidate flow."""
    if record_type == "A":
        try:
            IPv4Address(value)
        except ValueError:
            raise ValueError("value must be a valid IPv4 address for A records")
    elif record_type == "AAAA":
        try:
            IPv6Address(value)
        except ValueError:
            raise ValueError("value must be a valid IPv6 address for AAAA records")
    elif record_type == "MX":
        if priority is None:
            raise ValueError("priority is required for MX records")
    elif record_type == "SRV":
        if priority is None or weight is None or port is None:
            raise ValueError("priority, weight, and port are all required for SRV records")
    elif record_type == "CAA":
        if not _CAA_VALUE_RE.match(value):
            raise ValueError(
                'value must match the format: <flag> <tag> "<value>", '
                'e.g. 0 issue "ca.example.com"'
            )


class HostedZoneCreate(BaseModel):
    name: str
    type: ZoneType
    comment: str | None = None


class HostedZoneUpdate(BaseModel):
    type: ZoneType | None = None
    comment: str | None = None


class HostedZoneOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    type: ZoneType
    comment: str | None
    created_at: datetime
    record_count: int


class RecordCreate(BaseModel):
    name: str
    type: RecordType
    ttl: int = 300
    value: str
    priority: int | None = None
    weight: int | None = None
    port: int | None = None

    @field_validator("name")
    @classmethod
    def _normalize_name(cls, value: str) -> str:
        return normalize_dns_name(value)

    @model_validator(mode="after")
    def _validate_type_fields(self) -> "RecordCreate":
        validate_record_type_fields(self.type, self.value, self.priority, self.weight, self.port)
        return self


class RecordUpdate(BaseModel):
    name: str | None = None
    type: RecordType | None = None
    ttl: int | None = None
    value: str | None = None
    priority: int | None = None
    weight: int | None = None
    port: int | None = None

    @field_validator("name")
    @classmethod
    def _normalize_name(cls, value: str | None) -> str | None:
        return normalize_dns_name(value) if value is not None else None


class RecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    zone_id: str
    name: str
    type: str
    ttl: int
    value: str
    priority: int | None
    weight: int | None
    port: int | None
    created_at: datetime
    updated_at: datetime


class ImportLineError(BaseModel):
    line: int
    reason: str


class ImportSummary(BaseModel):
    created: int
    skipped: int
    errors: list[ImportLineError]


T = TypeVar("T")


class PaginatedResponse(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int
