-- A hunt is one hidden name. Its answers must never reach the person looking for them.
create table public.hunts (
  id          text primary key,
  key_hash    text not null,
  letters     text[] not null,
  spots       jsonb not null,
  drawing     jsonb not null,
  style       text not null,
  level       smallint not null,
  thumb_left  boolean not null,
  tone        smallint not null,
  sender      text not null default '',
  note        text not null default '',
  created_at  timestamptz not null default now(),
  expires_at  timestamptz
);
create index hunts_expiry_idx on public.hunts (expires_at);

-- One person's go at a hunt.
create table public.plays (
  id           text primary key,
  hunt_id      text not null references public.hunts (id) on delete cascade,
  found        smallint[] not null default '{}',
  misses       integer not null default 0,
  streak       smallint not null default 0,
  hints        smallint not null default 0,
  locked_until timestamptz,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz
);
create index plays_hunt_idx on public.plays (hunt_id, started_at);

-- Both tables are for the app's own server only. Row level security is on, there are no policies,
-- and browsers' roles have no grants: asking the data API for a hunt gets nothing.
alter table public.hunts enable row level security;
alter table public.plays enable row level security;
revoke all on public.hunts, public.plays from anon, authenticated;
