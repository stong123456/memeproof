import {fetchJson,fetchText} from './network.js'
import {account} from './announcements.js'
export function normalizeX(raw){
 if(typeof raw!=='string')return
 let url=raw.trim()
 try{url=decodeURIComponent(url.replace(/^https?:\/\/(?=https?%3A)/i,''))}catch{return}
 const a=account(url)
 if(!a)return
 return 'https://x.com/'+a.handle+(a.id?'/status/'+a.id:'')
}
export async function extraPosts(a){
 const posts=[]
 const add=(author,id,text,date,primary=true)=>{
   if(author?.toLowerCase()!==a.handle.toLowerCase()||!/^\d{10,22}$/.test(id)||typeof text!=='string'||!text.trim()||text.length>10000)return
   if(a.id && id!==a.id)return
   posts.push({source:'https://x.com/'+a.handle+'/status/'+id,text,date,primary})
 }
 const opt={signal:AbortSignal.timeout(6000)}
 const tasks=[]
 if(a.id){
   tasks.push(fetchJson('https://cdn.syndication.twimg.com/tweet-result?id='+a.id+'&lang=en',opt).then(t=>{
    if(!t.retweeted_status&&!t.quoted_tweet&&!/^RT @/.test(t.text))add(t.user?.screen_name,t.id_str,t.text,t.created_at)
   }))
   tasks.push(fetchJson('https://publish.twitter.com/oembed?omit_script=true&url='+encodeURIComponent('https://twitter.com/'+a.handle+'/status/'+a.id),opt).then(t=>{
    const author=account(t.author_url)?.handle
    const text=t.html?.match(/<p\b[^>]*>([\s\S]*?)<\/p>/)?.[1]?.replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'').replaceAll('&amp;','&')
    if(account(t.url)?.id===a.id)add(author,a.id,text,new Date(Number((BigInt(a.id)>>22n)+1288834974657n)).toISOString())
   }))
 }
 if(!a.id){
   tasks.push(fetchText('https://nitter.net/'+a.handle+'/rss',opt).then(xml=>{
     for(const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)){
       const item=m[1],link=item.match(/<link>https:\/\/nitter\.net\/(\w+)\/status\/(\d+)/)?.slice(1)
       const creator=item.match(/<dc:creator>@(\w+)<\/dc:creator>/)?.[1]
       if(!link||creator?.toLowerCase()!==link[0].toLowerCase())continue
       const text=item.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.replace(/^<!\[CDATA\[|\]\]>$/g,'')
       if(text&&!/^(RT |R to )/.test(text))add(link[0],link[1],text,item.match(/<pubDate>([^<]+)/)?.[1],false)
     }
   }))
 }
 await Promise.allSettled(tasks)
 return posts.slice(0,20)
}
