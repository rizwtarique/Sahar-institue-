-- SAHAR INSTITUTE — Migration 0003: Strict Admin RBAC & Safe User Profile Trigger
-- Non-destructive, additive migration. Apply after 0001 and 0002.

-- 1. Harden is_admin() to verify either profiles.role = 'admin' OR server-controlled app_metadata.role = 'admin'
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  )
  or coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

-- 2. Automatically create a NON-ADMIN ('student') profile row when a new auth user signs up.
-- Public sign-ups can NEVER self-assign the 'admin' role.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  assigned_role text;
begin
  assigned_role := case
    when coalesce((new.raw_app_meta_data ->> 'role'), '') = 'admin' then 'admin'
    else 'student'
  end;

  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, 'User'), '@', 1)),
    assigned_role
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- 3. Prevent non-admins from escalating roles in public.profiles
drop policy if exists "Users update own non-role profile" on public.profiles;
create policy "Users update own non-role profile"
  on public.profiles for update
  using (id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (
      id = auth.uid()
      and role = (select role from public.profiles where id = auth.uid())
    )
  );

-- 4. Only admins can manually insert or delete profiles via API (service_role bypasses RLS for provisioning)
drop policy if exists "Only admins insert profiles" on public.profiles;
create policy "Only admins insert profiles"
  on public.profiles for insert
  with check (public.is_admin());

drop policy if exists "Only admins delete profiles" on public.profiles;
create policy "Only admins delete profiles"
  on public.profiles for delete
  using (public.is_admin());
