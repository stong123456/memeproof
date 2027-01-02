import { loadText, storeText } from './storage.js'
const pref = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('lang')
export const en = pref === 'en' || (pref !== 'zh' && loadText('mp:lang') === 'en')
export const L = (zh, english) => (en ? english : zh)
export function toggleLocale() {
  const url = new URL(location.href)
  const lang = en ? 'zh' : 'en'
  if (storeText('mp:lang', lang)) url.searchParams.delete('lang')
  else url.searchParams.set('lang', lang)
  if (url.href === location.href) location.reload()
  else location.replace(url.href)
}
export const stamp = (t) => new Date(t).toLocaleString(en ? 'en-GB' : 'zh-CN', { hour12: false })
if (typeof document !== 'undefined') {
  document.documentElement.lang = en ? 'en' : 'zh-CN'
  if (pref === 'en' || pref === 'zh') storeText('mp:lang', pref)
}
const labels = {
  全部: 'All',
  全部网络: 'All networks',
  全部类型: 'All types',
  '新池 24h': 'New 24h',
  直播中: 'Live',
  有承诺: 'Claims',
  资金异动: 'Flows',
  已存证: 'Anchored',
  我的关注: 'Watchlist',
  '1h 成交额': '1h vol.',
  '24h 成交额': '24h vol.',
  '1h 涨跌': '1h %',
  '24h 涨跌': '24h %',
  建池时间: 'Pool age',
  '24h 交易笔数': '24h trades',
  流动性: 'Liquidity',
  市值: 'MCap',
  价格: 'Price',
  最低流动性: 'Min. liquidity',
  最低市值: 'Min. cap',
  '24h 买 / 卖': '24h buys / sells',
  证据与动态: 'Evidence',
  承诺核验: 'Claims',
  关联卖出: 'Linked sales',
  项目档案: 'Profile',
  开发者资金异动: 'Wallet flows',
  回购销毁: 'Buybacks',
  项目热度: 'Trending',
  收录项目: 'Profiles',
  承诺条目: 'Claims',
  链上登记项目: 'Indexed projects',
  已处理事件: 'Events checked',
  主网案例: 'Mainnet cases',
  创建钱包: 'Creators',
  挑战身份: 'Player IDs',
  判断提交: 'Picks',
  有效结算: 'Settled picks',
  签名凭证: 'Signed records',
  主网存证: 'Deployments',
  挑战广场: 'Challenges',
  我的判断: 'My picks',
  命中率: 'Accuracy',
  '命中 / 已结算': 'Hits / Settled',
  连续命中: 'Streak',
  待结算: 'Pending',
  待核实: 'Pending',
  部分佐证: 'Partial',
  已核实: 'Confirmed',
  状态已核实: 'Confirmed',
  持续直播: 'Streaming',
  费用分配: 'Fees',
  锁仓: 'Lock',
  销毁: 'Burn',
  捐赠: 'Donation',
  撤销增发: 'Mint revoked',
  撤销冻结: 'Freeze revoked',
  发布计划: 'Launch',
  回购: 'Buyback',
  按期完成: 'On time',
  逾期完成: 'Late',
  已确认未达标: 'Missed',
  资金路径: 'Fund flows',
  首页: 'Home',
  榜单: 'Rankings',
  存证库: 'Proofs',
  发现: 'Radar',
  验证实验室: 'Quantum Proof Lab',
  公开凭证: 'Public proof',
  搜索结果: 'Search results',
  数据覆盖率: 'Transparency',
}
export const tr = (value) => (en && Object.hasOwn(labels, value) ? labels[value] : value)
