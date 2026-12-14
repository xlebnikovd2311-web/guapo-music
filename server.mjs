// guapo music · requires Node.js 20+
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {analyzePcm} from './audio-analysis.mjs'
const env=process.env, port=Number(env.PORT)||4173
const tracks=['Cold Funk','Chill Wave','Funkorama','Cut and Run','Killing Time','Hustle','Club Diver','Local Forecast','Wallpaper','EDM Detection Mode','The Complex']
const config={guapo:4,archive:true,openverse:false,ccmixter:false,youtube:env.YTDLP_ENABLED==='1'||!!env.YOUTUBE_API_KEY,youtubeYtdlp:env.YTDLP_ENABLED==='1',soundcloud:!!(env.SOUNDCLOUD_CLIENT_ID&&env.SOUNDCLOUD_CLIENT_SECRET)}
const analysisCache=new Map(),analysisPending=new Map()
let appleChartCache={until:0,data:null,pending:null}
const types={'index.html':'text/html','manifest.webmanifest':'application/manifest+json','icon.svg':'image/svg+xml','sw.js':'text/javascript','stems.js':'text/javascript','catalog.json':'application/json','vocals.onnx':'application/octet-stream'}
const waveAssets={'pocherk.woff2':'font/woff2','playfair-OFL.txt':'text/plain','wave.css':'text/css','wave.js':'text/javascript','telegram.js':'text/javascript','ribbon.webp':'image/webp','manrope.woff2':'font/woff2','manrope-OFL.txt':'text/plain'}
let credential,refresh
function curl(url,{headers={},range='',timeout=12000,maxBytes=3000000,body=null}={}){
 return new Promise((resolve,reject)=>{
  const args=['--silent','--show-error','--location','--fail','--proto','https','--proto-redir','=https','--max-redirs','3','--max-time',String(Math.ceil(timeout/1000)),'--user-agent','GuapoMusic/1.0 (web music player)']
  for(const [key,value] of Object.entries(headers))args.push('--header',key+': '+value)
  if(body!==null){args.push('--request','POST','--data',body)}
  if(range&&/^bytes=\d+-\d*$/.test(range))args.push('--header','Range: '+range)
  args.push('--write-out','\n__GUAPO_META__%{http_code}\n%{content_type}\n%header{content-range}\n%header{accept-ranges}',url)
  const child=spawn('curl',args,{stdio:['ignore','pipe','pipe']});let chunks=[],size=0,stderr='',closed=false
  const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('timeout'))},timeout+500)
  child.stdout.on('data',data=>{size+=data.length;if(size>maxBytes+512){child.kill('SIGKILL');if(!closed){closed=true;clearTimeout(timer);reject(Error('size'))}}else chunks.push(data)})
  child.stderr.on('data',data=>{if(stderr.length<500)stderr+=data.toString()})
  child.on('error',e=>{if(!closed){closed=true;clearTimeout(timer);reject(e)}})
  child.on('close',code=>{if(closed)return;closed=true;clearTimeout(timer);if(code!==0)return reject(Error('upstream '+code+' '+stderr.slice(0,120)));const all=Buffer.concat(chunks),marker=Buffer.from('\n__GUAPO_META__');let i=all.lastIndexOf(marker);if(i<0)return reject(Error('upstream metadata'));let meta=all.subarray(i+marker.length).toString().trim().split('\n');resolve({body:all.subarray(0,i),status:Number(meta[0]),type:meta[1]||'',range:meta[2]||'',acceptRanges:meta[3]||''})})
 })
}
async function curlJson(url,opts={}){
 const result=await curl(url,{...opts,maxBytes:3000000})
 if(result.status<200||result.status>=300)throw Error('HTTP '+result.status)
 return JSON.parse(result.body.toString('utf8'))
}
function decodeForAnalysis(bytes){
 return new Promise((resolve,reject)=>{
  const child=spawn('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-threads','1','-i','pipe:0','-t','45','-vn','-ac','1','-ar','22050','-f','f32le','pipe:1'],{stdio:['pipe','pipe','pipe']})
  const chunks=[];let size=0,stderr='',done=false
  const finish=(error,result)=>{if(done)return;done=true;clearTimeout(timer);if(error)reject(error);else resolve(result)}
  const timer=setTimeout(()=>{child.kill('SIGKILL');finish(Error('decoder timeout'))},12000)
  child.stdout.on('data',data=>{size+=data.length;if(size>5_000_000){child.kill('SIGKILL');finish(Error('decoder output too large'));return}chunks.push(data)})
  child.stderr.on('data',data=>{if(stderr.length<500)stderr+=data.toString()})
  child.on('error',error=>finish(error))
  child.on('close',code=>{
   if(code!==0)return finish(Error('decoder failed '+stderr.slice(0,200)))
   try{finish(null,analyzePcm(Buffer.concat(chunks)))}catch(error){finish(error)}
  })
  child.stdin.on('error',()=>{})
  child.stdin.end(bytes)
 })
}
async function analyzeAudius(id){
 return analyzeStream('audius:'+id,()=>curl('https://api.audius.co/v1/tracks/'+encodeURIComponent(id)+'/stream?app_name=GuapoMusic',{timeout:25000,maxBytes:4_600_000,range:'bytes=0-4194303'}))
}
async function analyzeApple(id){
 if(!/^\d{1,15}$/.test(id))throw Error('track id')
 return analyzeStream('apple:'+id,async()=>{
  const lookup=await curlJson('https://itunes.apple.com/lookup?country=ru&id='+encodeURIComponent(id),{timeout:12000})
  const url=lookup.results?.find(x=>String(x.trackId)===id)?.previewUrl
  if(!url||!/^https:\/\/audio-ssl\.itunes\.apple\.com\//i.test(url))throw Error('preview unavailable')
  return curl(url,{timeout:15000,maxBytes:4_600_000,range:'bytes=0-4194303'})
 })
}
async function analyzeStream(id,fetchAudio){
 const cached=analysisCache.get(id)
 if(cached&&cached.until>Date.now())return cached.result
 if(analysisPending.has(id))return analysisPending.get(id)
 if(analysisPending.size>=2)throw Error('analysis busy')
 const job=(async()=>{
  // Only fetch the first 4 MiB: enough for a useful analysis window on typical
  // music bitrates, while avoiding a full song download on Railway.
  const response=await fetchAudio()
  if(response.status<200||response.status>=300||!/^audio\/|^application\/octet-stream/i.test(response.type))throw Error('audio unavailable')
  const result=await decodeForAnalysis(response.body)
  analysisCache.set(id,{result,until:Date.now()+30*86400000})
  while(analysisCache.size>1000)analysisCache.delete(analysisCache.keys().next().value)
  return result
 })()
 analysisPending.set(id,job)
 try{return await job}finally{analysisPending.delete(id)}
}
async function appleChart(){
 if(appleChartCache.data&&appleChartCache.until>Date.now())return appleChartCache.data
 if(appleChartCache.pending)return appleChartCache.pending
 appleChartCache.pending=(async()=>{
  const feed=await curlJson('https://rss.applemarketingtools.com/api/v2/ru/music/most-played/100/songs.json',{timeout:12000})
  const ranked=Array.isArray(feed?.feed?.results)?feed.feed.results:[]
  const ids=ranked.map(x=>String(x.id||'')).filter(id=>/^\d{1,15}$/.test(id)).slice(0,100)
  if(!ids.length)throw Error('chart unavailable')
  const lookup=await curlJson('https://itunes.apple.com/lookup?country=ru&id='+ids.join(','),{timeout:15000})
  const byId=new Map((lookup.results||[]).map(x=>[String(x.trackId),x]))
  const result=ranked.flatMap((x,index)=>{
   const track=byId.get(String(x.id)),preview=track?.previewUrl
   if(!track||!/^https:\/\/audio-ssl\.itunes\.apple\.com\//i.test(preview||''))return []
   return [{id:String(track.trackId),rank:index+1,title:String(track.trackName||x.name||'').slice(0,180),artist:String(track.artistName||x.artistName||'').slice(0,120),album:String(track.collectionName||'' ).slice(0,140),art:String(track.artworkUrl100||x.artworkUrl100||'').replace(/\/\d+x\d+bb\./,'/600x600bb.'),preview,source:String(track.trackViewUrl||x.url||''),releaseAt:String(track.releaseDate||x.releaseDate||''),duration:Number(track.trackTimeMillis)||0,genre:String(track.primaryGenreName||'')}]
  })
  if(!result.length)throw Error('chart previews unavailable')
  appleChartCache={data:result,until:Date.now()+30*60*1000,pending:null}
  return result
 })().catch(error=>{appleChartCache.pending=null;throw error})
 return appleChartCache.pending
}
function runYtDlp(args,{timeout=18000,maxBytes=2500000}={}){
 return new Promise((resolve,reject)=>{
  const child=spawn('yt-dlp',args,{stdio:['ignore','pipe','pipe']});let out=[],size=0,stderr='',closed=false
  const timer=setTimeout(()=>{child.kill('SIGKILL');if(!closed){closed=true;reject(Error('yt-dlp timeout'))}},timeout)
  child.stdout.on('data',data=>{size+=data.length;if(size>maxBytes){child.kill('SIGKILL');if(!closed){closed=true;clearTimeout(timer);reject(Error('yt-dlp response too large'))}}else out.push(data)})
  child.stderr.on('data',data=>{if(stderr.length<1200)stderr+=data.toString()})
  child.on('error',e=>{if(!closed){closed=true;clearTimeout(timer);reject(e)}})
  child.on('close',code=>{if(closed)return;closed=true;clearTimeout(timer);if(code!==0)return reject(Error('yt-dlp failed '+stderr.slice(-500)));resolve(Buffer.concat(out).toString('utf8'))})
 })
}
function validVideoId(id){return /^[A-Za-z0-9_-]{11}$/.test(id||'')}
async function youtubeSearch(q){
 const term=q.replace(/[\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().slice(0,90)
 const raw=await runYtDlp(['--flat-playlist','--dump-single-json','--skip-download','--no-warnings','--ignore-errors','--playlist-end','16','ytsearch16:'+term])
 const data=JSON.parse(raw),entries=Array.isArray(data.entries)?data.entries:[]
 return entries.flatMap(x=>{
  const id=String(x.id||'')
  if(!validVideoId(id)||!x.title)return []
  const duration=Number(x.duration)||0
  if(duration&& (duration<45||duration>900))return []
  const thumbnails=Array.isArray(x.thumbnails)?x.thumbnails:[]
  const art=thumbnails.at(-1)?.url||x.thumbnail||''
  return [{id:'yt'+id,videoId:id,title:String(x.title).slice(0,180),artist:String(x.channel||x.uploader||x.creator||'YouTube').slice(0,100),duration,art,origin:'YouTube',sourceId:'youtube',audio:'/api/youtube/'+id,remote:true,energy:50,bpm:0,key:null}]
 })
}
async function youtubeStreamUrl(id){
 if(!validVideoId(id))throw Error('video id')
 const clients=new Set(['web_safari','android_vr','tv_embedded','ios','android','mweb'])
 const client=String(env.YTDLP_CLIENT||'web_safari')
 const args=['--no-playlist','--no-warnings','--no-progress','--js-runtimes','node']
 if(clients.has(client))args.push('--extractor-args','youtube:player_client='+client)
 args.push('--format','bestaudio[ext=m4a]/bestaudio/best[ext=mp4]/best','--get-url','https://www.youtube.com/watch?v='+id)
 const raw=await runYtDlp(args,{timeout:22000,maxBytes:100000})
 const url=raw.trim().split(/\r?\n/)[0]
 let parsed
 try{parsed=new URL(url)}catch{throw Error('stream URL')}
 if(parsed.protocol!=='https:'||!/(^|\.)googlevideo\.com$/i.test(parsed.hostname))throw Error('stream host')
 return url
}
async function soundToken(){
 if(credential&&credential.until>Date.now())return credential.token
 if(refresh)return refresh
 refresh=(async()=>{
  const auth=Buffer.from(env.SOUNDCLOUD_CLIENT_ID+':'+env.SOUNDCLOUD_CLIENT_SECRET).toString('base64')
  const {access_token,expires_in}=await curlJson('https://secure.soundcloud.com/oauth/token',{timeout:6000,headers:{Authorization:'Basic '+auth,'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'})
  if(!access_token)throw Error('Token')
  credential={token:access_token,until:Date.now()+Math.max(1,(Number(expires_in)||120)-60)*1000}
  return access_token
 })().finally(()=>{refresh=null})
 return refresh
}
// Public archive metadata. Keep filenames and item identifiers separate.
function archiveQuery(q){
 const term=q.replace(/[^\p{L}\p{N} &-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,85)
 if(!term)return ''
 const match=/^hip[- ]?hop$/i.test(term)?'(subject:"hip hop" OR subject:"hip-hop" OR subject:"instrumental hip hop")':'(subject:"'+term+'" OR creator:"'+term+'" OR title:"'+term+'")'
 const lic='(licenseurl:http*creativecommons.org\\/licenses\\/by\\/* OR licenseurl:http*creativecommons.org\\/publicdomain\\/zero\\/*)'
 return 'https://archive.org/advancedsearch.php?output=json&fl%5B%5D=identifier&rows=14&sort%5B%5D=downloads%20desc&q='+encodeURIComponent('mediatype:audio AND '+match+' AND '+lic)
}
function archiveLicense(v){
 const lic=String(Array.isArray(v)?v[0]:v||'').trim().replace(/^http:/i,'https:')
 return /^https:\/\/creativecommons\.org\/(?:licenses\/by\/[1-4]\.0|publicdomain\/zero\/1\.0)\/?$/i.test(lic)?lic:''
}
function archiveFiles(id,data){
 if(!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,135}$/.test(id))return []
 const m=data?.metadata,license=archiveLicense(m?.licenseurl)
 if(!license||m.identifier!==id||m.mediatype!=='audio'||m['access-restricted-item']==='true'||m['access-restricted-item']===true||!Array.isArray(data.files))return []
 const line=v=>String(Array.isArray(v)?v[0]||'':v||'').trim().slice(0,140)
 return data.files.flatMap(f=>{
  const name=f?.name
  if(typeof name!=='string'||name.length>400||!/^.+\.mp3$/i.test(name)||name.split('/').some(p=>!p||p==='.'||p==='..')||/[\\\x00-\x1f]/.test(name)||f.private||f.restricted)return []
  const artist=line(f.artist||f.creator||m.creator),title=line(f.title||name.replace(/\.mp3$/i,'').replace(/_/g,' '))
  const size=Number(f.size),duration=String(f.length||0).split(':').reduce((n,x)=>60*n+Number(x),0)
  if(!artist||!title||!(size>=350000&&size<=20000000)||!Number.isFinite(duration)||(duration&&(duration<50||duration>420))||/(?:^|\W)(?:preview|snippet|sample clip)(?:\W|$)/i.test(title))return []
  if(/\b(?:rape|raped|execution|executions|cartel|mpregnant|porn|xxx|nazi|terrorist|suicide|kill|murder|gore|cp)\b/i.test(title+' '+artist))return []
  const audio='https://archive.org/download/'+id+'/'+name.split('/').map(encodeURIComponent).join('/')
  let hash=2166136261
  for(const ch of audio)hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0
  return [{id:'ia'+hash.toString(16),artist,title,size,duration,audio,license,album:line(m.title)||artist,source:'https://archive.org/details/'+id,subject:line(m.subject)}]
 }).slice(0,12)
}
async function archiveDiscover(q,ask){
 const url=archiveQuery(q)
 if(!url)return []
 let meta
 try{meta=await ask(url)}catch{meta=null}
 let docs=meta?.response?.docs
 if(!docs?.length){
  const fallback=url.split('&q=')[0]+'&q='+encodeURIComponent('mediatype:audio AND subject:"'+q.replace(/[^\p{L}\p{N} -]/gu,' ').slice(0,85)+'" AND licenseurl:*')
  docs=(await ask(fallback))?.response?.docs
 }
 if(!Array.isArray(docs))throw Error('archive search')
 let found=[],ids=docs.map(x=>x.identifier).filter(x=>/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,135}$/.test(x)).slice(0,10)
 async function worker(){
  while(ids.length&&found.length<12){
   const id=ids.shift()
   try{
    const files=archiveFiles(id,await ask('https://archive.org/metadata/'+id))
    found.push(...files.slice(0,4))
   }catch{}
  }
 }
 await Promise.all([worker(),worker(),worker()])
 return found.slice(0,16)
}
const streams=new Map()
function approve(id,url,license){
 if(!archiveLicense(license)||!/^https:\/\/(?:archive\.org\/download\/|(?:[a-z0-9-]+\.)?ccmixter\.org\/content\/|upload\.wikimedia\.org\/wikipedia\/commons\/)/i.test(url)||!/^[a-z0-9-]{3,48}$/i.test(id))return
 streams.set(id,url)
 if(streams.size>400)streams.delete(streams.keys().next().value)
}
async function archiveIndex(q){
 const rows=await archiveDiscover(q,async url=>{
  return curlJson(url,{timeout:6000,maxBytes:2500000})
 })
 for(const row of rows)approve(row.id,row.audio,row.license)
 return [200,rows]
}
function indexAudio(id,result){
 if(id==='mix'&&Array.isArray(result))for(const item of result){
  const url=Array.isArray(item?.files)&&item.files.find(v=>/\.mp3(?:\?|$)/i.test(v.download_url||''))?.download_url
  if(url)approve('ccm'+item.upload_id,url,item.license_url)
 }
 if(id==='open'&&Array.isArray(result?.results))for(const t of result.results)if(t?.url)approve('ov'+t.id,t.url,t.license_url)
}
async function provider(id,q){
 if(id==='archive')return archiveIndex(q)
 if(id==='youtube'&&env.YTDLP_ENABLED==='1')return [200,{guapoTracks:await youtubeSearch(q)}]
 const term=encodeURIComponent(q),headers={}
 let url
 if(id==='audius')url='https://api.audius.co/v1/tracks/search?limit=48&app_name=GuapoMusic&query='+term
 if(id==='open')url='https://api.openverse.org/v1/audio/?license=by,cc0&category=music&page_size=20&q='+term
 if(id==='mix')url='https://ccmixter.org/api/query?f=json&lic=by&limit=15&search='+term
 if(id==='youtube'&&config.youtube)url='https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&videoCategoryId=10&maxResults=10&q='+term+'&key='+encodeURIComponent(env.YOUTUBE_API_KEY)
 if(id==='soundcloud'&&config.soundcloud){
  url='https://api.soundcloud.com/tracks?access=playable&limit=15&q='+term
  headers.Authorization='OAuth '+await soundToken()
 }
 if(!url)return [404,{}]
 const result=await curlJson(url,{headers,timeout:9500,maxBytes:2500000})
 indexAudio(id,result);return [200,result]
}
// Coalesce identical public lookups (e.g. onboarding and home at startup).
// Only public metadata, never media bytes, credentials or user profiles.
const lookups=new Map()
async function searchProvider(id,q){
 if(!['audius','youtube'].includes(id))return provider(id,q)
 const key=id+':'+q.normalize('NFKC').toLowerCase().replace(/\s+/g,' ')
 const hit=lookups.get(key)
 if(hit&&Date.now()<hit.until)return hit.result
 if(lookups.size>=64)lookups.delete(lookups.keys().next().value)
 const entry={until:Date.now()+30000,result:provider(id,q)}
 lookups.set(key,entry)
 try{
  const result=await entry.result
  if(result[0]!==200||JSON.stringify(result[1]).length>250000){
   if(lookups.get(key)===entry)lookups.delete(key)
  }
  else entry.until=Date.now()+5*60000
  return result
 }catch(e){
  if(lookups.get(key)===entry)lookups.delete(key)
  throw e
 }
}
// Safari probes the first two bytes and then requests a second range.
// Some upstreams answer a single range with the entire recording.
export function mediaResponse(response,range,contentType){
 const headers={'Content-Type':contentType,'Cache-Control':'private, max-age=3600','Accept-Ranges':'bytes'}
 let {body,status}=response
 const parts=/^bytes=(\d*)-(\d*)$/.exec(range||'')
 if(status===206){
  if(!/^bytes \d+-\d+\/(?:\d+|\*)$/i.test(response.range||''))throw Error('missing content range')
  headers['Content-Range']=response.range
 }else if(parts&&(parts[1]||parts[2])){
  const total=body.length,start=parts[1]?Number(parts[1]):Math.max(0,total-Number(parts[2]))
  const end=parts[1]&&parts[2]?Math.min(total-1,Number(parts[2])):total-1
  if(start>=total||start>end){
   headers['Content-Range']='bytes */'+total
   body=Buffer.alloc(0);status=416
  }else{
   headers['Content-Range']='bytes '+start+'-'+end+'/'+total
   body=body.subarray(start,end+1);status=206
  }
 }
 headers['Content-Length']=body.length
 return {status,headers,body}
}
export function audioType(type,url){
 const ext=new URL(url).pathname.split('.').pop().toLowerCase()
 if(ext==='mp3'||/^audio\/(?:mp3|x-mp3|mpeg)\b/i.test(type))return 'audio/mpeg'
 if(/^audio\/(?:mp4|webm|ogg|aac|wav|flac)\b/i.test(type))return type.split(';')[0]
 if(['webm','ogg','aac','wav','flac'].includes(ext))return 'audio/'+ext
 return 'audio/mp4'
}
async function media(n,req,res,checked,allowVideo=false){
 const url=checked||'https://incompetech.com/music/royalty-free/mp3-royaltyfree/'+encodeURIComponent(tracks[n])+'.mp3'
 const response=await curl(url,{timeout:30000,maxBytes:24000000,range:req.headers.range||''})
 if(![200,206].includes(response.status)||!/^audio\/|^application\/octet-stream/.test(response.type)&&!(allowVideo&&/^video\/mp4/i.test(response.type)))throw Error('media')
 const contentType=audioType(response.type,url)
 const out=mediaResponse(response,req.headers.range,contentType)
 res.writeHead(out.status,out.headers);res.end(out.body)
}
export async function handle(req,res){
 function send(code,type,data){
  if(res.headersSent)return res.destroy()
  res.writeHead(code,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Referrer-Policy':'strict-origin-when-cross-origin'})
  res.end(data)
 }
 const json=(code,d)=>send(code,'application/json',JSON.stringify(d))
 try{
  const host=String(req.headers.host||'').toLowerCase()
  const hostName=host.replace(/:\d+$/,'')
  const localHost=['localhost','127.0.0.1'].includes(hostName)
  const configuredRailwayHost=String(env.RAILWAY_PUBLIC_DOMAIN||'').toLowerCase().replace(/^https?:\/\//,'').split('/')[0].replace(/:\d+$/,'')
  const railwayHost=hostName.endsWith('.up.railway.app')||!!configuredRailwayHost&&hostName===configuredRailwayHost
  if(req.method!=='GET'||(!localHost&&!railwayHost)||req.headers['sec-fetch-site']==='cross-site'&&req.headers['sec-fetch-dest']!=='document')return json(403,{})
  const u=new URL(req.url,'http://localhost'),path=u.pathname
  if(path==='/api/config')return json(200,config)
  if(path==='/api/chart/ru'){
   try{return json(200,{source:'Apple Music · Топ-песни России',updatedAt:new Date().toISOString(),items:await appleChart()})}
   catch{return json(503,{error:'chart unavailable'})}
  }
  const analysis=path.match(/^\/api\/analyze\/audius\/([a-z0-9_-]{1,80})$/i)
  if(analysis){
   try{return json(200,await analyzeAudius(analysis[1]))}
   catch(error){if(error.message==='analysis busy')return json(429,{error:'analysis busy'});throw error}
  }
  const appleAnalysis=path.match(/^\/api\/analyze\/apple\/(\d{1,15})$/)
  if(appleAnalysis){
   try{return json(200,await analyzeApple(appleAnalysis[1]))}
   catch(error){if(error.message==='analysis busy')return json(429,{error:'analysis busy'});throw error}
  }
  if(path.startsWith('/api/recording/')){
   const url=streams.get(path.slice(15))
   if(!url)return json(404,{})
   return await media(null,req,res,url)
  }
  const youtube=path.match(/^\/api\/youtube\/([A-Za-z0-9_-]{11})$/)
  if(youtube&&env.YTDLP_ENABLED==='1')return await media(null,req,res,await youtubeStreamUrl(youtube[1]),true)
  const audio=path.match(/^\/api\/audio\/km([0-9]|10)$/)
  if(audio)return await media(+audio[1],req,res)
  if(path.startsWith('/api/search/')){
   const q=(u.searchParams.get('q')||'').trim()
   if(!q||q.length>90)return json(400,{})
   const id=path.slice(12)
   if(!['archive','audius','open','mix','youtube','soundcloud'].includes(id))return json(404,{})
   return json(...await searchProvider(id,q))
  }
  // The opt-in interface uses the same player, storage and providers.
  if(path==='/wave.webmanifest'){
   const manifest=JSON.parse(await readFile(new URL('public/manifest.webmanifest',import.meta.url),'utf8'))
   return send(200,types['manifest.webmanifest'],JSON.stringify({...manifest,id:'/wave',start_url:'/wave'}))
  }
  if(path==='/app.webmanifest'){
   const manifest=JSON.parse(await readFile(new URL('public/manifest.webmanifest',import.meta.url),'utf8'))
   return send(200,types['manifest.webmanifest'],JSON.stringify({...manifest,id:'/app',start_url:'/app'}))
  }
  if(path==='/wave'||path==='/app'){
   const html=await readFile(new URL('public/index.html',import.meta.url),'utf8')
   let page=html.replace('manifest.webmanifest',path==='/app'?'app.webmanifest':'wave.webmanifest')
   if(path==='/app')page=page.replace('</head>','<script src="https://telegram.org/js/telegram-web-app.js"></script><script src="/telegram.js"></script></head>')
   return send(200,'text/html',page.replace('</head>',`<link rel="preload" as="font" type="font/woff2" crossorigin href="/manrope.woff2">
    <link rel="preload" as="font" type="font/woff2" crossorigin href="/pocherk.woff2">
    <link rel="stylesheet" href="/wave.css"><script src="/wave.js"></script></head>`))
  }
  const file=path==='/'?'index.html':path.slice(1)
  if(Object.hasOwn(waveAssets,file)){
   const data=await readFile(new URL('public/'+file,import.meta.url))
   res.writeHead(200,{'Content-Type':waveAssets[file],'Cache-Control':/\.(webp|woff2)$/.test(file)?'public, max-age=86400':'no-cache'})
   return res.end(data)
  }
  const type=Object.hasOwn(types,file)?types[file]:/^audio\/a[0-9a-f]{16}\.mp3$/.test(file)?'audio/mpeg':null
  if(!type)return json(404,{})
  const data=await readFile(new URL('public/'+file,import.meta.url))
  if(type==='audio/mpeg'){
   const out=mediaResponse({status:200,body:data},req.headers.range,type)
   res.writeHead(out.status,out.headers);return res.end(out.body)
  }
  send(200,type,data)
 }catch(e){console.error('request failed',e?.stack||e);json(e.code==='ENOENT'?404:502,{error:'unavailable'})}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const home='http://127.0.0.1:'+port+'/'
 createServer(handle).listen(port,'0.0.0.0',()=>{
  console.log('guapo music · '+home)
  if(process.platform==='win32'&&process.argv.includes('--open'))spawn('explorer.exe',[home],{stdio:'ignore'}).on('error',()=>{})
 })
}

export {archiveQuery,archiveFiles}
