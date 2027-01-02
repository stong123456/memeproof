alter table mp.fund_roles add column attribution text;
alter table mp.wallet_edges add column origin text;
alter table mp.fund_moves add column via text;
create index fund_move_seller on mp.fund_moves(mint,recipient,height);
