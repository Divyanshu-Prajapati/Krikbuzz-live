-- Keep every existing message. Old clients can continue posting just {text}.
ALTER TABLE chat ADD COLUMN client_id uuid;
CREATE UNIQUE INDEX chat_retry_key ON chat (match_id, user_id, client_id)
  WHERE client_id IS NOT NULL;
CREATE INDEX chat_match_cursor ON chat (match_id, id);
