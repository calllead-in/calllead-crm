-- Which coupons are advertised in the tenant admin's banner.
alter table public.coupons add column if not exists show_in_banner boolean not null default false;
update public.coupons set show_in_banner = true where upper(code) = 'NEWYEAR2027';
notify pgrst, 'reload schema';
