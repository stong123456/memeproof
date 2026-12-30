export const windowMs = 60 * 60 * 1000
// The completion flag is monotonic. A late positive alone cannot date the transition.
export function outcome(pick, sample) {
  if (
    sample?.address !== pick.start.address ||
    typeof sample.complete !== 'boolean' ||
    !Number.isSafeInteger(sample.slot) ||
    sample.slot <= pick.start.slot ||
    !Number.isSafeInteger(sample.time) ||
    sample.time < pick.checked
  )
    return null
  if (sample.complete && sample.time > pick.deadline) return 'unknown'
  if (!sample.complete && sample.time < pick.deadline) return null
  return pick.choice === sample.complete ? 'hit' : 'miss'
}

export function checkGame(snapshot, hashText) {
  const { domain, kind, rule, mint, symbol, deadline, choice, start, checked, sample, status } = snapshot
  const result = kind === 'league-result'
  const submitted = result ? snapshot.submitted : checked
  const timestamp = (t) => Number.isSafeInteger(t) && t >= 0 && t <= 8640000000000000
  if (
    rule !== 'pump-curve-1h/v1' ||
    typeof mint !== 'string' ||
    typeof choice !== 'boolean' ||
    !timestamp(checked) ||
    !timestamp(submitted) ||
    deadline !== submitted + windowMs ||
    !Number.isSafeInteger(start?.slot) ||
    start.slot <= 0 ||
    typeof start.address !== 'string' ||
    !timestamp(start.time) ||
    start.time > submitted ||
    submitted - start.time > 90000 ||
    start.complete !== false
  )
    throw Error('判断凭证的时间或采样不一致')
  if (result) {
    const pick = {
      domain,
      kind: 'league-pick',
      rule,
      mint,
      symbol,
      checked: submitted,
      deadline,
      choice,
      start,
    }
    if (
      !['hit', 'miss', 'unknown'].includes(status) ||
      outcome(pick, sample) !== status ||
      sample.time > checked ||
      snapshot.prediction !== hashText(JSON.stringify(pick))
    )
      throw Error('结算与原判断或采样不匹配')
  }
}
