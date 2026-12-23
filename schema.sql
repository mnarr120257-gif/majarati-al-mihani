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
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select using (
    auth.uid() = id
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner')
  );

drop policy if exists "owner_secrets_locked" on public.owner_secrets;
create policy "owner_secrets_locked" on public.owner_secrets
  for all using (false);

drop policy if exists "questions_read_all" on public.questions;
create policy "questions_read_all" on public.questions
  for select using (approved = true or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner'));

drop policy if exists "questions_owner_write" on public.questions;
create policy "questions_owner_write" on public.questions
  for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner'));

drop policy if exists "attempts_own" on public.exam_attempts;
create policy "attempts_own" on public.exam_attempts
  for all using (auth.uid() = user_id);

drop policy if exists "stars_read_own" on public.star_transactions;
create policy "stars_read_own" on public.star_transactions
  for select using (auth.uid() = user_id);

drop policy if exists "worlds_own" on public.user_worlds;
create policy "worlds_own" on public.user_worlds
  for all using (auth.uid() = user_id);

drop policy if exists "audit_owner_only" on public.audit_logs;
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


-- ===== تحديث مجرتي المهني: صلاحيات آمنة، هدايا، جلسات تركيز ومتجر =====
-- نفّذ هذا الملف مرة واحدة بعد schema.sql من SQL Editor.

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'owner');
$$;

drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
for select using (auth.uid() = id or public.is_owner());

drop policy if exists "audit_owner_only" on public.audit_logs;
create policy "audit_owner_only" on public.audit_logs
for all using (public.is_owner()) with check (public.is_owner());

create table if not exists public.focus_settings (
  id int primary key default 1 check (id = 1),
  stars_per_hour int not null default 10 check (stars_per_hour between 1 and 100),
  cancel_fee int not null default 2 check (cancel_fee between 0 and 20),
  updated_at timestamptz not null default now()
);
insert into public.focus_settings(id) values(1) on conflict(id) do nothing;

create table if not exists public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  planned_minutes int not null check (planned_minutes between 1 and 360),
  studied_seconds int not null default 0,
  status text not null default 'active' check (status in ('active','completed','cancelled')),
  reward_stars bigint not null default 0,
  penalty_stars bigint not null default 0,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
create index if not exists focus_sessions_user_created on public.focus_sessions(user_id,started_at desc);

create table if not exists public.focus_store_items (
  id text primary key,
  title text not null,
  price_stars int not null default 0 check (price_stars >= 0),
  active boolean not null default true
);
insert into public.focus_store_items(id,title,price_stars) values
 ('focus_emerald','غابة الزمرد',0),
 ('focus_nebula','سديم المجرات',100),
 ('focus_ocean','هدوء المحيط',150),
 ('focus_golden','المدار الذهبي',200)
on conflict(id) do update set title=excluded.title, price_stars=excluded.price_stars;

alter table public.focus_settings enable row level security;
alter table public.focus_sessions enable row level security;
alter table public.focus_store_items enable row level security;

drop policy if exists "focus_settings_read" on public.focus_settings;
create policy "focus_settings_read" on public.focus_settings for select using (auth.uid() is not null);
drop policy if exists "focus_sessions_read_own" on public.focus_sessions;
create policy "focus_sessions_read_own" on public.focus_sessions for select using (auth.uid()=user_id or public.is_owner());
drop policy if exists "focus_store_read" on public.focus_store_items;
create policy "focus_store_read" on public.focus_store_items for select using (active=true);

create or replace function public.gift_stars_to_student(p_student_id uuid,p_amount bigint,p_reason text default 'هدية من المطور')
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare new_balance bigint;
begin
  if not public.is_owner() then raise exception 'غير مصرح: هذه الخاصية للمطور فقط'; end if;
  if p_amount is null or p_amount < 1 or p_amount > 1000000 then raise exception 'عدد النجوم غير صالح'; end if;
  if p_student_id = auth.uid() then raise exception 'لا يمكن إهداء النجوم إلى حساب المطور'; end if;
  update public.profiles set stars_balance=stars_balance+p_amount
   where id=p_student_id and role='student'
   returning stars_balance into new_balance;
  if new_balance is null then raise exception 'الطالب غير موجود'; end if;
  insert into public.star_transactions(user_id,delta,reason) values(p_student_id,p_amount,coalesce(p_reason,'هدية من المطور'));
  insert into public.audit_logs(actor_id,action,metadata)
   values(auth.uid(),'إهداء نجوم لطالب',jsonb_build_object('student_id',p_student_id,'amount',p_amount));
  return new_balance;
end;
$$;

create or replace function public.focus_start_session(p_planned_minutes int)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  if p_planned_minutes not between 1 and 360 then raise exception 'مدة الجلسة غير صالحة'; end if;
  insert into public.focus_sessions(user_id,planned_minutes)
   values(auth.uid(),p_planned_minutes) returning id into sid;
  return sid;
end;
$$;

