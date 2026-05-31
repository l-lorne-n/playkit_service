-- Allow 'tts' (text-to-speech) as a failover_events.model_type value.
--
-- Splitting voice models into STT (kept as 'transcription') and TTS introduces a
-- new model type. Any failover event logged for a TTS model would violate the
-- old CHECK constraint, which only permitted text/image/transcription/3d.
--
-- Postgres has no in-place ALTER for a CHECK; drop + re-add is the standard idiom.
-- Metadata-only change, no table rewrite.

-- Idempotent: DROP with IF EXISTS handles re-runs.
ALTER TABLE failover_events DROP CONSTRAINT IF EXISTS failover_events_model_type_check;
ALTER TABLE failover_events
  ADD CONSTRAINT failover_events_model_type_check
  CHECK ((model_type)::text = ANY ((ARRAY['text'::character varying, 'image'::character varying, 'transcription'::character varying, 'tts'::character varying, '3d'::character varying])::text[]));
