# MemeProof | X Layer × Pump.fun

[正式产品](https://memeproof.fun/) · [数据看板](https://memeproof.fun/#stats) · [主网核验](https://memeproof.fun/#mainnet) · [原始凭证](public/mainnet.json) · [运行指南](HACKATHON.md)

## 作品简介

当项目简介写着“75% 的供应量已锁仓”，普通玩家如何区分声明和事实？MemeProof 按代币地址保留声明、创建钱包、可核对的交易和判断结果。用户可以在网页改动前下载签名原件，事后独立验证内容。主网样本为 Fartcoin 的同钱包项目快照，收录 30 个地址，可对比同名代币。另保留[旧版锁仓声明样本](public/hurricane.json)供复验。采集服务签名不代表发行人背书。

## 团队与受众

独立开发者石头（Stone），负责产品、开发、数据核验和运营。公开项目联系渠道为 [GitHub 仓库](https://github.com/stong123456/memeproof)。服务对象是需要核查项目历史的 Meme 玩家、社区接管成员和钱包数据团队。

## 用户路径与商业模式

1. 用户粘贴代币地址，以 Developer DNA 对比同一创建钱包的历史项目和承诺依据。
2. 关注后通过 Promise Alert 查看声明变更、临期和创建钱包余额变化。采集有间隔，余额减少不能直接视为卖出。
3. MemeLeague 用 Solana finalized 曲线状态判定一小时挑战。Proof Passport 签署整体战绩摘要，避免只展示成功案例。无押注或代币奖励。
4. 个人核验与下载免费，选择永久存证的用户自行支付 OKB 网络费。后续拟向钱包和行情终端按调用量提供结构化证据 API，向社区提供批量订阅与告警服务。计划通过试点客户的重复调用、留存、付费意愿与单位采集成本验证可持续性。目前未验证营收，不出售评级或删除结论。

## 活动期新增工作

以 [21583b9 后的提交](https://github.com/stong123456/memeproof/compare/21583b9...main) 为保守对比范围。已有采集器、签名与单凭证合约不重复计入创新。

| 提交 | 新增内容 |
| --- | --- |
| 89674d0、588f362 | 可携带的 ML-DSA 凭证、独立复验、挑战判断和结算 |
| 31c7780、694b4cf | X Layer 登录、跨设备关注与战绩持久化 |
| 16a8e4d | Developer DNA、Promise Alert、Proof Passport 及各自的签名快照 |
| 02db756、ca9a6be | 地址级行情链接、生态入口与新手指南 |
| 本次提交 | 生产签名样本、公开指标、交易找回、云端回执去重和主网比对 |

## 双生态案例

- [量子猫原件](public/quantum-cat.json) · [X Layer 原生案例](https://memeproof.fun/#cat)。快照区块 79926348，记录代码哈希、最小代理实现地址、供应量及池地址余额。发行区块 79260470 的[初始铸币交易](https://www.oklink.com/x-layer/tx/0x7e075e195667829b2cbd705612e800847e171f548bd0a24fe687743ec0ea3833)由外部地址调用合约触发，不能作为 MemeProof 存证交易提交。权限接口无结果，未据此认定放权。前十地址占比来自 OKX 行情页，与主网区块不是同一统计口径。
- [Fartcoin 原件](public/mainnet.json) · [Pump.fun 跨链案例](https://memeproof.fun/#fartcoin)。保留同创建钱包的 30 个样本。
- 两个样本独立签名、分别部署。核对 /api/stats 的 cat 与 example 两个回执字段，仅在部署成功时才有可提交的项目交易。量子猫摘要为 0xb5ad75e443b3a3c19633909f37df50b9b7d54b8c0c6b2ec8472f794ba08c4a4a。
- 热门代币来自 [OKX Wallet 公共行情页](https://web3.okx.com/zh-hans/token/x-layer)，按样本一小时成交额排序。网页不可用时标注缓存时间或回退到独立的 24 小时池榜，不混排。
- The native X Layer case records Quantum Cat contract state and issuance evidence. The Pump.fun case captures a Fartcoin creator history. Both use independent X Layer signatures. An underlying token transaction is not a MemeProof deployment.

## 评委复现

打开[固定案例](https://memeproof.fun/#mainnet)，下载 JSON，点击「主网复验」，使用 X Layer 196 只读验签。若已有交易，复制页面交易哈希填入复验框。无需连接钱包、开通数据库或支付费用。

在 Node 24.14+（24.x）下执行以下命令。最后一条为模拟，不广播交易。

~~~sh
npm ci --ignore-scripts
node verify.mjs public/quantum-cat.json
node verify.mjs public/mainnet.json --offline
node verify.mjs public/mainnet.json
node verify.mjs public/mainnet.json --simulate
~~~

- 代币 [Fartcoin](https://pump.fun/coin/9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump)
- 原文载荷 SHA-256 为 `0x2d92886975630f0563cefd4be7d9236c19138b950fa38dd9dd8fa757a5212e5f`
- 生产公钥 SHA-256 为 `0x1717cb40ad17c5243d66c37a9ccf2f11198500a50d5f07c59df4d19ccd7594a9`
- 一次主网只读核验高度为 79924641。复验时高度会更新。
- [公开回执数据](https://memeproof.fun/api/stats) 中的 example.txid 和 example.addr 为对应部署交易和合约。字段缺失代表尚未登记，不能将预编译地址、样本摘要或模拟当作项目交易提交。
- 取得交易后运行 `node verify.mjs public/mainnet.json 0x实际交易哈希`，比对创建输入、交易状态、规范区块、零转账金额及合约运行代码。合约构造阶段调用预编译，交易输入包含签名和公钥，运行代码保存摘要和公钥哈希。原文需独立保存。

## 指标口径

看板每分钟读取生产数据。收录项目、声明条目和创建地址为当前采集窗口，免费实例重启会重建。挑战身份按游客或钱包标识去重，非真实人数。签发数为已登记的唯一内容摘要，包含服务采集和参赛样本。存证数只计核验成功的不同摘要。无需登录即可查看聚合结果。指标不代表自然增长、收入或所有链上活动。

## English summary

MemeProof helps meme traders and community researchers check what a project promised and preserve the evidence behind a decision. Developer DNA links launches by creator wallet. Promise Alert surfaces changes and deadlines. Proof Passport records prediction outcomes. A signed snapshot preserves the wording of a claim without certifying its truth.

Stone is the solo builder. Individual checks are free. Metered evidence APIs for wallets and community alerts are proposed revenue channels. Revenue and external adoption are unproven.

Download the [signed Fartcoin specimen](https://memeproof.fun/mainnet.json) and follow the commands above. ML-DSA-65 verification runs on X Layer mainnet. A confirmed deployment binds the digest to a public key hash. Check the [live receipt](https://memeproof.fun/#mainnet) before citing any contract. Read-only verification and gas simulation do not create onchain records.

## 90 秒演示分镜

| 时间 | 画面与解说 |
| --- | --- |
| 0–15 秒 | 首页选择量子猫，点击「主网复验」，展示 ML-DSA-65 签名与部署匹配结果。 |
| 15–35 秒 | 复制公开核验链接，打开交易和原件，在浏览器比对摘要、公钥和签名。 |
| 35–50 秒 | 回到承诺动态查看原话和核验状态，解释证据不足时保留待核实。 |
| 50–75 秒 | 从数据覆盖率进入详情，说明机制通过率分母。切到榜单，展开资金异动的交易依据。 |
| 75–90 秒 | 展示 X Layer 钱包登录和免费挑战，说明判断与结算各有独立凭证。 |

## 已确认的主网部署

[代币存证库](https://memeproof.fun/#mainnet) 按代币地址展示公开的 X Layer 原生核验与 Pump.fun 创建钱包记录。即时价格、头像、市值和成交额来自 OKX Wallet 行情页面，独立于已签名原件。个人战绩与提醒不入库。

| 样本 | X Layer 存证合约 | 部署区块 |
| --- | --- | --- |
| [量子猫交易](https://www.oklink.com/x-layer/tx/0x7c3097314dd41e8509b01e019cf90882cfbbf1c1856d0475fc0304991b717170) | 0x7daf1b1b2de7eea5a1bd782e23345cb2de0e01fa | 79926955 |
| [Fartcoin 交易](https://www.oklink.com/x-layer/tx/0x758c5315cb94421b34a2b350944da15eb61984634af22fc439014ae080c6525a) | 0x18a20d593700da59681d7f860afe64a50ca82927 | 79926965 |

~~~sh
node verify.mjs public/quantum-cat.json 0x7c3097314dd41e8509b01e019cf90882cfbbf1c1856d0475fc0304991b717170
node verify.mjs public/mainnet.json 0x758c5315cb94421b34a2b350944da15eb61984634af22fc439014ae080c6525a
~~~

