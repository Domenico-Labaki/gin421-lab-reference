CREATE TABLE players(id TEXT PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE NOT NULL, created INTEGER NOT NULL);
CREATE TABLE passkeys(id TEXT PRIMARY KEY, player TEXT NOT NULL UNIQUE REFERENCES players(id), pub TEXT NOT NULL, counter INTEGER NOT NULL);
CREATE TABLE sessions(hash TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players(id), expires INTEGER NOT NULL);
CREATE INDEX sessions_player ON sessions(player);
CREATE INDEX sessions_expire ON sessions(expires);
CREATE TABLE recovery_keys(hash TEXT PRIMARY KEY, player TEXT NOT NULL UNIQUE REFERENCES players(id));
CREATE TABLE challenges(id TEXT PRIMARY KEY, kind TEXT NOT NULL, player TEXT, name TEXT, challenge TEXT NOT NULL, recovery TEXT, expires INTEGER NOT NULL);
CREATE INDEX challenge_expire ON challenges(expires);
CREATE TABLE game_runs(id TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players(id), started INTEGER NOT NULL, tick INTEGER NOT NULL, state TEXT NOT NULL, finished INTEGER NOT NULL DEFAULT 0, digest TEXT);
CREATE INDEX runs_age ON game_runs(started);
CREATE TABLE scores(player TEXT PRIMARY KEY REFERENCES players(id), best INTEGER NOT NULL, achieved INTEGER NOT NULL);
CREATE INDEX ranking ON scores(best DESC,achieved,player);
CREATE TRIGGER save_score AFTER UPDATE OF finished ON game_runs
WHEN NEW.finished>0 AND OLD.finished=0
BEGIN
 INSERT INTO scores(player,best,achieved) VALUES(NEW.player,json_extract(NEW.state,'$.score'),NEW.finished)
 ON CONFLICT(player) DO UPDATE SET best=excluded.best,achieved=excluded.achieved WHERE excluded.best>scores.best;
END;
