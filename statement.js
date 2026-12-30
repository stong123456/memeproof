// Keep the quoted source, its observation times and the verdict in one signature.
// Never attach a previous interpretation to a newer, different description.
export function statement(data) {
  if (data.failed || !data.id || !data.latest || !data.seen || typeof data.description !== 'string')
    return null
  return {
    mint: data.id,
    creator: data.creator,
    creation: data.tx,
    source: 'https://pump.fun/coin/' + data.id,
    description: data.description,
    claims: data.claims,
    checked: data.checked,
    observed: { first: data.seen, last: data.latest, assessed: data.checked },
    history: data.history || [],
    samples: data.samples || [],
  }
}

export function reportSource(project, data) {
  const source = statement(data)
  if (
    source &&
    source.mint === project.id &&
    source.creator === project.creator &&
    source.description === (project.description || '')
  )
    return source
  return {
    mint: project.id,
    creator: project.creator,
    creation: project.tx,
    source: 'https://pump.fun/coin/' + project.id,
    description: project.description,
    claims: [],
    sourceStatus: '未取得同一版本的声明判定',
  }
}

export function correlate(social, wallet) {
  for (const post of social.posts)
    for (const c of post.claims) {
      c.result = '待核实'
      if (!post.mentionsMint) {
        c.reason = '原帖未包含本币完整地址，不自动归因。'
        continue
      }
      if (c.kind === '锁仓' && /\blp\b|liquidity|流动性|锁池/i.test(c.quote)) {
        c.reason = '仅覆盖代币锁仓，不能以此确认 LP 或流动性锁定。'
        continue
      }
      if (c.kind === '锁仓' && wallet.locks?.items.some((x) => x.fromCreator && x.confirmed)) {
        c.result = '部分佐证'
        c.reason = '找到创建者代币锁仓。比例基准、约定时区和 LP 锁定仍需单独核实。'
      }
      if (c.kind === '销毁' && wallet.txs.some((x) => x.burns.some((b) => b.attributed))) {
        c.result = '部分佐证'
        c.reason = '检测到创建者执行的销毁，仍需比对承诺数量与时间。'
      }
    }
}
