-- Fishstream · Chặng 7: lưu trạng thái kế hoạch của từng người dùng.
-- Chạy trong Supabase Dashboard → SQL Editor. Chạy lại an toàn (idempotent).

create table if not exists public.user_states (
  user_id    uuid        primary key references auth.users (id) on delete cascade,
  state_json jsonb       not null,
  version    integer     not null default 1 check (version >= 1),
  updated_at timestamptz not null default now()
);

comment on table public.user_states is
  'Bản lưu kế hoạch Fishstream của mỗi tài khoản. version dùng cho khóa lạc quan khi nhiều tab hoặc thiết bị cùng ghi.';

-- Cấp quyền tường minh, kể cả khi dự án đã từng tự cấp quyền mặc định cho bảng mới.
revoke all privileges on table public.user_states from public, anon, authenticated, service_role;
grant select, insert, update on table public.user_states to authenticated, service_role;

-- updated_at luôn do máy chủ đặt khi cập nhật.
create or replace function public.user_states_touch()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists user_states_touch on public.user_states;
create trigger user_states_touch
  before update on public.user_states
  for each row execute function public.user_states_touch();

-- Row Level Security: mỗi auth.uid() chỉ đọc và ghi đúng dòng của chính mình.
alter table public.user_states enable row level security;

drop policy if exists "user_states_select_own" on public.user_states;
create policy "user_states_select_own" on public.user_states
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "user_states_insert_own" on public.user_states;
create policy "user_states_insert_own" on public.user_states
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "user_states_update_own" on public.user_states;
create policy "user_states_update_own" on public.user_states
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "user_states_delete_own" on public.user_states;
create policy "user_states_delete_own" on public.user_states
  for delete to authenticated using (user_id = auth.uid());
