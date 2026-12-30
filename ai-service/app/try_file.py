"""python -m app.try_file report.pdf: shows what the service reads in a file, without starting it."""

import sys
import time
from pathlib import Path

from app.reader import UnreadableFile, read_file

if __name__ == "__main__":
    if len(sys.argv) != 2 or not Path(sys.argv[1]).is_file():
        sys.exit('Use it like this: python -m app.try_file "C:\\folder\\report.pdf"')
    sys.stdout.reconfigure(encoding="utf-8")
    start = time.perf_counter()
    try:
        document = read_file(Path(sys.argv[1]).read_bytes())
    except UnreadableFile as error:
        sys.exit(error.message)
    for page in document.pages:
        how = "text in the PDF" if page.method == "text" else f"OCR, {page.confidence:.0%} sure"
        print(
            f"\n--- Page {page.number} of {document.page_count} ({how}) ---\n{page.text or '(no text found)'}"
        )
    print(f"\nRead in {time.perf_counter() - start:.1f} seconds.")
