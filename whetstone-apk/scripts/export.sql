-- Reads the collection and one user's stars and scores as the app's seed file.
-- Read only, and never touches password hashes. :'email' is set by export-data.ps1.
\set ON_ERROR_STOP on
SELECT json_build_object(
  'exportedAt', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'email', u.email,
  'totalScore', COALESCE((SELECT total_score FROM user_scores WHERE user_id = u.id), 0),
  'words', COALESCE((
    SELECT json_agg(json_build_object(
      'id', w.id, 'word', w.word, 'definition', w.definition,
      'examples', w.examples, 'synonyms', w.synonyms, 'word_key', w.word_key,
      'starred', COALESCE(s.starred, false), 'score', COALESCE(s.score, 0),
      'last_practiced', s.last_practiced
    ) ORDER BY w.id)
    FROM words w
    LEFT JOIN user_entry_stats s ON s.word_id = w.id AND s.user_id = u.id
  ), '[]'::json),
  'phrases', COALESCE((
    SELECT json_agg(json_build_object(
      'id', p.id, 'type', p.type, 'author', p.author, 'phrase', p.phrase,
      'interpretation', p.interpretation, 'unverified_author', p.unverified_author,
      'phrase_key', p.phrase_key, 'starred', COALESCE(s.starred, false)
    ) ORDER BY p.id)
    FROM phrases p
    LEFT JOIN user_entry_stats s ON s.phrase_id = p.id AND s.user_id = u.id
  ), '[]'::json)
)
FROM users u
WHERE lower(u.email) = lower(:'email');
