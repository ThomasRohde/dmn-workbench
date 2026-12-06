"""Copy prototype practice data into the preview's files, keeping all existing data."""
import json
import os
import sqlite3
import sys
import tempfile
from pathlib import Path


def publish(path, content):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as handle:
        temp = Path(handle.name)
        handle.write(content.encode("utf-8"))
    try:
        try:
            os.link(temp, path)
            print("Created", path)
        except FileExistsError:
            print("Kept existing", path)
    finally:
        temp.unlink()


def migrate(folder):
    database = (folder / "loan.sqlite").resolve()
    with sqlite3.connect(database.as_uri() + "?mode=ro", uri=True) as db:
        db.execute("BEGIN")
        model = db.execute("SELECT xml FROM sample WHERE id = 1").fetchone()
        if not model:
            raise ValueError("The prototype database contains no practice copy")
        recent = []
        if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='recent'").fetchone():
            recent = [row[0] for row in db.execute("SELECT path FROM recent ORDER BY id DESC LIMIT 10")]
    publish(folder / "loan-pre-approval.dmn", model[0])
    publish(folder / "recent.json", json.dumps(recent, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    migrate(Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / ".dmn-workbench" / "chatgpt")
