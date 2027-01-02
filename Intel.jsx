import { Cards, PassportData, pin } from './Cards.jsx'
import { L } from './locale.js'
import React, { useState, useEffect } from 'react'
import { Anchor } from './Background.jsx'
import { inspectReceipt, checkFingerprint, hashText } from './receipt.js'
import { safeLink } from './links.js'
import { Bell, Fingerprint, ShieldCheck } from 'lucide-react'
import './intel.css'

async function read(path, wallet, at) {
  const headers = wallet ? { 'X-MemeProof-Wallet': wallet } : {}
  if (at) headers['X-Read-At'] = String(at)
  const r = await fetch('/api/' + path, {
    headers,
    method: at ? 'POST' : 'GET',
    signal: AbortSignal.timeout(30000),
  })
  const data = await r.json()
  if (!r.ok) throw Error(data.error || '数据源暂不可用，请稍后重试')
  return data
}
const time = (n) => new Date(n).toLocaleString('zh-CN')
function Proof({ path, wallet, verify, label }) {
  const [item, set] = useState(null),
    [busy, spin] = useState(false),
    [error, fail] = useState('')
  async function load() {
    spin(true)
    fail('')
    try {
      const receipt = await read(path, wallet)
      const { snapshot: s, fingerprint } = inspectReceipt(receipt)
      checkFingerprint(fingerprint, pin)
      if (
        path.startsWith('native?')
          ? s.kind !== 'native' || s.token !== path.slice(9).toLowerCase()
          : path.startsWith('dna?')
            ? s.kind !== 'dna' || s.mint !== path.slice(6)
            : path === 'alertproof'
              ? s.kind !== 'alerts'
              : s.kind !== 'passport' || s.account !== hashText('wallet:196:' + wallet).slice(2)
      )
        throw Error('快照类型不匹配')
      set({ s, receipt })
    } catch (e) {
      fail(e.message)
    } finally {
      spin(false)
    }
  }
  const s = item?.s
  return (
    <div className="mp-proof">
      <button disabled={busy} onClick={load}>
        <ShieldCheck size={17} />
        {busy ? '正在采集并验签…' : item ? '重新生成快照' : label}
      </button>
      {error && <p role="alert">{error}</p>}
      {s && (
        <>
          {s.kind === 'native' && <NativeInfo s={s} />}
          {s.kind === 'dna' && (
            <>
              <p>
                创建钱包 ·{' '}
                <a href={'https://solscan.io/account/' + s.creator} target="_blank" rel="noreferrer">
                  {s.creator} ↗
                </a>
              </p>
              <strong>
                {s.projects.length} 个项目 · {s.completed} 个曲线已完成 · {s.verified}/{s.claimsCount}{' '}
                条承诺状态已核实
              </strong>
              <p>
                {s.total === null
                  ? '创建记录接口暂不可用，仅展示本项目。'
                  : 'Pump.fun 返回总数 ' + s.total + '，展示含当前项目在内最多 30 个同钱包项目。'}
                前 5 项按需核对权限。状态核实不代表按期履约。
              </p>
              {s.projects.map((p) => (
                <details key={p.mint}>
                  <summary>
                    {p.symbol} · {p.complete === null ? '状态未知' : p.complete ? '曲线已完成' : '曲线未完成'}{' '}
                    · {p.claims.length}
                    {L(' 条承诺', '  claims')}
                  </summary>
                  <a href={p.source} target="_blank" rel="noreferrer">
                    {p.mint} ↗
                  </a>
                  {p.claims.map((c, i) => (
                    <p key={i}>
                      <b>{c.status}</b> · {c.quote}
                      <br />
                      {c.reason}
                    </p>
                  ))}
                </details>
              ))}
            </>
          )}
          {s.kind === 'passport' && (
            <>
              <strong>
                {L('累计命中', 'Hits')} {s.hits}/{s.scored} · {L('连中', 'Streak')} {s.streak}
              </strong>
              <p>
                {L('近 30 天命中', '30-day hits')} {s.recent.hits}/{s.recent.scored} ·{' '}
                {L('预测曲线未按期完成的命中次数', 'Correct negative picks')} {s.avoided}/{s.negative} ·{' '}
                {L('待结算', 'Pending')} {s.pending} · {L('证据不足', 'Inconclusive')} {s.unknown}.{' '}
                {L('后两项不计入命中率。', 'Pending and inconclusive picks are excluded.')}
              </p>
              <PassportData s={s} />
              <Cards key={item.receipt.digest} s={s} file={item.receipt} />
              <p>
                {L(
                  '公开后可见账户摘要、判断时间、凭证摘要和结果，可被关联。分享前请确认。',
                  'Sharing reveals linkable account and pick hashes, timestamps and results. Review before publishing.',
                )}
              </p>
            </>
          )}
          {s.kind === 'alerts' && (
            <p>已记录 {s.events.length} 条提醒。下载文件含个人到期记录和来源，请妥善保管。</p>
          )}
          <p>
            ML-DSA-65 {L('本地验签通过', 'Verified locally')} · {time(s.checked)}
          </p>
          <button onClick={() => verify(item.receipt)}>
            {L('查看原文、下载与主网复验', 'Inspect, save & verify')}
          </button>
          <Anchor key={item.receipt.digest} receipt={item.receipt} pin={() => {}} />
        </>
      )}
    </div>
  )
}
export function DNA({ id, verify }) {
  return (
    <div className="mp-intel">
      <h3>
        <Fingerprint /> Developer DNA
      </h3>
      <p>这个钱包还发过哪些币？展开查看历史项目和承诺依据。</p>
      <Proof path={'dna?q=' + id} verify={verify} label="查创建者历史" />
    </div>
  )
}
export function Passport({ wallet, verify }) {
  return (
    <div className="mp-intel">
      <h3>
        <ShieldCheck /> Quantum Passport
      </h3>
      {wallet ? (
        <Proof path="passport" wallet={wallet} verify={verify} label={L('签发我的护照', 'Issue passport')} />
      ) : (
        <p>
          {L(
            '登录钱包后，可生成近 30 天和累计战绩的后量子签名凭证。',
            'Sign in to generate a post-quantum proof of your recent and lifetime results.',
          )}
        </p>
      )}
    </div>
  )
}
export function Alerts({ wallet, saved, notes, verify, open, active, nav }) {
  const [data, set] = useState(),
    [error, fail] = useState('')
  const key = JSON.stringify([saved.map((x) => x.id), notes.map((n) => n.at)])
  useEffect(() => {
    if (!wallet) return
    let live = true,
      seq = 0
    async function update() {
      const n = ++seq
      try {
        const a = await read('alerts', wallet)
        if (live && n === seq) {
          set(a)
          fail('')
        }
      } catch (e) {
        if (live) {
          set(null)
          fail(e.message)
        }
      }
    }
    update()
    const timer = setInterval(update, 60000)
    window.addEventListener('focus', update)
    return () => {
      live = false
      clearInterval(timer)
      window.removeEventListener('focus', update)
    }
  }, [wallet, key, active])
  const count = data?.events.filter((e) => e.at > data.read).length
  if (!active)
    return count ? (
      <button className="mp-notice" onClick={() => nav('我的关注')}>
        <Bell size={16} />
        Promise Alert · {count} 条未读提醒 →
      </button>
    ) : null
  return (
    <div className="mp-intel">
      <h3>
        <Bell /> Promise Alert · 承诺提醒
      </h3>
      <p>
        关注 X Layer 项目后跟踪公开简介、可读取的关联 X 原帖与合约条件变化。Pump.fun
        另跟踪创建者近期签名减仓。个人截止日按北京时间当晚结束，提前 24
        小时提醒。站内每分钟刷新，服务休眠或来源受限可能漏报。
      </p>
      {!wallet ? (
        <p>请先登录钱包，开启跨设备提醒。</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : !data ? (
        <p>正在同步…</p>
      ) : (
        <>
          <details>
            <summary>
              监测进度 · {data.coverage.filter((x) => x.checked).length}/{data.coverage.length} 已采样
            </summary>
            {data.coverage.map((x) => (
              <p key={x.mint}>
                {saved.find(
                  (p) => p.id === x.mint || (x.mint.startsWith('0x') && p.id.toLowerCase() === x.mint),
                )?.symbol || x.mint}{' '}
                · {x.checked ? time(x.checked) : '等待首次采样或来源暂不可用'}{' '}
                {x.limited ? ' · X 覆盖有限' : ''} {x.errors?.join('、')}
              </p>
            ))}
          </details>
          {!!count && (
            <button
              onClick={async () => {
                try {
                  await read('seen', wallet, data.checked)
                  set((old) => ({ ...old, read: data.checked }))
                } catch (e) {
                  fail(e.message)
                }
              }}
            >
              全部标为已读 · {count}
            </button>
          )}
          {!data.events.length && <p>暂无提醒。新变化会出现在这里。</p>}
          {data.events.map((e, i) => (
            <details key={e.mint + e.at + i}>
              <summary>
                {e.at > data.read ? '🟡 ' : ''}
                {e.symbol} · {e.title} · {time(e.deadline || e.at)}
              </summary>
              <p>{e.text}</p>
              {safeLink(e.source) && (
                <a href={e.source} target="_blank" rel="noreferrer">
                  核对来源 ↗
                </a>
              )}{' '}
              <button
                onClick={() =>
                  open(
                    saved.find(
                      (x) => x.id === e.mint || (e.mint.startsWith('0x') && x.id.toLowerCase() === e.mint),
                    ) || {
                      id: e.mint,
                      symbol: e.symbol,
                      chain: e.mint.startsWith('0x') ? 'X Layer' : 'Solana',
                    },
                  )
                }
              >
                查看项目
              </button>
            </details>
          ))}
          <Proof path="alertproof" wallet={wallet} verify={verify} label="签发提醒快照" />
        </>
      )}
    </div>
  )
}
export function Native({ id, verify }) {
  return (
    <div className="mp-intel">
      <h3>X Layer 原生核验</h3>
      <p>检查代码、供应量、发行记录、持仓和交易池。结果按地址生成，缺失数据不会当作安全信号。</p>
      <Proof path={'native?q=' + id} verify={verify} label="核验代币并签发快照" />
    </div>
  )
}
export function NativeInfo({ s }) {
  const c = s.creation
  return (
    <div className="native-facts">
      <b>
        {s.symbol} · 主网区块 #{s.height}
      </b>
      <p>
        总供应量 {s.supply} · 精度 {s.decimals}
      </p>
      <p>
        OKX 前十地址持仓占比 {s.top10 == null ? '暂缺' : s.top10 + '%'} ·
        来自行情页，非同区块统计，可能含池和托管地址。
      </p>
      <p>
        owner() {s.owner || '未能读取'} · paused(){' '}
        {s.paused == null ? '未能读取' : s.paused ? '已暂停' : '未暂停'}。接口未返回值不代表已放弃权限。
      </p>
      {c ? (
        <>
          <p>代码出现区块 #{c.height}</p>
          {c.txid && (
            <>
              <a target="_blank" rel="noreferrer" href={'https://www.oklink.com/x-layer/tx/' + c.txid}>
                {c.direct ? '直接部署' : c.mintLog ? '同区块初始铸币' : '同区块首笔日志'}交易 ↗
              </a>
              <p>交易发起地址 {c.initiator}</p>
              <p>调用目标 {c.target || '合约创建'} · 不能据此确认实际控制人。</p>
            </>
          )}
        </>
      ) : (
        <p>创建记录暂不可用</p>
      )}
      {s.pair ? (
        <>
          <p>已核对交易池 {s.pair.pool}</p>
          {s.pair.assets.map((a) => (
            <p key={a.token}>
              {a.symbol || a.token} · 池地址余额 {a.balance ?? '未知'}
            </p>
          ))}
          <p>余额不代表锁仓或可用流动性。</p>
        </>
      ) : (
        <p>未核对到匹配交易池</p>
      )}
      <details>
        <summary>合约代码与区块依据</summary>
        <p>代币 {s.token}</p>
        <p>
          {s.size} 字节 · Keccak-256 {s.codeHash}
        </p>
        {s.implementation && <p>最小代理实现地址 {s.implementation}</p>}
        <p>区块哈希 {s.blockHash}</p>
      </details>
    </div>
  )
}
