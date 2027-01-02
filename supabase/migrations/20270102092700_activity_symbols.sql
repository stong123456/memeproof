alter table mp.fund_roles add column token_symbol text;
create index wallet_exit_height on mp.wallet_exits(height desc) where net is not null;
