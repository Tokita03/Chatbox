create table users (
  id uuid primary key default gen_random_uuid(),
  username text unique not null,
  password text not null,
  avatar text not null,
  status text not null default 'offline'
);
create table friendships (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references users on delete cascade,
  receiver_id uuid not null references users on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  check (sender_id <> receiver_id)
);
create unique index on friendships (least(sender_id,receiver_id), greatest(sender_id,receiver_id));
create table messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references users on delete cascade,
  receiver_id uuid not null references users on delete cascade,
  content text not null check (char_length(content) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index on messages (sender_id, receiver_id, created_at desc);
-- RLS sans politique : seul le serveur (clé secrète) accède aux données
alter table users enable row level security;
alter table friendships enable row level security;
alter table messages enable row level security;
