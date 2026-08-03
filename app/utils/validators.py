import re

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def is_valid_email(email: str) -> bool:
    if not email or not isinstance(email, str):
        return False
    return bool(EMAIL_REGEX.match(email.strip()))


def is_valid_password(password: str) -> bool:
    if not password or not isinstance(password, str):
        return False
    return len(password) >= 6


def missing_fields(data: dict, required: list) -> list:
    """Return a list of required field names that are missing or blank."""
    missing = []
    for field in required:
        value = data.get(field) if data else None
        if value is None or (isinstance(value, str) and not value.strip()):
            missing.append(field)
    return missing
