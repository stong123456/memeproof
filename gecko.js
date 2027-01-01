import {readText} from './network.js'
let retryAt=0
const calls=[]
export async function geckoRead(url,priority=false){
  const now=Date.now()
  while(calls.length && calls[0]<=now-60000)calls.shift()
  if(now<retryAt || calls.length>=(priority?9:4)) throw Error('行情请求排队')
  calls.push(now)
  const response=await fetch(url,{signal:AbortSignal.timeout(4900),redirect:'error'})
  if(response.status===429){
    const value=response.headers.get('retry-after')
    const delay=Number(value)*1000 || Date.parse(value)-Date.now() || 65000
    retryAt=Date.now()+Math.max(60000,delay)
  }
  return JSON.parse(await readText(response,2*1024*1024))
}
