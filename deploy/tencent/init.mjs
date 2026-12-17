import { closeSync, openSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const file = process.env.GAME_DB;
if (!file) throw Error('Set GAME_DB to a new SQLite file outside the web root');
process.umask(0o077);
// Exclusive creation prevents accidentally resetting an existing game.
closeSync(openSync(file, 'wx', 0o600));
const db = new DatabaseSync(file);
try {
    db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
    db.prepare('SELECT code, data, version, created FROM rooms LIMIT 1').get();
    console.log('Initialized an empty game database.');
} finally {
    db.close();
}
