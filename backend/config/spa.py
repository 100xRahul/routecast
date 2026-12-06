from django.conf import settings
from django.http import FileResponse, Http404, HttpRequest
from django.views.decorators.http import require_safe

# The service worker's own file must revalidate on every load or a browser keeps running a stale
# precache manifest; its precached assets are content-hashed and stay cacheable.
_REVALIDATED = {"/index.html", "/sw.js"}


def add_headers(headers: dict[str, str], _path: str, url: str) -> None:
    if url in _REVALIDATED:
        headers["Cache-Control"] = "no-cache"


@require_safe
def index(_request: HttpRequest) -> FileResponse:
    """Serve the SPA shell for any non-file path; the app restores trips from the query string."""
    page = settings.FRONTEND_DIST_DIR / "index.html"
    if not page.is_file():
        raise Http404
    response = FileResponse(page.open("rb"), content_type="text/html; charset=utf-8")
    response["Cache-Control"] = "no-cache"
    return response
