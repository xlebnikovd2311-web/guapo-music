// Run the actual inline player without booting UI, audio or external services.
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
const code=readFileSync(new URL('./public/index.html',import.meta.url),'utf8').split('<script>')[1].split('</script>')[0].replace('\nboot()\n','\n')
const env={addEventListener(){}}
function player(){
 return Function('window','document',code+`
 hub={guapo:4};songs=[];tab='lib';S.artists=['miyagi','basta','skriptonit'];S.signals=[]
 return {S,audiusTrack,waveList,artistQuery,songKey,searchRank,loadPreferredArtists,
 set(tracks){songs=tracks},skip(t){radio=true;waveCycle.add(t.id)},ids(){return songs.map(t=>t.id)},
 search(fn){sourceProviders.audius.search=fn}}
`)(env,env)
}
const sample=(id,title,artist='pja')=>({id,title,duration:190,permalink:'/user/song',user:{name:artist},genre:'Hip-Hop'})
test('artist credits, collaborations and spelling variants',()=>{
 const api=player()
 const t=api.audiusTrack(sample('a','Скриптонит, ALBLAK 52 - Сказать'))
 assert.equal(t.primaryArtist,'skriptonit')
 assert.equal(t.uploader,'pja')
 assert.equal(t.title,'Сказать')
 assert.deepEqual(api.audiusTrack(sample('d','Russian Paradise (feat. Ноггано)')).featuredArtists,['noggano'])
 assert.equal(api.audiusTrack(sample('b','MiyaGi & Andy Panda - Kosandra')).primaryArtist,'miyagi')
 assert.equal(api.audiusTrack(sample('c','Hits','Drake Campana')).primaryArtist,undefined)
 assert.equal(api.artistQuery('playboy carti'),'Playboi Carti')
 assert.equal(api.artistQuery('Плэйбой Карти Sky'),'Playboi Carti Sky')
 assert.equal(api.artistQuery('Ногано'),'Ноггано')
})
test('onboarding, exposure to different artists, no duplicates or beat sales',()=>{
 const api=player()
 const tracks=['Скриптонит - Огни','Скриптонит - Мойки','Miyagi & Andy Panda - Kosandra','Баста - На заре',
 'Skryptonite - Огни [Official Audio]','Playboi Carti x Rage Type Beat 2025 - GRID','Скриптонит - Огни (slowed)','Song'].map((name,i)=>api.audiusTrack(sample('id'+i,name)))
 api.set(tracks)
 const ranked=api.waveList(20).map(x=>x.t)
 assert.equal(new Set(ranked.slice(0,3).map(t=>t.primaryArtist)).size,3)
 assert.deepEqual(new Set(ranked.slice(0,3).map(t=>t.primaryArtist)),new Set(api.S.artists))
 assert(!ranked.includes(tracks[4]))
 assert(!ranked.includes(tracks[5]))
 assert(!ranked.includes(tracks[6]))
 const real=api.audiusTrack(sample('real','Playboi Carti - Sky'))
 assert(api.searchRank(real,'Playboi Carti')>api.searchRank(tracks[5],'Playboi Carti'))
 api.S.signals=[{id:tracks[0].id,key:api.songKey(tracks[0]),kind:'dislike',ts:Date.now()}]
 assert(!api.waveList(20).some(x=>x.t===tracks[0]||x.t===tracks[4]))
 api.skip(tracks[1])
 assert(!api.waveList(20,tracks[2]).some(x=>x.t===tracks[1]))
})
test('a late response cannot overwrite a more recent onboarding selection',async()=>{
 const api=player()
 const requests=new Map()
 api.search(q=>new Promise(resolve=>requests.set(q,resolve)))
 const first=api.loadPreferredArtists(['basta'])
 const last=api.loadPreferredArtists(['skriptonit'])
 requests.get('Скриптонит')(Array(5).fill(api.audiusTrack(sample('a','Скриптонит - Огни'))))
 await last
 requests.get('Баста')([api.audiusTrack(sample('b','Баста - На заре'))])
 await first
 assert.deepEqual(api.ids(),['aua'])
})
