-- ============================================================================
-- 需 Eason 同意後才套用到線上 Supabase（kidzania-passport）。
-- AI-39：keepalive() 改為真正讀寫一張只給保活用的小表。
-- 只含保活相關變更，可重複執行（idempotent）；不要重跑整份 schema.sql。
-- 在 Supabase 後台 SQL Editor 貼上執行。
-- ============================================================================

create table if not exists public.keepalive (
  id integer primary key default 1 check (id = 1),
  last_ping timestamptz not null default now()
);
insert into public.keepalive (id) values (1) on conflict (id) do nothing;
alter table public.keepalive enable row level security; -- 不建立任何 policy：REST 直接存取一律拒絕
revoke all on public.keepalive from public, anon, authenticated;

create or replace function public.keepalive()
returns integer language plpgsql volatile security definer set search_path = public as $$
begin
  update public.keepalive set last_ping = now() where id = 1;
  if not found then
    insert into public.keepalive (id) values (1) on conflict (id) do update set last_ping = now();
  end if;
  perform 1 from public.keepalive where id = 1; -- 明確讀取資料表
  return 1;
end;
$$;

revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
