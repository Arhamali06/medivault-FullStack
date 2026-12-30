"""python -m app.try_file report.pdf: shows what the service reads and suggests, without starting it.

With --summary it also writes a summary, for which the text shown goes to the language model.
"""

import asyncio
import sys
import time
from pathlib import Path

from app.config import get_settings
from app.llm import ModelProblem
from app.reader import UnreadableFile, read_file
from app.redact import medical_text
from app.suggest import suggest
from app.summarize import summarize

if __name__ == "__main__":
    names = [word for word in sys.argv[1:] if word != "--summary"]
    if len(names) != 1 or not Path(names[0]).is_file():
        sys.exit('Use it like this: python -m app.try_file "C:\\folder\\report.pdf" --summary')
    sys.stdout.reconfigure(encoding="utf-8")
    start = time.perf_counter()
    try:
        document = read_file(Path(names[0]).read_bytes())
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
    text = medical_text([page.text for page in document.pages], [])
    print(f"\n--- What a language model may see ---\n{text or '(nothing medical was recognised)'}")
    if "--summary" in sys.argv and text:
        if not get_settings().can_summarize:
            sys.exit("\nThere is no LLM_API_KEY in ai-service/.env yet.")
        try:
            summary, findings, _ = asyncio.run(summarize(text, get_settings()))
        except ModelProblem as error:
            sys.exit(f"\nThe language model did not give a usable answer: {error.code}")
        print("\n--- Summary ---", summary, *(f"- {finding}" for finding in findings), sep="\n")
    print(f"\nDone in {time.perf_counter() - start:.1f} seconds.")
