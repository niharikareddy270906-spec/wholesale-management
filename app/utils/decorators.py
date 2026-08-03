from functools import wraps

from flask import jsonify
from flask_jwt_extended import get_jwt, verify_jwt_in_request


def roles_required(*allowed_roles):
    """Restrict a route to one or more roles.

    Usage:
        @roles_required("admin", "manager")
        def some_view():
            ...

    Must be used together with a valid JWT (i.e. after @jwt_required(),
    or it will call verify_jwt_in_request() itself).
    """

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            claims = get_jwt()
            role = claims.get("role")
            if role not in allowed_roles:
                return (
                    jsonify(
                        {
                            "error": "Forbidden: you do not have permission to "
                            "access this resource."
                        }
                    ),
                    403,
                )
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def any_authenticated_user(fn):
    """Just require a valid JWT, any role allowed."""

    @wraps(fn)
    def wrapper(*args, **kwargs):
        verify_jwt_in_request()
        return fn(*args, **kwargs)

    return wrapper
