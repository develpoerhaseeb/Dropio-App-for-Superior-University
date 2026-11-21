from app.core.config import settings

TWO_PART_ACADEMIC_SUFFIXES = (
    ".edu.pk",
    ".ac.pk",
    ".ac.uk",
    ".edu.au",
    ".ac.in",
    ".edu.in",
)


def derive_university_domain(email: str) -> str:
    """Derive normalized university domain from academic email.

    Rule from spec:
    lowercase host after @; if it has 2 or fewer labels keep it;
    if it ends with a two-part academic suffix (.edu.pk, .ac.uk, ...) and has 3 or
    more labels take the last 3; otherwise take the last 2.

    Examples:
    student@seecs.nust.edu.pk -> nust.edu.pk
    ali@fast.edu.pk -> fast.edu.pk
    alice@cs.harvard.edu -> harvard.edu
    a@ox.ac.uk -> ox.ac.uk
    """
    if "@" not in email:
        return ""
    host = email.split("@")[-1].strip().lower().rstrip(".")
    labels = host.split(".")
    if len(labels) <= 2:
        return host

    for sfx in TWO_PART_ACADEMIC_SUFFIXES:
        if host.endswith(sfx) and len(labels) >= 3:
            return ".".join(labels[-3:])

    return ".".join(labels[-2:])


def is_academic_email(email: str) -> bool:
    """Check if email ends with one of the configured academic suffixes.

    In APP_ENV=dev with ALLOW_ANY_EMAIL=true, any email is accepted.
    """
    if "@" not in email:
        return False
    if settings.APP_ENV == "dev" and settings.ALLOW_ANY_EMAIL:
        return True
    host = email.split("@")[-1].strip().lower()
    return any(
        host.endswith(sfx.lstrip(".")) or host.endswith(sfx)
        for sfx in settings.ACADEMIC_SUFFIXES
    )

