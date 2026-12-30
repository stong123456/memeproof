import React from 'react'
import { BookOpen, Layers, ExternalLink, ShieldCheck } from 'lucide-react'
import './guide.css'

function Out({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ExternalLink size={15} />
    </a>
  )
}
export function Ecosystem() {
  return <Out href="https://web3.okx.com/zh-hans/xlayer/ecosystem">探索 X Layer 生态</Out>
}
export function PumpGuide() {
  return (
    <details className="mp-guide">
      <summary>
        <BookOpen size={18} />
        Pump.fun 新手指南
      </summary>
      <ol>
        <li>
          <b>先对地址，再看 K 线</b>
          <p>
            名字和头像可以重复。复制项目卡片上的代币地址，点击「看 K 线」，核对 Pump.fun
            页面上的完整地址。每根 K 线记录一段时间内的开盘、最高、最低和收盘价。
          </p>
        </li>
        <li>
          <b>看懂联合曲线和毕业</b>
          <p>
            代币发行初期，买卖会沿着一条定价曲线改变价格。曲线完成后，代币进入迁移至 PumpSwap
            的阶段，俗称「毕业」。MemeLeague 只判断一小时内曲线是否完成，毕业不代表价格会继续上涨。
          </p>
        </li>
        <li>
          <b>回到档案查承诺</b>
          <p>
            在 Developer DNA
            查看同一钱包发过哪些币，再对照项目原文、截止时间和链上证据。点星标关注后，登录钱包可在「我的关注」跟踪变化。游客关注需先导入。
          </p>
        </li>
      </ol>
      <div className="guide-actions">
        <Out href="https://pump.fun/docs/create-coin">官方发行说明</Out>
        <Out href="https://pump.fun/docs/fees">费用规则</Out>
      </div>
    </details>
  )
}
export function Explore({ verify }) {
  return (
    <div id="ecosystem">
      <h2 className="title">新手指南与生态</h2>
      <div className="guide-pair">
        <article>
          <h3>
            <BookOpen /> Pump.fun
          </h3>
          <p>第一次看盘？从核对代币地址开始，了解 K 线和「毕业」的含义。</p>
          <PumpGuide />
        </article>
        <article>
          <h3>
            <Layers /> X Layer
          </h3>
          <p>去 OKX 查看链上应用，或用 MemeProof 复验一份后量子签名凭证。只读验签无需支付网络费。</p>
          <div className="guide-actions">
            <Ecosystem />
            <button onClick={() => verify(true)}>
              <ShieldCheck size={17} />
              复验凭证
            </button>
          </div>
        </article>
      </div>
    </div>
  )
}
