create table mp.mechanism_samples(
 mint text not null,txid text not null,height bigint not null,actor text not null,
 code_hash text not null,category text not null, primary key(mint,txid));
alter table mp.mechanism_samples enable row level security;
grant select,insert,update on mp.mechanism_samples to mp_backend;
create policy samples_service on mp.mechanism_samples for all to mp_backend using(true) with check(true);
create index sample_hash on mp.mechanism_samples(code_hash);
create table mp.scan_log(minute timestamptz primary key, edge bigint, live bigint, history bigint, updated timestamptz);
alter table mp.scan_log enable row level security;
grant select on mp.scan_log to mp_backend;
create policy scan_read on mp.scan_log for select to mp_backend using(true);
create function mp.record_scan() returns void language sql set search_path='' as $$
 insert into mp.scan_log select date_trunc('minute',now()),edge,(select height from mp.flow_cursor where name='protocolLive'),(select height from mp.flow_cursor where name='history'),updated from mp.watch_state on conflict do nothing;
 delete from mp.scan_log where minute<now()-interval '8 days';
$$;
revoke all on function mp.record_scan() from public,anon,authenticated;
select cron.schedule('memeproof-scan-history','* * * * *','select mp.record_scan()');
select mp.record_scan();
create index events_height on mp.chain_events(height desc);
