-- Malaysia billing defaults. Run once.
-- SST is off on new bills until the shop switches it on in Store Settings.
ALTER TABLE public.store_settings ALTER COLUMN bill_type SET DEFAULT 'non_gst';
ALTER TABLE public.store_settings ALTER COLUMN gst_rate  SET DEFAULT 6;
UPDATE public.store_settings SET bill_type = 'non_gst', gst_rate = 6, gst_default = false WHERE id = 1;
