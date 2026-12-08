-- Loyalty programme and memberships. Safe to run again.
-- Run in the Supabase SQL Editor.

-- Loyalty programme: settings, members, points ledger, gifts/rewards/offers, vouchers, WhatsApp messages.
-- Safe to re-run.

create table if not exists loyalty_settings (
  id         text primary key default 'default',
  config     jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists loyalty_customers (
  id          text primary key default gen_random_uuid()::text,
  code        text not null unique,
  phone       text not null unique,            -- local form (0123456789), same key bills use
  name        text not null default '',
  email       text not null default '',
  birthday    text not null default '',
  anniversary text not null default '',
  status      text not null default 'active' check (status in ('active','inactive')),
  consent     boolean not null default false,  -- agreed to WhatsApp messages
  whatsapp    text not null default '',
  available   integer not null default 0 check (available >= 0),
  lifetime    integer not null default 0,
  redeemed    integer not null default 0,
  expired     integer not null default 0,
  note        text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists loyalty_ledger (
  id             bigserial primary key,
  customer_id    text not null references loyalty_customers(id) on delete cascade,
  type           text not null,   -- purchase | redemption | adjustment | reward | refund_reversal | expiry ...
  points         integer not null, -- signed
  balance_before integer not null,
  balance_after  integer not null,
  order_id       text,
  description    text not null default '',
  actor          text not null default '',
  created_at     timestamptz not null default now()
);
create index if not exists idx_loyalty_ledger_customer on loyalty_ledger(customer_id, created_at desc);
create index if not exists idx_loyalty_ledger_created  on loyalty_ledger(created_at desc);

-- Gifts customers unlock with points, spending rewards (one JSON document each, see lib/loyalty/types.ts)
create table if not exists loyalty_rewards (
  id         text primary key default gen_random_uuid()::text,
  data       jsonb not null,
  created_at timestamptz not null default now()
);
-- Offers on the bill (for everyone)
create table if not exists loyalty_offers (
  id         text primary key default gen_random_uuid()::text,
  data       jsonb not null,
  created_at timestamptz not null default now()
);
-- Rewards a customer has earned (unlocked, claimed, cancelled, expired)
create table if not exists loyalty_vouchers (
  id          text primary key default gen_random_uuid()::text,
  customer_id text not null references loyalty_customers(id) on delete cascade,
  reward_id   text,
  status      text not null default 'issued',
  data        jsonb not null,
  created_at  timestamptz not null default now()
);
create index if not exists idx_loyalty_vouchers_customer on loyalty_vouchers(customer_id, status);

-- WhatsApp messages prepared for members (nothing is sent automatically)
create table if not exists loyalty_messages (
  id          text primary key default gen_random_uuid()::text,
  customer_id text not null references loyalty_customers(id) on delete cascade,
  type        text not null,
  phone       text not null,
  text        text not null,
  status      text not null default 'pending' check (status in ('pending','opened','failed')),
  error       text not null default '',
  order_id    text,
  created_at  timestamptz not null default now(),
  opened_at   timestamptz,
  opens       integer not null default 0
);
create index if not exists idx_loyalty_messages_created on loyalty_messages(created_at desc);

create table if not exists loyalty_audit (
  id          bigserial primary key,
  actor       text not null default '',
  action      text not null,
  customer_id text,
  reason      text not null default '',
  before      jsonb,
  after       jsonb,
  created_at  timestamptz not null default now()
);

alter table orders add column if not exists loyalty_customer_id text;
alter table orders add column if not exists loyalty_prev        integer;
alter table orders add column if not exists loyalty_earned      integer not null default 0;
alter table orders add column if not exists loyalty_used        integer not null default 0;
alter table orders add column if not exists loyalty_balance     integer;
alter table orders add column if not exists loyalty_discount    numeric not null default 0;

alter table loyalty_settings  enable row level security;
alter table loyalty_customers enable row level security;
alter table loyalty_ledger    enable row level security;
alter table loyalty_rewards   enable row level security;
alter table loyalty_offers    enable row level security;
alter table loyalty_vouchers  enable row level security;
alter table loyalty_messages  enable row level security;
alter table loyalty_audit     enable row level security;

-- Atomic points change: locks the member, never lets the balance go below zero, writes the ledger row.
create or replace function loyalty_apply(
  p_customer text, p_type text, p_points integer, p_order text, p_desc text, p_actor text
) returns integer
language plpgsql
as $$
declare
  c loyalty_customers%rowtype;
  after_bal integer;
begin
  select * into c from loyalty_customers where id = p_customer for update;
  if not found then raise exception 'Customer not found'; end if;
  after_bal := c.available + p_points;
  if after_bal < 0 then raise exception 'Not enough points (% available)', c.available; end if;
  update loyalty_customers set
    available  = after_bal,
    lifetime   = lifetime + greatest(p_points, 0),
    redeemed   = redeemed + greatest(-p_points, 0) * (case when p_type = 'redemption' then 1 else 0 end),
    updated_at = now()
  where id = p_customer;
  insert into loyalty_ledger (customer_id, type, points, balance_before, balance_after, order_id, description, actor)
  values (p_customer, p_type, p_points, c.available, after_bal, p_order, coalesce(p_desc, ''), coalesce(p_actor, ''));
  return after_bal;
end;
$$;

-- Membership: a simple, free membership list (separate from loyalty). Safe to re-run.
create sequence if not exists membership_seq start 1;
create table if not exists memberships (
  id         text primary key default gen_random_uuid()::text,
  member_no  text not null unique default ('TN-' || lpad(nextval('membership_seq')::text, 5, '0')),
  name       text not null,
  phone      text not null,
  status     text not null default 'active' check (status in ('active', 'inactive')),
  joined_at  timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create unique index if not exists idx_memberships_phone on memberships (phone);
alter table memberships enable row level security;

-- Membership plans, fees, expiry and payments; member details on bills. Safe to re-run.
create table if not exists membership_plans (
  id              text primary key default gen_random_uuid()::text,
  name            text not null,
  fee             numeric(12,2) not null default 0 check (fee >= 0),
  validity_months integer not null default 12 check (validity_months between 1 and 120),
  discount_pct    numeric(5,2) not null default 0 check (discount_pct between 0 and 100),
  birthday_pct    numeric(5,2) not null default 0 check (birthday_pct between 0 and 100),
  description     text not null default '',
  is_active       boolean not null default true,
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now()
);
alter table membership_plans enable row level security;

-- Three starter plans (editable in the Membership screen). Only added when there are no plans yet.
insert into membership_plans (name, fee, validity_months, discount_pct, birthday_pct, description, sort_order)
select * from (values
  ('Silver Membership',   199::numeric, 3,  5::numeric,  10::numeric, 'Basic member benefits: member discount on every bill.', 1),
  ('Gold Membership',     499::numeric, 6, 10::numeric,  15::numeric, 'Better discounts and early access to special offers.', 2),
  ('Platinum Membership', 999::numeric, 12, 15::numeric, 20::numeric, 'Premium benefits: the best discount and first pick of new arrivals.', 3)
) as v(name, fee, validity_months, discount_pct, birthday_pct, description, sort_order)
where not exists (select 1 from membership_plans);

alter table memberships add column if not exists plan_id        text;
alter table memberships add column if not exists plan_name      text not null default '';
alter table memberships add column if not exists expires_at     date;
alter table memberships add column if not exists payment_status text not null default 'paid' check (payment_status in ('paid', 'pending'));
alter table memberships add column if not exists birthday       date;

create table if not exists membership_payments (
  id         text primary key default gen_random_uuid()::text,
  member_id  text not null references memberships(id) on delete cascade,
  plan_name  text not null default '',
  amount     numeric(12,2) not null default 0,
  status     text not null default 'paid' check (status in ('paid', 'pending')),
  kind       text not null default 'join' check (kind in ('join', 'renewal')),
  created_at timestamptz not null default now(),
  paid_at    timestamptz
);
create index if not exists idx_membership_payments_member on membership_payments (member_id);
alter table membership_payments enable row level security;

-- Bills remember which member discount was applied.
alter table orders add column if not exists member_no   text;
alter table orders add column if not exists member_plan text;

-- Smart membership: eligibility rules on plans, how a member joined, settings, WhatsApp message queue, and
-- membership details on bills. Safe to re-run.

alter table membership_plans add column if not exists eligibility text not null default 'manual';
alter table membership_plans drop constraint if exists membership_plans_eligibility_check;
alter table membership_plans add constraint membership_plans_eligibility_check check (eligibility in ('manual', 'single_bill', 'cumulative'));
alter table membership_plans add column if not exists threshold       numeric(12,2) not null default 0 check (threshold >= 0);
alter table membership_plans add column if not exists min_bill        numeric(12,2) not null default 0 check (min_bill >= 0);
alter table membership_plans add column if not exists offer_text      text not null default '';
alter table membership_plans add column if not exists offer_valid_until date;

alter table memberships add column if not exists source text not null default 'manual';
alter table memberships drop constraint if exists memberships_source_check;
alter table memberships add constraint memberships_source_check check (source in ('manual', 'single_bill', 'cumulative'));

alter table membership_payments add column if not exists from_plan text not null default '';
alter table membership_payments add column if not exists source    text not null default 'manual';
alter table membership_payments drop constraint if exists membership_payments_kind_check;
alter table membership_payments add constraint membership_payments_kind_check check (kind in ('join', 'renewal', 'upgrade'));

create table if not exists membership_settings (
  id                text primary key default 'default',
  eligibility_basis text not null default 'net' check (eligibility_basis in ('net', 'subtotal')),
  msg_activation    boolean not null default true,
  msg_upgrade       boolean not null default true,
  msg_renewal       boolean not null default true,
  msg_expiry        boolean not null default true,
  msg_eligibility   boolean not null default true,
  msg_offers        boolean not null default true,
  reminder_days     text not null default '7,3,0',
  updated_at        timestamptz not null default now()
);
insert into membership_settings (id) values ('default') on conflict do nothing;
alter table membership_settings enable row level security;

-- WhatsApp messages the shop sends with one tap (the app opens the chat; there is no sending API).
create table if not exists membership_messages (
  id           text primary key default gen_random_uuid()::text,
  member_id    text references memberships(id) on delete set null,
  phone        text not null,
  name         text not null default '',
  kind         text not null check (kind in ('activation', 'upgrade', 'renewal', 'expiry', 'eligibility', 'offer')),
  text         text not null,
  status       text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  reminder_key text unique,
  created_at   timestamptz not null default now(),
  sent_at      timestamptz
);
create index if not exists idx_membership_messages_status on membership_messages (status, created_at desc);
alter table membership_messages enable row level security;

-- Bills: the fee charged, and what happened to the membership on that bill.
alter table orders add column if not exists membership_fee numeric not null default 0;
alter table orders add column if not exists member_event    text;
alter table orders add column if not exists member_event_no text;
alter table orders add column if not exists member_offer    text;

-- Membership: product/category restrictions, an extra offer percentage, refunds on bills, and a setting for whether the
-- bill being made counts toward total-purchases eligibility. Safe to re-run.
alter table membership_plans add column if not exists only_categories text[] not null default '{}';
alter table membership_plans add column if not exists only_products   text[] not null default '{}';
alter table membership_plans add column if not exists offer_pct       numeric(5,2) not null default 0 check (offer_pct between 0 and 100);
alter table membership_settings add column if not exists count_current_bill boolean not null default true;

alter table orders add column if not exists member_offer_amount numeric not null default 0;
alter table orders add column if not exists refund_amount       numeric not null default 0;
alter table orders add column if not exists refunded_at         timestamptz;
alter table orders add column if not exists refund_note         text;

-- Pending membership fees get a due date, an alert when it passes and a WhatsApp reminder; payments remember how
-- they were paid. Shop settings get the switches for the low-stock alarm. Safe to re-run.
alter table memberships add column if not exists fee_due_date date;
alter table membership_payments add column if not exists method text;
alter table membership_payments add column if not exists note text;
alter table membership_settings add column if not exists fee_alerts boolean not null default true;
alter table membership_settings add column if not exists fee_due_days integer not null default 7 check (fee_due_days between 0 and 365);
alter table membership_settings add column if not exists msg_fee boolean not null default true;
alter table membership_messages drop constraint if exists membership_messages_kind_check;
alter table membership_messages add constraint membership_messages_kind_check
  check (kind in ('activation', 'upgrade', 'renewal', 'expiry', 'eligibility', 'offer', 'fee'));

-- The membership fee alert gets its own sound switch (the stock alarm has one in shop_settings). Safe to re-run.
alter table membership_settings add column if not exists fee_alert_sound boolean not null default true;

-- This app talks to the database with its public key, like its other tables.
do $$
declare t text;
begin
  foreach t in array array['loyalty_settings', 'loyalty_customers', 'loyalty_ledger', 'loyalty_rewards', 'loyalty_offers', 'loyalty_vouchers', 'loyalty_messages', 'loyalty_audit', 'memberships', 'membership_plans', 'membership_payments', 'membership_settings', 'membership_messages'] loop
    execute format('drop policy if exists "Allow all" on public.%I', t);
    execute format('create policy "Allow all" on public.%I for all using (true) with check (true)', t);
    execute format('grant all on public.%I to anon, authenticated', t);
  end loop;
end $$;
grant usage, select on all sequences in schema public to anon, authenticated;
grant execute on function loyalty_apply(text, text, integer, text, text, text) to anon, authenticated;
notify pgrst, 'reload schema';
