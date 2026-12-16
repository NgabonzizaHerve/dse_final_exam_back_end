-- ParkFlow database for Supabase (PostgreSQL)
-- Paste this whole file in Supabase > SQL Editor > New query > Run.
-- Running it again resets everything and re-creates the sample data.

drop table if exists audit_logs, payments, parking_sessions, pricing_rules, vehicles,
  parking_slots, user_facilities, parking_facilities, users cascade;
drop type if exists user_role, vehicle_type, slot_status, session_status, payment_method, payment_status cascade;
drop sequence if exists ticket_seq, receipt_seq;

create extension if not exists pgcrypto;

create type user_role as enum ('OWNER', 'MANAGER', 'ATTENDANT', 'CASHIER');
create type vehicle_type as enum ('CAR', 'MOTORBIKE', 'MINIBUS', 'TRUCK');
create type slot_status as enum ('AVAILABLE', 'OCCUPIED');
create type session_status as enum ('ACTIVE', 'COMPLETED');
create type payment_method as enum ('CASH', 'MOBILE_MONEY');
create type payment_status as enum ('PENDING', 'SUCCESS', 'FAILED', 'VOIDED');

create sequence ticket_seq start 1000;
create sequence receipt_seq start 1000;

-- Users and roles
create table users (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) >= 2),
  email text not null unique check (email = lower(email) and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  phone text unique check (phone is null or phone ~ '^\+2507[0-9]{8}$'),
  password_hash text not null,
  role user_role not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Parking facilities and slots
create table parking_facilities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  address text,
  owner_id uuid not null references users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table user_facilities (
  user_id uuid not null references users(id) on delete cascade,
  facility_id uuid not null references parking_facilities(id) on delete cascade,
  primary key (user_id, facility_id)
);

create table parking_slots (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references parking_facilities(id) on delete cascade,
  slot_number text not null check (slot_number ~ '^[A-Z][0-9]{1,3}$'),
  status slot_status not null default 'AVAILABLE',
  created_at timestamptz not null default now(),
  unique (facility_id, slot_number),
  unique (id, facility_id)
);

-- Vehicles
create table vehicles (
  id uuid primary key default gen_random_uuid(),
  plate_number text not null unique check (plate_number ~ '^R[A-Z]{2} [0-9]{3} [A-Z]$'),
  vehicle_type vehicle_type not null,
  customer_phone text check (customer_phone is null or customer_phone ~ '^\+2507[0-9]{8}$'),
  created_at timestamptz not null default now()
);

-- Pricing rules (amounts are in RWF)
create table pricing_rules (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references parking_facilities(id) on delete cascade,
  vehicle_type vehicle_type not null,
  first_hour_fee integer not null check (first_hour_fee >= 0),
  hourly_fee integer not null check (hourly_fee >= 0),
  grace_minutes integer not null default 10 check (grace_minutes >= 0),
  is_active boolean not null default true,
  unique (facility_id, vehicle_type)
);

-- Parking sessions
create table parking_sessions (
  id uuid primary key default gen_random_uuid(),
  ticket_number text not null unique
    default ('PF-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('ticket_seq')::text, 6, '0')),
  facility_id uuid not null references parking_facilities(id),
  slot_id uuid not null,
  vehicle_id uuid not null references vehicles(id),
  entry_time timestamptz not null default now(),
  exit_time timestamptz,
  photo_reference text check (photo_reference is null or length(photo_reference) <= 500),
  status session_status not null default 'ACTIVE',
  duration_minutes integer check (duration_minutes is null or duration_minutes >= 0),
  amount_due integer check (amount_due is null or amount_due >= 0),
  registered_by uuid not null references users(id),
  completed_by uuid references users(id),
  created_at timestamptz not null default now(),
  foreign key (slot_id, facility_id) references parking_slots(id, facility_id),
  check (exit_time is null or exit_time >= entry_time),
  check ((status = 'ACTIVE' and exit_time is null) or (status = 'COMPLETED' and exit_time is not null))
);

create unique index uq_active_session_per_slot on parking_sessions (slot_id) where status = 'ACTIVE';
create unique index uq_active_session_per_vehicle on parking_sessions (vehicle_id) where status = 'ACTIVE';

-- Payments
create table payments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references parking_sessions(id) on delete restrict,
  amount integer not null check (amount > 0),
  method payment_method not null,
  status payment_status not null default 'PENDING',
  reference text not null unique,
  receipt_number text not null unique
    default ('RC-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('receipt_seq')::text, 6, '0')),
  mobile_money_number text check (mobile_money_number is null or mobile_money_number ~ '^\+2507[0-9]{8}$'),
  received_by uuid not null references users(id),
  failure_reason text,
  void_reason text,
  voided_by uuid references users(id),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  check (method <> 'MOBILE_MONEY' or mobile_money_number is not null)
);

create unique index uq_one_success_payment_per_session on payments (session_id) where status = 'SUCCESS';

-- Audit logs
create table audit_logs (
  id bigint generated always as identity primary key,
  user_id uuid references users(id) on delete set null,
  action text not null,
  entity_type text,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);

-- Indexes
create index idx_slots_facility_status on parking_slots (facility_id, status);
create index idx_sessions_facility_entry on parking_sessions (facility_id, entry_time);
create index idx_sessions_status on parking_sessions (status);
create index idx_payments_session on payments (session_id);
create index idx_payments_created on payments (created_at);
create index idx_audit_created on audit_logs (created_at desc);
create index idx_audit_user on audit_logs (user_id);

-- Security: block the public Supabase API. Your Express backend connects with
-- the database URL, which is not affected by these rules.
alter table users enable row level security;
alter table parking_facilities enable row level security;
alter table user_facilities enable row level security;
alter table parking_slots enable row level security;
alter table vehicles enable row level security;
alter table pricing_rules enable row level security;
alter table parking_sessions enable row level security;
alter table payments enable row level security;
alter table audit_logs enable row level security;

-- Sample data (every demo user has the password Park@123)
insert into users (full_name, email, phone, password_hash, role) values
  ('Grace Uwase', 'owner@parkflow.rw', '+250788000001', '$2b$10$by7p2cXq3gE.w1c/Gb8GkOlahiFFeu3R9EbRerVDY1LLPhTWDEeYa', 'OWNER'),
  ('Jean Bosco Habimana', 'manager@parkflow.rw', '+250788000002', '$2b$10$by7p2cXq3gE.w1c/Gb8GkOlahiFFeu3R9EbRerVDY1LLPhTWDEeYa', 'MANAGER'),
  ('Eric Mugisha', 'eric@citylot.rw', '+250788000003', '$2b$10$by7p2cXq3gE.w1c/Gb8GkOlahiFFeu3R9EbRerVDY1LLPhTWDEeYa', 'ATTENDANT'),
  ('Aline Ingabire', 'cashier@parkflow.rw', '+250788000004', '$2b$10$by7p2cXq3gE.w1c/Gb8GkOlahiFFeu3R9EbRerVDY1LLPhTWDEeYa', 'CASHIER');

insert into parking_facilities (name, address, owner_id)
select v.name, v.address, u.id
from (values ('City Centre Lot - Kigali', 'City Centre, Kigali'), ('Nyabugogo Lot - Kigali', 'Nyabugogo, Kigali')) as v(name, address)
cross join users u where u.email = 'owner@parkflow.rw';

insert into user_facilities (user_id, facility_id)
select u.id, f.id from users u join parking_facilities f on f.name = 'City Centre Lot - Kigali'
where u.email in ('manager@parkflow.rw', 'eric@citylot.rw', 'cashier@parkflow.rw');
insert into user_facilities (user_id, facility_id)
select u.id, f.id from users u join parking_facilities f on f.name = 'Nyabugogo Lot - Kigali'
where u.email = 'manager@parkflow.rw';

insert into parking_slots (facility_id, slot_number)
select f.id, s from parking_facilities f
cross join unnest(array['A1','A2','A3','A4','A5','B1','B2','B3','B4','B5','C1','C2','C3','C4','C5','M1','M2','M3','M4','M5']) as s
where f.name = 'City Centre Lot - Kigali';
insert into parking_slots (facility_id, slot_number)
select f.id, s from parking_facilities f
cross join unnest(array['A1','A2','A3','A4','A5','B1','B2','B3','B4','B5']) as s
where f.name = 'Nyabugogo Lot - Kigali';

insert into pricing_rules (facility_id, vehicle_type, first_hour_fee, hourly_fee, grace_minutes)
select f.id, p.vt::vehicle_type, p.first_fee, p.hourly, 10
from parking_facilities f
cross join (values ('CAR', 500, 300), ('MOTORBIKE', 200, 100), ('MINIBUS', 1000, 500), ('TRUCK', 1500, 700)) as p(vt, first_fee, hourly);

insert into vehicles (plate_number, vehicle_type, customer_phone) values
  ('RAD 412 B', 'CAR', '+250788111001'),
  ('RAE 090 K', 'MOTORBIKE', '+250788111002'),
  ('RAB 733 C', 'MINIBUS', null),
  ('RAF 551 A', 'CAR', '+250788111004'),
  ('RAG 120 D', 'CAR', null),
  ('RAH 305 E', 'MOTORBIKE', '+250788111006'),
  ('RAC 218 F', 'CAR', '+250788111007'),
  ('RAJ 877 G', 'TRUCK', null),
  ('RAK 640 H', 'CAR', '+250788111009');

insert into parking_sessions (facility_id, slot_id, vehicle_id, entry_time, status, registered_by)
select f.id, s.id, v.id, now() - make_interval(mins => d.mins), 'ACTIVE'::session_status, u.id
from (values ('RAD 412 B', 'A1', 150), ('RAE 090 K', 'B4', 100), ('RAB 733 C', 'A3', 75),
             ('RAF 551 A', 'B1', 190), ('RAG 120 D', 'C1', 210), ('RAH 305 E', 'M2', 230)) as d(plate, slot, mins)
join parking_facilities f on f.name = 'City Centre Lot - Kigali'
join parking_slots s on s.facility_id = f.id and s.slot_number = d.slot
join vehicles v on v.plate_number = d.plate
join users u on u.email = 'eric@citylot.rw';

update parking_slots set status = 'OCCUPIED'
where id in (select slot_id from parking_sessions where status = 'ACTIVE');

insert into parking_sessions (facility_id, slot_id, vehicle_id, entry_time, exit_time, status, duration_minutes, amount_due, registered_by, completed_by)
select f.id, s.id, v.id,
       now() - interval '1 day' - make_interval(mins => d.mins), now() - interval '1 day',
       'COMPLETED'::session_status, d.mins, d.fee, att.id, cash.id
from (values ('RAC 218 F', 'B2', 80, 800), ('RAJ 877 G', 'C3', 140, 2900), ('RAK 640 H', 'A2', 45, 500)) as d(plate, slot, mins, fee)
join parking_facilities f on f.name = 'City Centre Lot - Kigali'
join parking_slots s on s.facility_id = f.id and s.slot_number = d.slot
join vehicles v on v.plate_number = d.plate
join users att on att.email = 'eric@citylot.rw'
join users cash on cash.email = 'cashier@parkflow.rw';

insert into payments (session_id, amount, method, status, reference, mobile_money_number, received_by, paid_at)
select ps.id, ps.amount_due, d.method::payment_method, 'SUCCESS'::payment_status, d.ref, d.momo, cash.id, ps.exit_time
from (values ('RAC 218 F', 'CASH', 'CASH-0001', null), ('RAJ 877 G', 'MOBILE_MONEY', 'MM-0002', '+250788222002'),
             ('RAK 640 H', 'CASH', 'CASH-0003', null)) as d(plate, method, ref, momo)
join vehicles v on v.plate_number = d.plate
join parking_sessions ps on ps.vehicle_id = v.id
join users cash on cash.email = 'cashier@parkflow.rw';

insert into payments (session_id, amount, method, status, reference, mobile_money_number, received_by, failure_reason)
select ps.id, 800, 'MOBILE_MONEY'::payment_method, 'FAILED'::payment_status, 'MM-0004', '+250788111001', cash.id, 'Simulated: insufficient balance'
from parking_sessions ps join vehicles v on v.id = ps.vehicle_id
join users cash on cash.email = 'cashier@parkflow.rw'
where v.plate_number = 'RAD 412 B' and ps.status = 'ACTIVE';

insert into audit_logs (user_id, action, entity_type, entity_id, details)
select u.id, 'LOGIN', 'user', u.id::text, '{"result": "success"}'::jsonb
from users u where u.email in ('eric@citylot.rw', 'cashier@parkflow.rw');

insert into audit_logs (user_id, action, entity_type, entity_id, details)
select ps.registered_by, 'VEHICLE_ENTRY', 'parking_session', ps.id::text,
       jsonb_build_object('ticket', ps.ticket_number, 'plate', v.plate_number)
from parking_sessions ps join vehicles v on v.id = ps.vehicle_id;

insert into audit_logs (user_id, action, entity_type, entity_id, details)
select p.received_by, 'PAYMENT_' || p.status::text, 'payment', p.id::text,
       jsonb_build_object('reference', p.reference, 'amount', p.amount)
from payments p;

-- Quick check: you should see 20 slots / 6 occupied / 6 active sessions for City Centre Lot
select f.name,
       count(*) as total_slots,
       count(*) filter (where s.status = 'OCCUPIED') as occupied_slots,
       (select count(*) from parking_sessions ps where ps.facility_id = f.id and ps.status = 'ACTIVE') as active_sessions
from parking_facilities f join parking_slots s on s.facility_id = f.id
group by f.id, f.name order by f.name;
