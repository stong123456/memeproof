import { verdict } from './verdict.mjs'
const rules = [
  [
    '锁仓',
    /\b(?:locked|locking|lock (?:the |our )?(?:lp|liquidity|tokens|\d))\b|锁仓|锁池|锁定流动性/i,
    '需要锁仓合约、数量、供应量基准和解锁时间。大额持仓不能证明锁仓。',
  ],
  [
    '费用分配',
    /\b(?:creator|dev|trading|transaction) fees?\b|手续费|创作者费用/i,
    '需要费用总额、收款地址和对应结算周期的转账记录。',
  ],
  ['回购', /\bbuy[ -]?backs?\b|回购/i, '需要团队钱包、回购目标与成交记录。'],
  [
    '销毁',
    /\b(?:burned|burnt|will burn|we burn|burns? \d|burning \d)\b|销毁/i,
    '需要核对销毁指令、执行钱包和数量。供应量下降不能单独证明履约。',
  ],
  ['捐赠', /\b(?:donate[ds]?|donating|donations?)\b|捐赠|捐款/i, '需要受赠方确认地址、金额和交易。'],
  [
    '撤销增发',
    /\b(?:mint authority (?:is |will be )?(?:revoked|disabled)|revoke (?:the )?mint authority|no mint authority)\b|放弃增发权限|撤销增发权限|增发权限已撤销/i,
    '核对 Solana Mint 的 mintAuthority 字段。',
    'mint',
  ],
  [
    '撤销冻结',
    /\b(?:freeze authority (?:is |will be )?(?:revoked|disabled)|revoke (?:the )?freeze authority|no freeze authority)\b|放弃冻结权限|撤销冻结权限|冻结权限已撤销/i,
    '核对 Solana Mint 的 freezeAuthority 字段。',
    'freeze',
  ],
  [
    '持续直播',
    /24\s*\/\s*7|全天候直播|24小时直播/i,
    '单次在播只能证明采样时的状态，无法证明全天连续直播。',
    'live',
  ],
  [
    '发布计划',
    /\bwe (?:will|plan to) (?:launch|release|publish|open)\b|我们将(?:发布|上线|开源)/i,
    '需要发布记录、交付物及公开时间。',
  ],
]
export function deadlineOf(quote) {
  const dates = [
    ...quote.matchAll(/(?:\bby |\bbefore |截止|截至)\s*(\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?Z)(?![\w:+-])/gi),
  ]
  if (dates.length !== 1) return null
  const iso = dates[0][1].toUpperCase().replace(/(T\d{2}:\d{2})Z$/, '$1:00Z')
  const timestamp = Date.parse(iso)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === iso.slice(0, -1) + '.000Z'
    ? timestamp
    : null
}

export function extract(text = '') {
  if (typeof text !== 'string') return []
  const out = []
  for (const raw of (text || '').slice(0, 6000).split(/(?<=[.!?])\s+|(?<=[。！？])|[\r\n]+/)) {
    const quote = raw.trim().replace(/[。！]$/, '')
    if (
      !quote ||
      /[?？]|\b(?:won't|never|not|might|if|may|could|cannot|can't)\b|不承诺|不会|未锁|未销毁|没有|不锁|不销毁|未撤销|如果|可能|是否|了吗|能否|并非|[’']t\b/i.test(
        quote,
      )
    )
      continue
    for (const [kind, re, reason, key] of rules) {
      if (!re.test(quote)) continue
      if (key === 'live' && !/直播|stream|television|radio|news|live on pump/i.test(quote)) continue
      if (kind === '费用分配' && !/\d+\s*%|\ball\b|分配|donat|distributed|go to|go into|paid/i.test(quote))
        continue
      out.push({ quote, kind, reason, key, deadline: deadlineOf(quote) })
    }
  }
  return out.slice(0, 15)
}
export function evaluateClaim(c, observed, now) {
  const due = c.deadline
  const status = due == null ? '待核实' : verdict({ verifiedSource: true, deadline: due, now })
  if (c.key === 'live' && observed.live === true)
    return { status: '部分佐证', reason: 'Pump.fun 采样时显示在播。' + c.reason }
  if (!['mint', 'freeze'].includes(c.key) || !Number.isSafeInteger(observed.slot) || observed.slot <= 0)
    return { status, reason: c.reason }
  const value = observed[c.key]
  if (value === undefined) return { status, reason: c.reason }
  const evidence = 'Solana Slot ' + observed.slot + ' · ' + c.key + 'Authority = ' + String(value)
  if (value !== null) return { status, reason: '当前未确认权限撤销。' + evidence }
  const simple =
    /^(?:we (?:will )?)?(?:revoke (?:the )?(?:mint|freeze) authority|(?:mint|freeze) authority (?:is |will be )?(?:revoked|disabled)|no (?:mint|freeze) authority|放弃增发权限|撤销增发权限|增发权限已撤销|放弃冻结权限|撤销冻结权限|冻结权限已撤销)(?: by \d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?Z)?[.!]?$/i.test(
      c.quote,
    )
  return {
    status: simple && (!/ by /i.test(c.quote) || (due !== null && now <= due)) ? '状态已核实' : '部分佐证',
    reason: evidence + '。当前权限已撤销，仅核实状态，不证明操作人或具体执行时间。',
  }
}
