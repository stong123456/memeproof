create table mp.chain_projects(mint text primary key, symbol text, family text not null, code_hash text, implementation text, router text, first_block bigint not null,last_block bigint not null,example text not null, verified boolean not null default false);
create table mp.chain_events(mint text not null,txid text not null,kind text not null,height bigint not null,block_hash text not null,attempts integer not null default 0,retry_at timestamptz not null default now(),done boolean not null default false,primary key(mint,txid,kind));
create index pending_chain_events on mp.chain_events(retry_at,height desc) where not done;
alter table mp.chain_events enable row level security;
alter table mp.chain_projects enable row level security;
grant select,insert,update on mp.chain_projects,mp.chain_events to mp_backend;
create policy service_events on mp.chain_events for all to mp_backend using(true) with check(true);
create policy service_projects on mp.chain_projects for all to mp_backend using(true) with check(true);
create index mint_flow_time on mp.flow_history(mint,at_ms desc);
