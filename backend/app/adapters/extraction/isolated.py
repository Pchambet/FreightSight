"""Reading a stranger's PDF, in a process of its own.

The public site's « Essayer » page reads an invoice for someone who has no account: the file comes
from anybody. A PDF built to burn a processor or to fill the memory would otherwise take the API down,
and the customers' screens with it. So the reading runs in a child process that has a few seconds, a
bounded memory, none of the application's environment (no database, no key), and that is killed when
it overruns.

Nothing is kept: the bytes go in by a pipe, the reading comes out by another, and neither is logged.
"""

from __future__ import annotations

import json
import logging
import subprocess
import sys
from pathlib import Path

from app.domain.invoices.ports import ExtractionContext, ExtractionFailed, ExtractionInput, FreightInvoice

logger = logging.getLogger(__name__)

SECONDS = 12
MEMORY_BYTES = 768 * 1024 * 1024
#: A forwarder's invoice is one to three pages. Past this, it is another document.
MAX_PAGES = 15

_ROOT = Path(__file__).resolve().parents[3]


def read_isolated(content: bytes, seconds: float = SECONDS) -> FreightInvoice:
    """The reading of one PDF, or `ExtractionFailed` with a code the screen can explain."""
    try:
        done = subprocess.run(
            [sys.executable, "-m", "app.adapters.extraction.isolated"],
            input=content,
            capture_output=True,
            timeout=seconds,
            cwd=_ROOT,
            env={"PYTHONPATH": str(_ROOT), "PYTHONDONTWRITEBYTECODE": "1"},
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise ExtractionFailed("This PDF takes too long to read", code="UNREADABLE_PDF") from exc
    try:
        answer = json.loads(done.stdout)
    except ValueError as exc:
        # The child died: out of memory, killed, or a bug. Its stderr may quote the file, so only the
        # exit code is kept.
        logger.warning("isolated reading ended without an answer", extra={"returncode": done.returncode})
        raise ExtractionFailed("This PDF could not be read", code="UNREADABLE_PDF") from exc
    if "code" in answer:
        raise ExtractionFailed(answer["message"], code=answer["code"])
    return FreightInvoice.model_validate(answer["reading"])


def _limit_this_process() -> None:
    import resource

    resource.setrlimit(resource.RLIMIT_CPU, (SECONDS, SECONDS))
    if sys.platform == "linux":  # macOS refuses an address-space limit; production is Linux
        resource.setrlimit(resource.RLIMIT_AS, (MEMORY_BYTES, MEMORY_BYTES))


def _answer(content: bytes) -> dict[str, object]:
    import io

    from pypdf import PdfReader

    from app.adapters.extraction.regex_extractor import RegexExtractor

    try:
        try:
            pages = len(PdfReader(io.BytesIO(content)).pages)
        except Exception as exc:
            raise ExtractionFailed("This PDF could not be read", code="UNREADABLE_PDF") from exc
        if pages > MAX_PAGES:
            raise ExtractionFailed(f"This PDF has {pages} pages", code="TOO_MANY_PAGES")
        document = ExtractionInput(content, "application/pdf")
        reading = RegexExtractor().extract(document, ExtractionContext(base_currency="EUR"))
        return {"reading": reading.model_dump(mode="json")}
    except ExtractionFailed as exc:
        return {"code": exc.code, "message": exc.message}


if __name__ == "__main__":
    _limit_this_process()
    # pypdf warns on stdout for some files; the answer must be the only thing written there.
    out, sys.stdout = sys.stdout, sys.stderr
    out.write(json.dumps(_answer(sys.stdin.buffer.read())))
