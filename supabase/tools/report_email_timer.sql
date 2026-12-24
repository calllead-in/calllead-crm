-- OPTIONAL: send at the chosen time (checked every 15 minutes) instead of once a day around 9 AM.
-- Replace YOUR_CRON_SECRET with the CRON_SECRET value set in Vercel, then run in the Supabase SQL editor.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('calllead-report-emails', '*/15 * * * *', $$
  select net.http_get(
    url := 'https://www.calllead.in/api/cron/report-emails',
    headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET'),
    timeout_milliseconds := 60000
  );
$$);
