create table mp.observations(mint text primary key, scanned bigint not null, body jsonb not null);
alter table mp.observations enable row level security;
create policy backend on mp.observations to mp_backend using(true) with check(true);
grant select,insert,update on mp.observations to mp_backend;
alter table mp.profiles add column read_at bigint not null default 0;
