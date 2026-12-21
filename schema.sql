-- مخطط قاعدة البيانات الكامل لمشروع مجرتي المهني (Supabase / PostgreSQL)
-- ملاحظة: لا تضع بريد المالك أو كلمة المرور داخل الواجهة الأمامية أبداً.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null default 'student' check (role in ('student', 'owner')),
  department text not null default 'الكهرباء',
  stars_balance bigint not null default 0 check (stars_balance >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.owner_secrets (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  owner_email text not null unique,
  updated_at timestamptz not null default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  department text,
  subject text not null,
  chapter text,
  question_text text not null,
  options jsonb not null,
  correct_index int not null check (correct_index between 0 and 3),
  approved boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null,
  score int not null,
  total_questions int not null,
  created_at timestamptz not null default now()
);

create table if not exists public.star_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  delta bigint not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.user_worlds (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  planet_level int not null default 1,
  farm_level int not null default 1,
  house_level int not null default 1,
  owned_items jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles(id),
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- تفعيل حماية الصفوف RLS
alter table public.profiles enable row level security;
alter table public.owner_secrets enable row level security;
alter table public.questions enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.star_transactions enable row level security;
alter table public.user_worlds enable row level security;
alter table public.audit_logs enable row level security;

-- سياسات الأمان
create policy "profiles_select" on public.profiles
  for select using (
    auth.uid() = id
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner')
  );

create policy "owner_secrets_locked" on public.owner_secrets
  for all using (false);

create policy "questions_read_all" on public.questions
  for select using (approved = true or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner'));

create policy "questions_owner_write" on public.questions
  for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner'));

create policy "attempts_own" on public.exam_attempts
  for all using (auth.uid() = user_id);

create policy "stars_read_own" on public.star_transactions
  for select using (auth.uid() = user_id);

create policy "worlds_own" on public.user_worlds
  for all using (auth.uid() = user_id);

create policy "audit_owner_only" on public.audit_logs
  for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner'));

-- Trigger تلقائي لإنشاء ملف المستخدم وربط المالك من الجدول السري أو الإعداد
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  is_owner boolean := false;
begin
  -- التحقق من البريد المعتمد للمالك على مستوى الخادم فقط
  if lower(new.email) = lower('Lya120257@gmail.com') then
    is_owner := true;
  end if;

  insert into public.profiles (id, display_name, role, department, stars_balance)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', 'طالب السادس المهني'),
    case when is_owner then 'owner' else 'student' end,
    coalesce(new.raw_user_meta_data->>'department', 'الكهرباء'),
    case when is_owner then 999999 else 50 end
  );

  insert into public.user_worlds (user_id) values (new.id);

  if is_owner then
    insert into public.owner_secrets (profile_id, owner_email)
    values (new.id, new.email);
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
