create table mp.token_files(digest text primary key, token text not null, symbol text not null, kind text not null check(kind in ('native','dna')), checked bigint not null, receipt jsonb not null);
alter table mp.token_files enable row level security;
create policy backend on mp.token_files to mp_backend using(true) with check(true);
grant select,insert,delete on mp.token_files to mp_backend;
create index mp_files_time on mp.token_files(checked);
