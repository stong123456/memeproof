create table mp.market_history(cache_key text primary key, at_ms bigint not null, data jsonb not null);
alter table mp.market_history enable row level security;
create policy market_backend on mp.market_history to mp_backend using(true) with check(true);
grant select,insert,update,delete on mp.market_history to mp_backend;
create index market_at on mp.market_history(at_ms);
