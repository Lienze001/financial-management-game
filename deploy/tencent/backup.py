from contextlib import closing
import datetime
import os
import pathlib
import sqlite3
import tempfile

os.umask(0o077)
out = pathlib.Path('/var/backups/wmm')
stamp = datetime.datetime.now(datetime.timezone.utc).strftime('game-%Y%m%d-%H%M%S.sqlite')
with tempfile.TemporaryDirectory(dir=out) as work:
    target = pathlib.Path(work) / 'snapshot.sqlite'
    with closing(sqlite3.connect('file:/var/lib/wmm/game.sqlite?mode=ro', uri=True)) as src, \
            closing(sqlite3.connect(target)) as dest:
        src.backup(dest, pages=128)
        # The active game uses WAL. Each archive must stand alone as one file.
        if dest.execute('PRAGMA journal_mode=DELETE').fetchone()[0] != 'delete':
            raise RuntimeError('could not finalize backup')
    with closing(sqlite3.connect(target.as_uri() + '?mode=ro&immutable=1', uri=True)) as check:
        if check.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
            raise RuntimeError('backup integrity check failed')
        check.execute('SELECT code, data, version, created FROM rooms LIMIT 1').fetchone()
    os.replace(target, out / stamp)
for old in sorted(out.glob('game-*.sqlite'))[:-14]:
    old.unlink()
