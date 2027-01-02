create table mp.ixg_windows(lo bigint primary key,hi bigint not null,volume numeric(78,0) not null,fees numeric(78,0) not null,paid numeric(78,0) not null,trades int not null,buys int not null,claimed numeric(78,0) not null);
alter table mp.ixg_windows enable row level security;
grant select,insert on mp.ixg_windows to mp_backend;
create policy ixg_service on mp.ixg_windows for all to mp_backend using(true) with check(true);
