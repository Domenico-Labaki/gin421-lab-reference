CREATE TABLE night_runs(id TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players(id), started INTEGER NOT NULL, tick INTEGER NOT NULL, state TEXT NOT NULL, finished INTEGER NOT NULL DEFAULT 0, digest TEXT);
CREATE INDEX night_runs_age ON night_runs(started);
CREATE TABLE night_scores(player TEXT PRIMARY KEY REFERENCES players(id), best INTEGER NOT NULL, achieved INTEGER NOT NULL);
CREATE INDEX night_ranking ON night_scores(best DESC,achieved,player);
CREATE TRIGGER save_night_score AFTER UPDATE OF finished ON night_runs
WHEN NEW.finished>0 AND OLD.finished=0
BEGIN
 INSERT INTO night_scores(player,best,achieved) VALUES(NEW.player,json_extract(NEW.state,'$.score'),NEW.finished)
 ON CONFLICT(player) DO UPDATE SET best=excluded.best,achieved=excluded.achieved WHERE excluded.best>night_scores.best;
END;
