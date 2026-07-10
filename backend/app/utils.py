"""ID generation utilities for AWS-style resource identifiers."""
import random
import string

_ALPHABET = string.ascii_uppercase + string.digits


def _random_suffix(length: int = 13) -> str:
    return "".join(random.choices(_ALPHABET, k=length))


def generate_zone_id() -> str:
    return "Z" + _random_suffix()


def generate_record_id() -> str:
    return "R" + _random_suffix()
