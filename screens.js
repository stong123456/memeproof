export const boards = { activity: '开发者资金异动', buybacks: '回购销毁', heat: '项目热度' }
export const paths = {
  首页: '',
  验证实验室: 'lab',
  公开凭证: 'proof',
  存证库: 'mainnet',
  榜单: 'activity',
  发现: 'radar',
  MemeLeague: 'league',
  'CTO Watch': 'cto',
  我的关注: 'watch',
  数据覆盖率: 'chain-coverage',
}
export function screen(hash) {
  const slug = hash.slice(1).split('?')[0]
  if (Object.hasOwn(boards, slug)) return { page: '榜单', board: slug }
  const page =
    slug === 'stats'
      ? '数据覆盖率'
      : ['cat', 'fartcoin'].includes(slug)
        ? '存证库'
        : Object.keys(paths).find((name) => paths[name] === slug) || '首页'
  return { page, board: 'activity' }
}

export function pageFeeds(page, board) {
  const markets = ['pump', 'x', 'okx', 'coverage']
  switch (page) {
    case '首页':
      return ['claims', 'block', ...markets, 'cto']
    case '发现':
      return [...markets, 'archive', 'claims', 'library', 'wallets']
    case '榜单':
      return board === 'heat' ? markets : []
    case 'MemeLeague':
      return ['pump']
    case 'CTO Watch':
      return ['cto']
    case '我的关注':
    case '搜索结果':
      return [...markets, 'cto']
    default:
      return []
  }
}
