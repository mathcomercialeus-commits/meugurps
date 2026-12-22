begin;
create table public.profiles (
 id uuid primary key references auth.users on delete cascade,
 name text, avatar_url text, role text not null default 'player' check(role in ('master','player'))
);
create function public.hexa_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,name) values(new.id,left(new.raw_user_meta_data->>'name',100));
 return new;
end $$;
revoke execute on function public.hexa_profile() from public,anon,authenticated;
create trigger hexa_signup after insert on auth.users for each row execute function public.hexa_profile();
create table public.campaigns (
 id uuid primary key default gen_random_uuid(), name text not null, description text,
 created_by uuid references public.profiles on delete set null, created_at timestamptz default now()
);
create table public.characters (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles on delete cascade,
 campaign_id uuid references public.campaigns on delete set null, is_npc boolean default false,
 data jsonb not null, created_at timestamptz default now(), last_edited_at timestamptz default now()
);
create table public.audit_logs (
 id uuid primary key default gen_random_uuid(), character_id uuid not null references public.characters on delete cascade,
 user_id uuid references public.profiles on delete set null, field text, old_value jsonb, new_value jsonb, created_at timestamptz default now()
);
create table public.dice_rolls (
 id text primary key, user_id uuid references public.profiles on delete set null,
 character_name text, test_name text, dice_type text, rolls jsonb, total numeric, modifier numeric,
 is_damage boolean, target_nh numeric, result_type text, detail text, created_at timestamptz default now()
);
create index on public.characters(user_id);
create index on public.audit_logs(character_id);
create index on public.dice_rolls(created_at);
alter table public.profiles enable row level security;
alter table public.characters enable row level security;
alter table public.campaigns enable row level security;
alter table public.audit_logs enable row level security;
alter table public.dice_rolls enable row level security;
revoke all on public.profiles, public.characters, public.campaigns, public.audit_logs, public.dice_rolls from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant select,insert,update,delete on public.characters,public.campaigns to authenticated;
grant select,insert on public.audit_logs to authenticated;
grant select,insert,delete on public.dice_rolls to authenticated;
create policy self on public.profiles for select to authenticated using(id=auth.uid());
create function public.hexa_master() returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select from public.profiles where id=auth.uid() and role='master')
$$;
revoke execute on function public.hexa_master() from public,anon;
grant execute on function public.hexa_master() to authenticated;
create policy read_campaigns on public.campaigns for select to authenticated using(true);
create policy manage_campaigns on public.campaigns to authenticated using(public.hexa_master()) with check(public.hexa_master());
create policy sheets on public.characters to authenticated using(public.hexa_master() or (user_id=auth.uid() and not is_npc))
 with check(public.hexa_master() or (user_id=auth.uid() and not is_npc));
create policy read_logs on public.audit_logs for select to authenticated using(exists(select from public.characters where id=character_id));
create policy add_logs on public.audit_logs for insert to authenticated with check(user_id=auth.uid() and exists(select from public.characters where id=character_id));
create policy history on public.dice_rolls for select to authenticated using(true);
create policy roll on public.dice_rolls for insert to authenticated with check(user_id=auth.uid());
create policy clear_history on public.dice_rolls for delete to authenticated using(public.hexa_master());
commit;
