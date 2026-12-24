-- Tenant logo (small image stored as a data URL), set in Account Setup > Tenant Settings.
alter table public.tenants add column if not exists logo_data text;
notify pgrst, 'reload schema';
