-- Record which SDK initiated a device-auth session (from X-SDK-Type header at
-- initiate time, server-side — not forgeable via the consent page) so the
-- consent UI can give SDK-specific guidance.
ALTER TABLE device_auth_sessions ADD COLUMN IF NOT EXISTS sdk_type varchar(32);