create or replace function public.focus_complete_session(p_session_id uuid,p_studied_seconds int)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare s public.focus_sessions%rowtype; rate int; reward bigint;
begin
  select * into s from public.focus_sessions where id=p_session_id and user_id=auth.uid() for update;
  if not found then raise exception 'جلسة الدراسة غير موجودة'; end if;
  if s.status <> 'active' then raise exception 'تمت معالجة هذه الجلسة مسبقاً'; end if;
  if p_studied_seconds < s.planned_minutes*60 then raise exception 'لم يكتمل وقت الدراسة المطلوب'; end if;
  select stars_per_hour into rate from public.focus_settings where id=1;
  reward := greatest(1,floor((p_studied_seconds::numeric/3600)*coalesce(rate,10)))::bigint;
  update public.focus_sessions set status='completed',studied_seconds=p_studied_seconds,reward_stars=reward,ended_at=now() where id=p_session_id;
  if not public.is_owner() then
    update public.profiles set stars_balance=stars_balance+reward where id=auth.uid();
    insert into public.star_transactions(user_id,delta,reason) values(auth.uid(),reward,'إكمال جلسة تركيز');
  end if;
  return reward;
end;
$$;

create or replace function public.focus_cancel_session(p_session_id uuid)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare s public.focus_sessions%rowtype; fee int; deducted bigint := 0; balance_now bigint;
begin
  select * into s from public.focus_sessions where id=p_session_id and user_id=auth.uid() for update;
  if not found then raise exception 'جلسة الدراسة غير موجودة'; end if;
  if s.status <> 'active' then raise exception 'تمت معالجة هذه الجلسة مسبقاً'; end if;
  select cancel_fee into fee from public.focus_settings where id=1;
  if not public.is_owner() then
    select stars_balance into balance_now from public.profiles where id=auth.uid() for update;
    deducted := least(coalesce(balance_now,0),coalesce(fee,2));
    update public.profiles set stars_balance=greatest(0,stars_balance-deducted) where id=auth.uid();
    if deducted>0 then
      insert into public.star_transactions(user_id,delta,reason) values(auth.uid(),-deducted,'إلغاء جلسة تركيز');
    end if;
  end if;
  update public.focus_sessions set status='cancelled',penalty_stars=deducted,ended_at=now() where id=p_session_id;
  return deducted;
end;
$$;

create or replace function public.purchase_focus_item(p_item_id text)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare price int; balance_now bigint; new_balance bigint;
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  select price_stars into price from public.focus_store_items where id=p_item_id and active=true;
  if price is null then raise exception 'العنصر غير متاح'; end if;
  if exists(select 1 from public.user_worlds where user_id=auth.uid() and owned_items ? p_item_id) then
    raise exception 'هذا التصميم مملوك مسبقاً';
  end if;
  if public.is_owner() then
    new_balance:=0;
  else
    select stars_balance into balance_now from public.profiles where id=auth.uid() for update;
    if coalesce(balance_now,0)<price then raise exception 'رصيد النجوم غير كافٍ'; end if;
    update public.profiles set stars_balance=stars_balance-price where id=auth.uid() returning stars_balance into new_balance;
    if price>0 then insert into public.star_transactions(user_id,delta,reason) values(auth.uid(),-price,'شراء تصميم تركيز'); end if;
  end if;
  insert into public.user_worlds(user_id,owned_items) values(auth.uid(),jsonb_build_array(p_item_id))
  on conflict(user_id) do update set owned_items=(
    select case when user_worlds.owned_items ? p_item_id then user_worlds.owned_items else user_worlds.owned_items || jsonb_build_array(p_item_id) end
  ),updated_at=now();
  return coalesce(new_balance,0);
end;
$$;

create or replace function public.update_focus_settings(p_stars_per_hour int,p_cancel_fee int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'غير مصرح'; end if;
  if p_stars_per_hour not between 1 and 100 or p_cancel_fee not between 0 and 20 then raise exception 'الإعدادات خارج النطاق'; end if;
  update public.focus_settings set stars_per_hour=p_stars_per_hour,cancel_fee=p_cancel_fee,updated_at=now() where id=1;
  insert into public.audit_logs(actor_id,action,metadata) values(auth.uid(),'تعديل مكافآت التركيز',jsonb_build_object('stars_per_hour',p_stars_per_hour,'cancel_fee',p_cancel_fee));
  return true;
end;
$$;

revoke all on function public.gift_stars_to_student(uuid,bigint,text) from public;
revoke all on function public.focus_start_session(int) from public;
revoke all on function public.focus_complete_session(uuid,int) from public;
revoke all on function public.focus_cancel_session(uuid) from public;
revoke all on function public.purchase_focus_item(text) from public;
revoke all on function public.update_focus_settings(int,int) from public;
grant execute on function public.gift_stars_to_student(uuid,bigint,text) to authenticated;
grant execute on function public.focus_start_session(int) to authenticated;
grant execute on function public.focus_complete_session(uuid,int) to authenticated;
grant execute on function public.focus_cancel_session(uuid) to authenticated;
grant execute on function public.purchase_focus_item(text) to authenticated;
grant execute on function public.update_focus_settings(int,int) to authenticated;


-- إنشاء ملفات للذين سجّلوا قبل تشغيل مخطط قاعدة البيانات
insert into public.profiles(id,display_name,role,department,stars_balance)
select u.id,
       coalesce(u.raw_user_meta_data->>'display_name','طالب السادس المهني'),
       case when lower(u.email)=lower('Lya120257@gmail.com') then 'owner' else 'student' end,
       coalesce(u.raw_user_meta_data->>'department','الكهرباء'),
       case when lower(u.email)=lower('Lya120257@gmail.com') then 999999 else 50 end
from auth.users u
on conflict(id) do update set
  role=case when lower((select email from auth.users where id=excluded.id))=lower('Lya120257@gmail.com') then 'owner' else public.profiles.role end;

insert into public.user_worlds(user_id)
select id from public.profiles
on conflict(user_id) do nothing;
