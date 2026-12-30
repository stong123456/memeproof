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
