create table mp.watch_state(id boolean primary key check(id),edge bigint not null,req bigint,upper_block bigint,head_req bigint,tip bigint,updated timestamptz, wake timestamptz);
alter table mp.watch_state enable row level security;
insert into mp.watch_state(id,edge) select true,height from mp.flow_cursor where name='protocolLive';
create function mp.watch_tick() returns void language plpgsql security invoker set search_path='' as $$
declare s mp.watch_state; r jsonb; url text:='https://rpc.xlayer.tech'; live bigint;
begin
 select * into s from mp.watch_state where id for update skip locked;
 if not found then return; end if;
 select height into live from mp.flow_cursor where name='protocolLive';
 select content::jsonb->'result' into r from net._http_response where id=s.head_req and status_code=200;
 if r is not null then s.tip:=('x'||lpad(substr(r#>>'{}',3),16,'0'))::bit(64)::bigint-12; end if;
 select content::jsonb->'result' into r from net._http_response where id=s.req and status_code=200;
 if jsonb_typeof(r)='array' then
 insert into mp.chain_events(mint,txid,height,kind,block_hash)
 select distinct l->>'address',l->>'transactionHash',('x'||lpad(substr(l->>'blockNumber',3),16,'0'))::bit(64)::bigint,'sink',l->>'blockHash'
 from jsonb_array_elements(r) l where l->>'removed'='false' and l->>'address' ~ '^0x[a-f0-9]{40}$'
 and l->'topics'->>0='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef' and l->'topics'->>2='0x000000000000000000000000000000000000000000000000000000000000dead'
 and l->'topics'->>1 not in ('0x0000000000000000000000000000000000000000000000000000000000000000','0x000000000000000000000000e6962a9523ae386c231b195892f0c6cd478ae8ec')
 and l->>'data' ~ '^0x[0-9a-f]{64}$' and l->>'data'<>'0x0000000000000000000000000000000000000000000000000000000000000000'
 and not exists(select from mp.chain_events e where e.mint=l->>'address' and e.txid=l->>'transactionHash')
 on conflict do nothing;
 s.edge:=s.upper_block; s.updated:=now();
 end if;
 s.head_req:=net.http_post(url:=url,body:='{"jsonrpc":"2.0","id":1,"method":"eth_blockNumber","params":[]}'::jsonb,timeout_milliseconds:=15000);
 s.req:=null;
 if s.tip>s.edge then
 s.upper_block:=least(s.edge+100,s.tip);
 s.req:=net.http_post(url:=url,body:=jsonb_build_object('jsonrpc','2.0','id',2,'method','eth_getLogs','params',jsonb_build_array(jsonb_build_object('fromBlock','0x'||to_hex(s.edge+1),'toBlock','0x'||to_hex(s.upper_block),'topics',jsonb_build_array('0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',null,'0x000000000000000000000000000000000000000000000000000000000000dead')))),timeout_milliseconds:=20000);
 end if;
 if s.tip-live>180 and (s.wake is null or now()-s.wake>interval '4 minutes') then
 perform net.http_get(url:='https://memeproof.fun/api/buybacks?q=24h',timeout_milliseconds:=90000);
 s.wake:=now();
 end if;
 update mp.watch_state set edge=s.edge,req=s.req,upper_block=s.upper_block,head_req=s.head_req,tip=s.tip,updated=s.updated,wake=s.wake where id;
end $$;
revoke all on function mp.watch_tick() from public,anon,authenticated;
select cron.schedule('memeproof-chain-watch','* * * * *','select mp.watch_tick()');
select mp.watch_tick();
