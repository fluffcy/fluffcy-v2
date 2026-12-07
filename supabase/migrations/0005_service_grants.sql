-- The server (secret key) runs these after Stripe confirms a payment / on schedules.
grant execute on function public.mark_booking_paid(uuid, text, text, text) to service_role;
grant execute on function public.run_booking_jobs() to service_role;
grant execute on function public.booking_note(uuid, text) to service_role;
select jobname, schedule, active from cron.job;
