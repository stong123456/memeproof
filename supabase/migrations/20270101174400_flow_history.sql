create table mp.flow_history(
 mint text not null, txid text not null, symbol text, at_ms bigint not null, claim jsonb not null,
 primary key(mint,txid));
create index flow_history_time on mp.flow_history(at_ms desc);
create table mp.flow_cursor(name text primary key,height bigint not null);
alter table mp.flow_history enable row level security;
alter table mp.flow_cursor enable row level security;
grant select,insert,update on mp.flow_history,mp.flow_cursor to mp_backend;
create policy flow_service on mp.flow_history for all to mp_backend using(true) with check(true);
create policy cursor_service on mp.flow_cursor for all to mp_backend using(true) with check(true);
insert into mp.flow_history(mint,txid,symbol,at_ms,claim)
select mint,c->>'txid',body->>'symbol',(c->>'at')::bigint,c from mp.observations cross join lateral jsonb_array_elements(body->'claims') c
where mint like '0x%' and c->>'mechanism'='true' and c->>'token'=mint and c->>'txid' is not null on conflict do nothing;
