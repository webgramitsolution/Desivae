
UPDATE public.site_settings 
SET value = jsonb_set(value, '{logoUrl}', '"/cdn/desivae-logo-transparent.png"') 
WHERE key = 'store';
