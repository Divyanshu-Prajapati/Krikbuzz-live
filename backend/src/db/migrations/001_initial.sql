CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL, hash text NOT NULL,
 name text NOT NULL, role text NOT NULL DEFAULT 'fan' CHECK(role IN ('admin','fan')), created_at timestamptz DEFAULT now()
);
CREATE UNIQUE INDEX unique_email ON users(lower(email));
CREATE TABLE sessions (digest text PRIMARY KEY, user_id uuid REFERENCES users ON DELETE CASCADE, expires_at timestamptz NOT NULL);
CREATE TABLE teams(id text PRIMARY KEY, name text NOT NULL);
CREATE TABLE players(id text PRIMARY KEY,team_id text REFERENCES teams,name text NOT NULL,position int NOT NULL,UNIQUE(team_id,position));
CREATE TABLE matches (
 id text PRIMARY KEY, home text REFERENCES teams,away text REFERENCES teams, state jsonb NOT NULL,
 seq bigint NOT NULL DEFAULT 0 CHECK(seq>=0), event_no bigint NOT NULL DEFAULT 0, last_tick timestamptz
);
CREATE TABLE games(match_id text REFERENCES matches,game_no int,result text,created_at timestamptz DEFAULT now(),PRIMARY KEY(match_id,game_no));
CREATE TABLE innings(match_id text,game_no int,innings int CHECK(innings IN (1,2)),card jsonb NOT NULL,summary jsonb,
 PRIMARY KEY(match_id,game_no,innings),FOREIGN KEY(match_id,game_no) REFERENCES games);
CREATE TABLE deliveries(match_id text,seq bigint CHECK(seq>0),game_no int,innings int,over_no int CHECK(over_no BETWEEN 1 AND 20),
 striker text REFERENCES players,partner text REFERENCES players,bowler text REFERENCES players,ball jsonb NOT NULL,created_at timestamptz DEFAULT clock_timestamp(),
 PRIMARY KEY(match_id,seq),FOREIGN KEY(match_id,game_no,innings) REFERENCES innings);
CREATE INDEX game_feed ON deliveries(match_id,game_no,innings,seq);
CREATE TABLE predictions(match_id text,game_no int,innings int CHECK(innings IN (1,2)),over_no int CHECK(over_no BETWEEN 1 AND 20),user_id uuid REFERENCES users,
 bucket text NOT NULL CHECK(bucket IN ('0-5','6-10','11+')),points smallint CHECK(points IN(0,3,10)),actual int,void boolean DEFAULT false,created_at timestamptz DEFAULT now(),
 PRIMARY KEY(match_id,game_no,innings,over_no,user_id),FOREIGN KEY(match_id,game_no) REFERENCES games);
CREATE INDEX picks_by_user ON predictions(user_id,match_id,created_at DESC);
CREATE TABLE chat (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,match_id text REFERENCES matches,user_id uuid REFERENCES users,body text NOT NULL,created_at timestamptz DEFAULT clock_timestamp());
CREATE INDEX recent_chat ON chat(match_id,created_at DESC,id DESC);
CREATE TABLE attempts(user_id uuid REFERENCES users, sent_at timestamptz DEFAULT clock_timestamp());
CREATE INDEX rate_window ON attempts(user_id,sent_at);
CREATE TABLE jobs(match_id text,seq bigint,kind text CHECK(kind IN ('commentary','summary','push')),attempts int DEFAULT 0,
 available timestamptz DEFAULT now(),done timestamptz, outcome text,elapsed_ms integer,PRIMARY KEY(match_id,seq,kind),FOREIGN KEY(match_id,seq) REFERENCES deliveries);
CREATE INDEX ready ON jobs(available) WHERE done IS NULL;
-- The locked match row orders *all* events, including concurrent chat commits.
CREATE TABLE outbox(match_id text REFERENCES matches,version bigint,payload jsonb NOT NULL,created_at timestamptz DEFAULT now(),PRIMARY KEY(match_id,version));
CREATE TABLE subscriptions(endpoint text PRIMARY KEY,user_id uuid REFERENCES users,match_id text REFERENCES matches,subscription jsonb NOT NULL,created_at timestamptz DEFAULT now());
