create table mp.anchors(digest text primary key, txid text unique not null, addr text not null, block bigint not null, verified timestamptz default now());
create table mp.issued(digest text primary key, kind text not null, issued timestamptz default now());
alter table mp.anchors enable row level security;
alter table mp.issued enable row level security;
create policy backend on mp.anchors to mp_backend using(true) with check(true);
create policy backend on mp.issued to mp_backend using(true) with check(true);
grant select,insert on mp.anchors,mp.issued to mp_backend;
