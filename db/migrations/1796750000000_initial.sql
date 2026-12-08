-- Up Migration

CREATE TABLE users (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         text NOT NULL,
  password_hash text NOT NULL
);
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TABLE words (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  word       text NOT NULL CHECK (word ~ '\S'),
  definition text NOT NULL CHECK (definition ~ '\S'),
  examples   text NOT NULL CHECK (examples ~ '\S'),
  synonyms   text NOT NULL DEFAULT '',
  word_key   text NOT NULL UNIQUE CHECK (word_key <> '')
);

CREATE TABLE phrases (
  id                integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type              text NOT NULL CHECK (type IN ('phrase', 'quote')),
  author            text NOT NULL DEFAULT '',
  phrase            text NOT NULL CHECK (phrase ~ '\S'),
  interpretation    text NOT NULL CHECK (interpretation ~ '\S'),
  unverified_author boolean NOT NULL DEFAULT false,
  phrase_key        text NOT NULL UNIQUE CHECK (phrase_key <> ''),
  CHECK (NOT unverified_author OR author <> '')
);

CREATE TABLE user_entry_stats (
  id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id        integer NOT NULL REFERENCES users ON DELETE CASCADE,
  word_id        integer REFERENCES words ON DELETE CASCADE,
  phrase_id      integer REFERENCES phrases ON DELETE CASCADE,
  starred        boolean NOT NULL DEFAULT false,
  score          smallint NOT NULL DEFAULT 0 CHECK (score BETWEEN 0 AND 100),
  last_practiced timestamptz,
  CHECK (num_nonnulls(word_id, phrase_id) = 1),
  CHECK (word_id IS NOT NULL OR (score = 0 AND last_practiced IS NULL)),
  UNIQUE (user_id, word_id),
  UNIQUE (user_id, phrase_id)
);
CREATE INDEX user_entry_stats_word_id ON user_entry_stats (word_id);
CREATE INDEX user_entry_stats_phrase_id ON user_entry_stats (phrase_id);

CREATE TABLE user_scores (
  user_id     integer PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  total_score integer NOT NULL DEFAULT 0 CHECK (total_score >= 0)
);

-- The shape connect-pg-simple expects.
CREATE TABLE session (
  sid    varchar PRIMARY KEY,
  sess   json NOT NULL,
  expire timestamp(6) NOT NULL
);
CREATE INDEX session_expire ON session (expire);

GRANT SELECT ON users TO whetstone_app;
GRANT SELECT, INSERT, UPDATE ON words, phrases, user_entry_stats, user_scores TO whetstone_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON session TO whetstone_app;

-- Down Migration

DROP TABLE session, user_scores, user_entry_stats, phrases, words, users;
