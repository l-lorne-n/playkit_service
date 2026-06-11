CREATE TABLE IF NOT EXISTS tts_voices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  voice_id text NOT NULL,
  name varchar(120) NOT NULL,
  description text,
  source varchar(20) NOT NULL DEFAULT 'design',
  design_prompt text,
  base_model text NOT NULL DEFAULT 'minimax-speech-2.8-turbo',
  default_settings jsonb,
  preview_text text,
  preview_audio_hex text,
  preview_audio_format varchar(20) DEFAULT 'mp3',
  owner_title_id text NOT NULL,
  owner_id text NOT NULL,
  created_by text NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'active',
  activated_at timestamptz,
  activation_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT tts_voices_owner_title_id_fkey
    FOREIGN KEY (owner_title_id) REFERENCES titles(id) ON DELETE CASCADE,
  CONSTRAINT tts_voices_source_check CHECK (source IN ('design', 'clone')),
  CONSTRAINT tts_voices_status_check CHECK (status IN ('active', 'deleted', 'pending_activation'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_tts_voices_voice_id
  ON tts_voices USING btree (voice_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_tts_voices_title_name_active
  ON tts_voices USING btree (owner_title_id, name)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_tts_voices_owner_status
  ON tts_voices USING btree (owner_id, status);

CREATE INDEX IF NOT EXISTS idx_tts_voices_title_status
  ON tts_voices USING btree (owner_title_id, status);
