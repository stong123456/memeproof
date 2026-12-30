export function verdict({ verifiedSource, disputed, deadline, metAt, confirmedMiss, now }) {
  if (disputed) return '争议中'
  if (verifiedSource !== true) return '来源待核实'
  if (![deadline, now].every((n) => Number.isSafeInteger(n) && n >= 0)) return '待核实'
  if (metAt != null) {
    if (confirmedMiss === true) return '争议中'
    if (!Number.isSafeInteger(metAt) || metAt < 0 || metAt > now) return '待核实'
    return metAt <= deadline ? '按期完成' : '逾期完成'
  }
  if (now <= deadline) return '进行中'
  return confirmedMiss === true ? '未达标' : '到期待核实'
}
