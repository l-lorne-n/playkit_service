-- Revert failover_events.model_type CHECK to the pre-'tts' set.
--
-- NOTE: this will fail if any failover_events row already carries model_type='tts'.
-- Clear those rows first if you genuinely need to roll back.
ALTER TABLE failover_events DROP CONSTRAINT IF EXISTS failover_events_model_type_check;
ALTER TABLE failover_events
  ADD CONSTRAINT failover_events_model_type_check
  CHECK ((model_type)::text = ANY ((ARRAY['text'::character varying, 'image'::character varying, 'transcription'::character varying, '3d'::character varying])::text[]));
