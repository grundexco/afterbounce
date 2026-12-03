begin;

-- Supabase Auth deletes the user's tracks during an account deletion. The trigger
-- needs to update their project even when the caller cannot read project tables.
-- Its empty search_path, fixed table references and restricted trigger ACL remain in force.
alter function public.ab_sync_project_order() security definer;

commit;
