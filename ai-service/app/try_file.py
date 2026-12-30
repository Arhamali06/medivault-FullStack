"""python -m app.try_file report.pdf: shows what the service reads and suggests, without starting it."""

import sys
import time
from pathlib import Path

from app.reader import UnreadableFile, read_file
from app.suggest import suggest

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
    details = suggest(document.pages[0].text if document.pages else "")
    print("\n--- Suggested details ---")
    for name, value in vars(details).items():
        print(f"{name.replace('_', ' '):12} {value or '(not sure)'}")
    print(f"\nRead in {time.perf_counter() - start:.1f} seconds.")
