CREATE TABLE IF NOT EXISTS tts_voice_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  tts_voice_id uuid NOT NULL,
  owner_title_id text NOT NULL,
  owner_id text NOT NULL,
  created_by text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  deleted_at timestamp with time zone,
  CONSTRAINT tts_voice_links_tts_voice_id_fkey
    FOREIGN KEY (tts_voice_id) REFERENCES tts_voices(id) ON DELETE CASCADE,
  CONSTRAINT tts_voice_links_owner_title_id_fkey
    FOREIGN KEY (owner_title_id) REFERENCES titles(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_tts_voice_links_title_voice_active
  ON tts_voice_links USING btree (owner_title_id, tts_voice_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_tts_voice_links_owner_title
  ON tts_voice_links USING btree (owner_id, owner_title_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_tts_voice_links_voice
  ON tts_voice_links USING btree (tts_voice_id)
  WHERE deleted_at IS NULL;
