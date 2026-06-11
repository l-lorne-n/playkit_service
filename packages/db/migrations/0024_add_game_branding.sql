-- Game branding assets for login / consent contexts.
-- icon_url: square logo; promo_image_url: key art shown on the sign-in hero panel.
ALTER TABLE games ADD COLUMN IF NOT EXISTS icon_url text;
ALTER TABLE games ADD COLUMN IF NOT EXISTS promo_image_url text;
