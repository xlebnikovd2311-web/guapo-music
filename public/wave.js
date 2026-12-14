// Guapo discovery and playback views. The audio session lives in index.html.
window.waveUI = (() => {
 const mixNames=['Hip-Hop','Trap','R&B','Phonk']
 const coverIds=[0,6,4,1]
 const pitchNames=['До','До♯','Ре','Ре♯','Ми','Фа','Фа♯','Соль','Соль♯','Ля','Ля♯','Си']
 const pages=[['home','home','Главная'],['search','search','Поиск'],['chart','ranking','Чарт'],['lib','lib','Медиатека']]
 const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
  for(const entry of entries)entry.target.classList.toggle('paused',!entry.isIntersecting)
 })
 // Preserve the original metadata for search, sharing and recommendations.
 function displayTitle(t){
  const prefix=t.title.match(/^(.+?)\s+[-–—]\s+(.+)$/)
  if(prefix&&prefix[1].trim().toLowerCase()===t.artist?.trim().toLowerCase())return prefix[2]
  const by=t.title.match(/^(.+?)\s+by:?\s+(.+)$/i)
  if(by&&by[2].trim().toLowerCase()===t.artist?.trim().toLowerCase())return by[1].replace(/^"(.+)"$/,'$1')
  return t.title
 }
 function picture(t){
  const fallback=art(t)
  return '<img alt="" data-fallback="'+fallback+'" src="'+esc(t.art||fallback)+'" loading="lazy" decoding="async" referrerpolicy="no-referrer">'
 }
 const brand='<span class="signature"><svg viewBox="0 0 42 32" aria-hidden="true"><g transform="skewX(-15)" fill="currentColor"><rect x="6" y="12" width="6" height="13" rx="3"/><rect x="14" y="4" width="6" height="26" rx="3"/><rect x="22" y="0" width="6" height="26" rx="3"/><rect x="30" y="7" width="6" height="22" rx="3"/><rect x="38" y="10" width="6" height="11" rx="3"/></g></svg>guapo<span>music</span></span>'
 function navigation(){
  const here=['online','sc'].includes(tab)?'search':tab
  return '<nav class="bottomNav">'+pages.map(([id,n,title])=>'<button data-a="'+id+'" '+(id===here?'class="chosen" aria-current="page"':'')+'>'+icon(n)+title+'</button>').join('')+'</nav>'
 }
 function header(){
  const side=$('#sidebar')
  if(tab!=='home'||collection)observer?.disconnect()
  if(side.dataset.tab===tab)return
  side.dataset.tab=tab
  side.innerHTML='<header><button aria-label="На главную" data-a="home">'+brand+'</button>'+navigation()+
   '<div class="topTools">'+btn('history','clock','История')+btn('preferences','settings','Настройки')+'</div></header>'
 }
 function heading(title,action,label='Все'){
  return '<div class="sectionHead"><h2>'+esc(title)+'</h2>'+(action?button(action,label+icon('right'),'seeAll'):'')+'</div>'
 }
 // Keep the order the listener saw even when another batch of results arrives.
 const sets=new Map()
 let chartGenre='',chartGenres=[],featured=null,personalChart=false
 function remember(key,list){sets.set(key,list.map(t=>t.id))}
 function playSet(key,id){
  const ids=sets.get(key)||[],index=id?ids.indexOf(id):0
  if(index<0||!ids.length)return
  playSelection(find(ids[index]),ids.slice(index+1))
 }
 function sonicMeta(t){
  const values=[]
  if(t.bpm)values.push(Math.round(t.bpm)+' BPM')
  if(t.key!==null&&t.key!==undefined&&t.key!=='')values.push(typeof t.key==='number'?pitchNames[t.key%12]||'Тональность':String(t.key))
  return values.length?'<span class="sonicMeta">'+values.map(v=>'<i>'+esc(v)+'</i>').join('')+'</span>':''
 }
 function trackRows(key,list,{limit=list.length,ranked=false}={}){
  remember(key,list)
  return '<div class="songList">'+list.slice(0,limit).map((t,i)=>
   '<div class="song" data-song="'+esc(t.id)+'"><button class="line" data-a="listenSet:'+key+':'+esc(t.id)+'">'+
    (ranked?'<span class="rank">'+String(i+1).padStart(2,'0')+'</span>':'')+
    '<span class="tile">'+pic(t)+bars+'</span>'+info(t)+sonicMeta(t)+'</button>'+
    '<small class="length">'+(t.duration?fmt(t.duration):'')+'</small>'+btn('more:'+t.id,'more','Действия')+'</div>').join('')+'</div>'
 }
 function shelfView(title,key,list,action){
  if(!list.length)return ''
  remember(key,list)
  return '<section>'+heading(title,action)+'<div class="records">'+list.slice(0,8).map(t=>
   '<button class="record" data-a="listenSet:'+key+':'+t.id+'">'+pic(t)+info(t)+'</button>').join('')+'</div></section>'
 }
 function eligible(){return songs.filter(t=>autoDJEligible(t)&&!hidden(t))}
 function cleanChartTrack(t){
  if(t.origin==='Apple Music')return !!t.previewOnly&&t.duration===30
  if(t.origin!=='Audius'||!t.id||t.duration<100||t.duration>720)return false
  const plays=Number(t.playCount)||0,likes=Number(t.favoriteCount)||0,reposts=Number(t.repostCount)||0
  const listenerPicked=(typeof artistFit==='function'&&artistFit(t)>0)||(typeof backedByUser==='function'&&backedByUser(t))||S.history.includes(t.id)
  if(!listenerPicked&&(plays<500||likes+reposts<40))return false
  if(unsuitableMix(t)||instrumentalCandidate(t))return false
  const title=cleanKey(t.title)
  if(/\b(?:remix|bootleg|edit|cover|version|mashup|live|slowed|speed up|reaction|(?:type|trap|rap|guitar|piano|melodic|drill|phonk|lofi|rnb|hip.?hop) beats?|instrumental|karaoke|snippet|preview)\b|ремикс|кавер|версия|замедлен|ускорен|минус|бит/.test(title))return false
  if(/\b(?:official audio|official music video|music video|visualizer|lyrics)\b/.test(title))return false
  return true
 }
 function catalogChart(list){
  if(appleChart.length){
   const chosen=appleChart.filter(t=>(typeof artistFit==='function'&&artistFit(t)>0)||(typeof backedByUser==='function'&&backedByUser(t))||S.history.includes(t.id))
   const preferred=new Set(chosen.map(t=>t.id))
   personalChart=chosen.length>0
   return [...chosen,...appleChart.filter(t=>!preferred.has(t.id))]
  }
  const pool=list.filter(cleanChartTrack)
  const trendOrder=new Map(audiusTrending.map((t,i)=>[t.id,i]))
  const ranked=pool.map((t,index)=>{
   const plays=Math.max(0,Number(t.playCount)||0)
   const likes=Math.max(0,Number(t.favoriteCount)||0)
   const reposts=Math.max(0,Number(t.repostCount)||0)
   const released=Date.parse(t.releaseAt||''),age=Number.isFinite(released)?Math.max(1,(Date.now()-released)/86400000):120
   const velocity=Math.log1p(plays+likes*3+reposts*2)/Math.sqrt(age)
   const quality=recommendationQuality(t)
   const preference=typeof artistFit==='function'?artistFit(t):0
   const listenerPicked=preference>0||(typeof backedByUser==='function'&&backedByUser(t))||S.history.includes(t.id)
   const trendRank=trendOrder.get(t.id)
   return {t,score:listenerPicked?100+preference*5+quality:trendRank!==undefined?50-trendRank/25+quality*.05:velocity+quality*1.1+preference*1.5}
  }).sort((a,b)=>b.score-a.score)
  const chosen=[],artists=new Set(),tracks=new Set()
  for(const entry of ranked){
   const artist=cleanKey(entry.t.artist)
   const title=cleanKey(displayTitle(entry.t)),song=artist+'|'+title
   if(artists.has(artist)||tracks.has(song))continue
   chosen.push(entry);artists.add(artist);tracks.add(song)
   if(chosen.length>=50)break
  }
  return chosen.map(x=>x.t)
 }
 function chartSource(fallback){
  if(appleChart.length)return appleChart
  const base=audiusTrending.length?audiusTrending:fallback
  const personal=fallback.filter(t=>t.origin==='Audius'&&((typeof artistFit==='function'&&artistFit(t)>0)||(typeof backedByUser==='function'&&backedByUser(t))||S.history.includes(t.id))&&cleanChartTrack(t))
  personalChart=personal.length>0
  const ids=new Set(),merged=[]
  for(const t of [...personal,...base])if(t?.id&&!ids.has(t.id)){ids.add(t.id);merged.push(t)}
  return merged
 }
 function chartTitle(){return personalChart?'Твой чарт':appleChart.length?'Топ России':'Популярное в Audius'}
 function chartPage(){
  const all=catalogChart(chartSource(eligible()))
  chartGenres=['',...new Set(all.map(t=>t.genre).filter(Boolean))]
  if(!chartGenres.includes(chartGenre))chartGenre=''
  const list=all.filter(t=>!chartGenre||t.genre===chartGenre).slice(0,50)
  const filters=chartGenres.map((g,i)=>button('chartGenre:'+i,esc(g||'Все'),g===chartGenre?'chosen':'')).join('')
  replace($('main'),'<header><h1>'+chartTitle()+'</h1>'+(list.length?btn('listenSet:ranking','play','Слушать подборку','playRound'):'')+'</header>'+
   (list.length?'<div class="genreFilter">'+filters+'</div>'+trackRows('ranking',list,{ranked:true})+
   '<p class="sub">'+(appleChart.length?(personalChart?'Сначала артисты из твоего выбора, затем актуальный топ песен России. В Guapo доступны 30-секундные фрагменты Apple Music.':'Актуальный топ песен России · фрагменты до 30 секунд играют прямо в Guapo.'):(audiusTrending.length?'Недельный тренд независимого каталога Audius.':'Подборка отсортирована по откликам в открытом каталоге Audius.'))+'</p>':appleChartBusy||audiusTrendingBusy?'<div class="skeleton"><i></i><i></i><i></i></div>':empty()))
  markPlaying()
 }
 function filterChart(i){chartGenre=chartGenres[i]||'';chartPage()}
 function empty(){
  return audiusCatalogBusy||catalogBusy||audiusTrendingBusy||window.guapoPreferredArtistsBusy?
   '<div class="skeleton" role="status" aria-label="Загружаем музыку"><i></i><i></i><i></i></div>':
   '<div class="empty">Пока нет подходящих треков.'+button('search','Найти музыку','primary')+'</div>'
 }
 function replace(el,markup){
  if(el.guapoMarkup===markup&&el.firstChild===el.guapoFirst)return
  const offsets=[...el.querySelectorAll('.records,.people,.genreFilter')].map(e=>e.scrollLeft)
  el.innerHTML=markup
  el.guapoMarkup=markup;el.guapoFirst=el.firstChild
  el.querySelectorAll('.records,.people,.genreFilter').forEach((e,i)=>{e.scrollLeft=offsets[i]||0})
 }
 function markPlaying(){
  document.querySelectorAll('[data-song]').forEach(el=>{
   el.classList.toggle('current',el.dataset.song===cur?.id&&!!(d||stream||youtubeEmbeddedTrack||loading))
   el.classList.toggle('running',playing)
  })
 }
 function syncHero(){
  const hero=$('#waveHero')
  if(!hero)return
  const active=radio&&!!(loading||d||stream||youtubeEmbeddedTrack)
  const track=active?cur:featured
  const key=[track?.id,track?.art,!!active,active&&playing,loading,window.guapoPreferredArtistsBusy].join('|')
  if(hero.dataset.key===key)return
  hero.dataset.key=key
  const cover=track?.art||(track?art(track):photos[0])
  if(hero.dataset.cover!==cover){
   hero.dataset.cover=cover
   const img=new Image()
   img.referrerPolicy='no-referrer'
   img.fetchPriority='high'
   img.alt=''
   img.onerror=()=>{img.onerror=null;img.src=track?art(track):photos[0]}
   img.onload=()=>{
    if(hero.dataset.cover!==cover||!hero.isConnected)return
    for(const node of hero.querySelectorAll('.atmosphere,.labelArt')){
     const layer=img.cloneNode()
     node.append(layer)
     while(node.children.length>2)node.firstChild.remove()
    }
   }
   img.src=cover
  }
  hero.classList.toggle('running',active&&playing)
  const label=active&&loading?'Отмена':active&&playing?'Пауза':'Слушать'
  const play=hero.querySelector('.heroPlay')
  play.innerHTML=icon(active&&loading?'close':active&&playing?'pause':'play')+label
  play.disabled=!track
  hero.querySelector('.heroText').innerHTML=track?info(track)+sonicMeta(track):window.guapoPreferredArtistsBusy?'Подбираю треки…':'<span class="sub">Персональный микс</span>'
 }
 function pressHero(){
  if(radio&&loading)return cancelLoading()
  if(radio&&(d||stream||youtubeEmbeddedTrack))return toggle()
  if(featured){leaveWave();radio=true;queue=[];pin=null;blocked.clear();why='Твой персональный микс';start(featured,0,false,'station')}
 }
 function renderFeed(){
  const list=eligible(),chart=catalogChart(chartSource(list)),mix=waveList(30,null,false).map(x=>x.t)
  featured=mix[0]
  syncHero()
  const releaseCutoff=Date.now()-45*86400000,releaseSeen=new Set()
  const releaseMatches=t=>!(S.artists||[]).length||typeof artistFit==='function'&&artistFit(t)>0
  const releasePool=[...list.filter(releaseMatches),...appleChart.filter(releaseMatches)]
  const fresh=releasePool.filter(t=>{
   const released=Date.parse(t.releaseAt||'')
   if(!Number.isFinite(released)||released>Date.now()||released<releaseCutoff)return false
   const identity=cleanKey(t.artist)+'|'+cleanKey(t.album||displayTitle(t))
   if(releaseSeen.has(identity))return false
   releaseSeen.add(identity);return true
  }).sort((a,b)=>Date.parse(b.releaseAt)-Date.parse(a.releaseAt))
  const recent=valid(S.history)
  const picks=mix.filter(t=>t!==(radio&&(d||stream||loading)?cur:featured))
  if(!picks.length)picks.push(...mix)
  remember('taste',picks)
  const left=heading('В твоём звуке',picks.length?'browse:taste':'')+(picks.length?
   '<div class="tasteGrid">'+picks.slice(0,4).map((t,i)=>'<button class="tasteCard tasteCard'+i+'" data-a="listenSet:taste:'+esc(t.id)+'">'+picture(t)+'<span class="tasteShade"></span><span class="tasteCopy"><small>'+esc(t.genre||'ПОДБОРКА')+'</small><strong>'+esc(displayTitle(t))+'</strong><span>'+esc(t.artist)+'</span>'+sonicMeta(t)+'</span><i class="tastePlay">'+icon('play')+'</i></button>').join('')+'</div>'
   :empty())
  const right=chart.length?heading(chartTitle(),'chart')+trackRows('top',chart.slice(0,50),{limit:5,ranked:true}):audiusTrendingBusy?heading(chartTitle())+'<div class="skeleton"><i></i><i></i><i></i></div>':''
  replace($('#taste'),left)
  replace($('#top'),right)
  replace($('#recent'),shelfView('Продолжить','recent',recent,'history'))
  replace($('#newMusic'),fresh.length?shelfView('Новые релизы','latest',fresh,'browse:latest'):(S.artists||[]).length?'<section>'+heading('Новые релизы')+'<p class="sub">За последние 45 дней новых релизов выбранных артистов не нашлось.</p></section>':'' )
  replace($('#artists'),'')
  const chosen=(S.artists||[]).map(id=>artistChoices.find(a=>a[0]===id)).filter(Boolean)
  replace($('#seeds'),heading('Твои артисты','artistSetup',chosen.length?'Изменить':'Выбрать')+
   '<div class="artistChips">'+chosen.map(([id,name])=>button('artistSearch:'+id,esc(name),'artistChip')).join('')+'</div>')
  markPlaying()
 }
 function home(){
  const m=$('main')

  if(window.guapoTelegram?.needsOnboarding()||window.guapoArtistSetupOpen){
   const first=window.guapoTelegram?.profile?.firstName
   document.body.classList.add('artistWelcome')
   const selected=new Set(S.artists||[])
   m.innerHTML='<section class="artistIntro"><div class="eyebrow">НАСТРОИМ ПУЛЬС</div><h1>'+(first?'Привет, '+esc(first):'Каких артистов ты слушаешь?')+'</h1><p>Выбери от трёх до восьми любимых артистов. Пульс учтёт их в первых рекомендациях.</p><div class="artistGrid">'+artistChoices.map(([id,name,genre])=>'<button class="artistChoice '+(selected.has(id)?'selected':'')+'" data-a="artistPick:'+id+'" aria-pressed="'+selected.has(id)+'"><span>'+esc(name)+'</span><small>'+esc(genre)+'</small></button>').join('')+'</div><div class="artistActions"><button class="primary" data-a="finishSetup" '+(selected.size<3?'disabled':'')+'>Начать слушать · '+selected.size+'/8</button><button class="skipSetup" data-a="skipSetup">Пока пропустить</button></div></section>'
   return
  }
  document.body.classList.remove('artistWelcome')
  if(!$('#waveHome')){
   m.innerHTML='<div id="waveHome"><section id="waveHero">'+
    '<div class="atmosphere"></div><div class="vinyl" aria-hidden="true"><div class="labelArt"></div></div>'+
    '<div class="heroCopy"><h1><button class="waveTitle" type="button" data-a="pressHero" aria-label="Запустить Пульс">Пульс</button></h1><div class="heroText"></div><div class="heroActions"><button class="heroPlay" data-a="pressHero"></button>'+
    btn('wave','tune','Настроить Пульс','heroTune')+'</div></div></section>'+
    '<div id="feedContent"><section id="taste"></section><div id="recent"></div><section id="top"></section><div id="newMusic"></div><div id="artists"></div><section id="seeds"></section></div></div>'
   observer?.observe($('#waveHero'))
  }
  renderFeed()
 }
 function browse(key){
  const ids=sets.get(key)||[]
  if(ids.length)openCollection({name:key==='latest'?'Новые релизы':key==='taste'?'В твоём звуке':'В твоём вкусе',ids:ids.slice()})
 }
 function performer(t){
  if(!t)return
  const key=cleanKey(t.artist),tracks=songs.filter(x=>cleanKey(x.artist)===key&&!hidden(x)).sort((a,b)=>score(b)-score(a))
  openCollection({name:t.artist,artist:t.artist,ids:tracks.map(x=>x.id)})
 }
 function follow(){
  const name=collection?.artist
  if(!name)return
  const saved=S.following||[]
  S.following=saved.includes(name)?saved.filter(x=>x!==name):[name,...saved]
  save();renderMain()
 }
 function collectionPage(){
  const list=valid(collection.ids),artist=collection.artist,first=list[0]
  $('main').innerHTML='<header class="collectionHead">'+btn('return','back','Назад','round')+'<h1>'+esc(collection.name)+'</h1>'+
   (list.length?btn('setlist','play','Слушать','playRound'):'')+'</header>'+
   (artist&&first?'<div class="artistBanner">'+picture({...first,art:first.portrait||first.art})+button('follow',(S.following||[]).includes(artist)?'Отписаться':'Подписаться','primary')+'</div>':'')+
   (list.length?trackRows('collection',list):'<p class="sub">Здесь пока нет доступных треков</p>')
  markPlaying()
 }
 function library(){
  const tabs=[['favorites','heart','Избранное',valid(S.fav).length],['history','clock','История',valid(S.history).length],['import5','down','Загрузки',downloads.size]]
  const cards=tabs.map(([a,n,l,num])=>button(a,'<span>'+icon(n)+'</span><strong>'+l+'</strong><small>'+num+'</small>'+icon('right'),'')).join('')
  const lists=S.lists.map((p,i)=>{
   const covers=valid(p.ids).slice(0,4)
   return '<div class="playlist">'+button('list:'+i,'<span class="mosaic">'+(covers.length===4?covers.map(pic).join(''):covers.length?pic(covers[0]):icon('queue'))+'</span><strong>'+esc(p.name)+'</strong><small>'+p.ids.length+'</small>','line')+btn('deleteList:'+i,'close','Удалить плейлист')+'</div>'
  }).join('')
  const followed=(S.following||[]).map(name=>{
   const t=songs.find(t=>t.artist===name)
   return button(t?'performer:'+t.id:'lookup:'+encodeURIComponent(name),esc(name),'artistChip')
  }).join('')
  $('main').innerHTML='<header><h1>Медиатека</h1>'+btn('pick','folder','Открыть файлы','round')+'</header><div class="libraryLinks">'+cards+'</div>'+
   (followed?heading('Подписки')+'<div class="artistChips">'+followed+'</div>':'')+
   heading('Плейлисты',lists?'new':'','Создать')+(lists||button('new',icon('plus')+'Создать плейлист','emptyList'))+
   (lost().length?heading('Забытое любимое')+trackRows('lost',lost()):'')+
   (musicMode==='local'?heading('На устройстве')+trackRows('local',localSet):'')
 }

 function preferences(){
  const links=[['artistSetup','vibe','Мои артисты',''],['dj','dj','Auto DJ',S.mode],['eq','eq','Эквалайзер',S.enabled?S.eqName||'Свой':'Выкл.'],['studio','slope','Эволюция и повторы',''],['helpSearch','globe','Источники',''],['help','keys','Управление','']]
  if(musicMode==='local')links.push(['live','globe','Вернуться к онлайн-музыке',''])
  else if(localSet.length)links.push(['computer','folder','Мои файлы',localSet.length])
  return '<div class="libraryLinks">'+links.map(([a,n,title,v])=>button(a,icon(n)+'<strong>'+title+'</strong><small>'+esc(v)+'</small>'+icon('right'),'')).join('')+'</div>'
 }
 function searchPage(){
  return '<header><h1>Поиск</h1>'+btn('filters','tune','Фильтры','round')+'</header><form id="allLookup" class="lookup">'+icon('search')+'<input type="search" enterkeyhint="search" aria-label="Найти трек или исполнителя" id="searchbar" placeholder="Трек или исполнитель" maxlength="90" autocomplete="off" value="'+esc(query)+'"></form><div id="results"></div>'
 }
 const filters=[['all','Все'],['dj','Для DJ'],['ready','DJ Ready'],['play','Стриминг']]
 function filterPanel(){
  return '<div class="chips">'+filters.map(([k,l])=>button('filter4:'+k,l,k===mode4?'on':'')).join('')+'</div><p class="sub">DJ Ready — треки, для которых доступна обработка звука на устройстве.</p>'+button('helpSearch','Источники')
 }
 function intro(q,count){
  const pending=q&&(submitted!==q||Object.values(states).includes('…'))
  const status=mode4==='all'?'':button('filter4:all',filters.find(([k])=>k===mode4)[1]+icon('close'),'chip')
  const recent=(S.queries||[]).map(name=>button('lookup:'+encodeURIComponent(name),esc(name),'artistChip')).join('')
  const profiles=q?[...new Map([...songs,...remoteHits].filter(t=>t.artist&&cleanKey(t.artist).includes(cleanKey(artistQuery(q)))&&find(t.id)).map(t=>[cleanKey(t.artist),t])).values()].slice(0,4):[]
  const matches=profiles.map(t=>button('performer:'+t.id,pic(t)+'<span>'+esc(t.artist)+'</span>','')).join('')
  return status+(!q?'<div class="genres">'+mixNames.map((n,i)=>button('style4:'+i,'<img alt="" src="'+photos[coverIds[i]]+'">'+n,'')).join('')+'</div>'+(recent?heading('Недавно искали')+'<div class="artistChips">'+recent+'</div>':''):matches?heading('Артисты')+'<div class="people">'+matches+'</div>':'')+
   '<div class="sectionHead" role="status"><h2>'+(q?'Результаты':'В библиотеке')+'</h2>'+(pending?'<i class="spin" aria-label="Ищу"></i>':'<small>'+count+'</small>')+'</div>'
 }
 function result(t,i){
  const check=mode4==='dj'&&!isReady(t)&&!t.demo&&t.origin!=='YouTube'
  let op=check?button('probe:'+i,verifyBusy===t.id?'…':'Проверить'):btn('hitOptions:'+i,'more','Действия')
  return '<div class="row findRow"><button class="line" data-a="hit:'+i+'">'+pic(t)+info(t)+'</button><small class="duration">'+(t.duration?fmt(t.duration):'')+'</small>'+op+'</div>'
 }
 function options(t){
  return '<p class="sub">'+esc(t.artist)+' · '+esc(t.origin||'Guapo')+'</p><div class="chips">'+button('playResult',icon('play')+' Слушать')+
   button('signalWidget',more4(t)?'Убрать оценку':'Больше такого')+
   (canSave(t)&&!downloads.has(t.id)?button('saveResult','Загрузить'):'')+
   (candidate4(t)&&!t.demo&&!isReady(t)?button('inspectResult','Проверить для DJ'):'')+'</div>'
 }
 function ratings(){

  const state=rating4(cur)
  return '<div class="ratings" aria-label="Оценка трека">'+
   '<button class="rate '+(state==='like'?'selected':'')+'" data-a="rateUp:'+esc(cur.id)+'" aria-pressed="'+(state==='like')+'">'+icon('thumbUp')+' Нравится</button>'+
   '<button class="rate '+(state==='dislike'?'rejected':'')+'" data-a="rateDown:'+esc(cur.id)+'" aria-pressed="'+(state==='dislike')+'">'+icon('thumbDown')+' Не нравится</button></div>'
 }
 function mini(){
  syncHero();markPlaying()
  const show=!!(loading||d||stream||youtubeEmbeddedTrack||S.history.includes(cur.id))
  document.body.classList.toggle('hasPlayer',show)
  if(!show){$('footer').innerHTML=navigation();updateIOSAudioDock();return}
  const volume=muted?0:Math.round(S.level*100)
  $('footer').innerHTML='<div class="mini"><span class="miniTint">'+pic(cur)+'</span><button class="line" data-a="open">'+pic(cur)+info(cur)+'</button>'+heart(cur)+
   '<div class="transport">'+btn('prev','prev','Назад')+playBtn('go')+btn('next','next','Далее')+'</div>'+
   '<div class="timeline"><span id="deskTime">0:00</span><input id="seekDesk" aria-label="Перемотка" type="range" min="0" max="1000" value="0"><span id="deskEnd">'+(cur.duration?fmt(cur.duration):'—:—')+'</span></div>'+
   '<div class="aux">'+btn('queue','queue','Очередь')+'<button class="icon" data-a="mute" id="mute" aria-label="Звук">'+icon(volume?'speaker':'muted')+'</button><input id="soundLevel" aria-label="Громкость" type="range" min="0" max="100" value="'+volume+'"></div><div id="bar"></div></div>'+navigation()
  updateIOSAudioDock()
  $('#soundLevel').style.setProperty('--progress',volume+'%')
  progress(true)
 }
 function soundTools(){
  const accessible=!stream&&!youtubeEmbeddedTrack
  const sound=accessible?button('eq',icon('eq')+' Эквалайзер')+button('mixer',icon('mixer')+' Вокал'):''
  const mix=accessible&&playing&&d&&!other&&!streamOnly.has(plan?.t.id)?button('mixNow',icon('mix')+' Свести сейчас'):''
  return '<div class="chips">'+button('dj',icon('dj')+' Auto DJ · '+esc(S.mode))+sound+mix+'</div>'+
    (accessible?'':'<p class="sub">В этом потоке доступно обычное воспроизведение без эффектов.</p>')+
    (iosAudioDevice()&&(stream||youtubeEmbeddedTrack)?'':'<label for="playerSoundLevel">Громкость</label><input id="playerSoundLevel" type="range" min="0" max="100" value="'+(muted?0:Math.round(S.level*100))+'">')
 }
 function full(){
  const root=$('#full'),video=!!youtubeEmbeddedTrack
  root.classList.toggle('youtubeEmbedded',video)
  // Reusing the frame preserves playback when the player is collapsed.
  if(video&&$('#youtubeInlineFrame')?.dataset.track===cur.id){
   syncPlayback();syncRatings();progress(true);return
  }
  const cover=esc(cur.art||art(cur)),incoming=other?esc(other.t.art||art(other.t)):''
  const visual=video?youtubeInlineVideo(cur):'<div class="art" style="background-image:url('+art(cur)+')"><img src="'+cover+'" alt="">'+(other?'<img class="nextArt" alt="" src="'+incoming+'">':'')+'</div>'
  const label=radio?'Пульс':video?'YouTube':(cur.origin||'Guapo Music')
  const head='<div class="spread">'+btn('shrink','down','Свернуть')+button(radio?'wave':'queue',esc(label)+icon('down'),'label')+btn('more:'+cur.id,'more','Действия')+'</div>'
  const sonic=[cur.bpm?Math.round(cur.bpm)+' BPM':'',cur.key!==null&&cur.key!==undefined?typeof cur.key==='number'?pitchNames[cur.key%12]:String(cur.key):''].filter(Boolean).join(' · ')
  const detail='<div><div class="spread">'+button('performer:'+cur.id,info(cur),'artistLink')+heart(cur)+'</div>'+(sonic?'<div class="playerSonic">'+esc(sonic)+'</div>':'')+ratings()+(loading?'<small id="waitText" role="status">Загрузка…</small>':transportState())+'</div>'
  const wave='<div><canvas class="wave" width="840" height="90" tabindex="0" role="slider" aria-label="Позиция" aria-valuemin="0"></canvas><div class="spread times"><span id="time"></span><span id="endTime"></span></div></div>'
  const controls='<div class="controls">'+btn('prev','prev','Назад')+playBtn('go')+btn('next','next','Далее')+'</div>'
  const tools='<div class="spread tools">'+button('soundTools',icon('eq')+' Звук','')+button('dj',icon('dj')+' Auto DJ','')+button('queue',icon('queue')+' Очередь','')+'</div>'
  root.innerHTML='<img class="back" src="'+cover+'" alt="">'+(other?'<img class="back incoming" style="opacity:0" src="'+incoming+'" alt="">':'')+'<div class="deck">'+head+visual+detail+wave+controls+tools+'</div>'
  if(video){
   const frame=$('#youtubeInlineFrame')
   frame.dataset.track=cur.id
   frame.addEventListener('load',()=>{
    if(frame!==$('#youtubeInlineFrame'))return
    frame.contentWindow.postMessage(JSON.stringify({event:'listening',id:frame.id}),ytOrigin)
    for(const event of ['onStateChange','onError','onAutoplayBlocked'])youtubeCommand('addEventListener',[event])
    youtubeCommand('playVideo')
   },{once:true})
  }
  progress(true)
 }
 const ytOrigin='https://www.youtube-nocookie.com'
 function syncPlayback(){
  syncHero();markPlaying()
  document.querySelectorAll('button[data-a="toggle"]').forEach(b=>{
   b.innerHTML=icon(playing?'pause':'play');b.setAttribute('aria-label',playing?'Пауза':'Играть')
  })
 }
 function syncRatings(){
  const state=rating4(cur)
  for(const node of document.querySelectorAll('.ratings .rate')){
   const active=node.dataset.a===('rateUp:'+cur.id)?state==='like':state==='dislike'
   node.classList.toggle('selected',active&&state==='like')
   node.classList.toggle('rejected',active&&state==='dislike')
   node.setAttribute('aria-pressed',String(active))
  }
 }
 function onVideoMessage(e){
  if(!youtubeEmbeddedTrack||e.origin!==ytOrigin||e.source!==$('#youtubeInlineFrame')?.contentWindow)return
  let msg=e.data
  if(typeof msg==='string')try{msg=JSON.parse(msg)}catch{return}
  if(!msg)return
  const data=msg.info
  if(msg.event==='infoDelivery'||msg.event==='initialDelivery'){
   if(Number.isFinite(data?.currentTime))S.position=data.currentTime
   if(Number.isFinite(data?.duration)&&data.duration>0)cur.duration=data.duration
  }
  const state=msg.event==='onStateChange'?data:data?.playerState
  if(msg.event==='onError'||msg.event==='onAutoplayBlocked'){
   playing=false;syncPlayback()
   notify(msg.event==='onError'?'Видео недоступно. Выбери следующий трек.':'Нажми «Играть», чтобы включить звук')
  }else if(state===1||state===2){
   if(playing!==(state===1)){playing=state===1;syncPlayback()}
  }else if(msg.event==='onStateChange'&&state===0){
   playing=false;syncPlayback();next()
  }
  if(!playing&&msg.event!=='infoDelivery')progress(true)
 }
 function progress(force=false){
  if(document.hidden||(!force&&!playing&&!loading))return
  const pos=at(d),pct=cur.duration?clamp(pos/cur.duration):0
  const seek=$('#seekDesk')
  if(seek&&!seek.matches(':active')){
   seek.value=Math.round(pct*1000)
   seek.style.setProperty('--progress',pct*100+'%')
   put('#deskTime',fmt(pos));put('#deskEnd',cur.duration?fmt(cur.duration):'—:—')
  }
  if($('#bar'))$('#bar').style.transform='scaleX('+pct+')'
  if(!open)return
  const canvas=$('.wave')
  if(!canvas)return
  put('#time',fmt(pos));put('#endTime',cur.duration?fmt(cur.duration):'—:—')
  if(loading)put('#waitText',Date.now()-busySince>3500?'Подключаюсь к источнику…':'Загрузка…')
  const key=[Math.round(pct*300),Math.round(pos),cur.duration].join('/')
  if(canvas.dataset.key!==key){
   canvas.dataset.key=key
   canvas.setAttribute('aria-valuenow',Math.floor(pos))
   canvas.setAttribute('aria-valuemax',Math.round(cur.duration||0))
   const c=canvas.getContext('2d')
   c.clearRect(0,0,840,90)
   if(d?.wave){
    for(let i=0;i<100;i++){
     const h=Math.min(88,6+(d.wave[cur.demo?i*4%100:i]||0)*82)
     c.fillStyle=i/100<pct?'#f3d09f':'#ffffff65'
     c.fillRect(8.4*i,45-h/2,5,h)
    }
   }else{
    c.fillStyle='#ffffff4d';c.fillRect(0,41,840,8)
    c.fillStyle='#f3d09f';c.fillRect(0,41,840*pct,8)
    c.beginPath();c.arc(clamp(840*pct,11,829),45,11,0,Math.PI*2);c.fill()
   }
  }
  if(other){
   const f=clamp((ctx.currentTime-other.time)/(d.end-other.time))
   if($('.incoming'))$('.incoming').style.opacity=.38*f
   if($('.nextArt'))$('.nextArt').style.opacity=f
  }
 }
 function put(selector,v){
  const node=$(selector)
  if(node&&node.textContent!==v)node.textContent=v
 }
 function init(){
  document.title='guapo music'
  icons.ranking='M4 20V12M12 20V4M20 20V8'
  icons.spark='M12 2L15.4 8.6L22 12L15.4 15.4L12 22L8.6 15.4L2 12L8.6 8.6Z M12 7V17M7 12H17'
  icons.arrow='M3 12H21M14 5L21 12L14 19'
  icons.tune='M3 7H7M12 7H21M3 17H13M18 17H21M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0'
  icons.settings='M10 3L10.6 1.8H13.4L14.2 4L17 5.2L19.2 4.4L21 7L19.7 8.9L20.2 11L22 12V14L20 15L19 17L19.4 19L17 20.7L15 20L13 21L12.5 22H10L9 20L7 19L5 19.5L3 17L4 15L3 13L1.7 12V10L4 9L5 7L4.5 5L7 3.5L9 4.4Z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0'
  // Short object URLs avoid copying the same base64 strings into every list row.
  photos.forEach((v,i)=>{
   const bytes=Uint8Array.from(atob(v.split(',')[1]),ch=>ch.charCodeAt(0))
   photos[i]=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}))
  })
  document.addEventListener('error',e=>{
   const img=e.target
   if(img.tagName==='IMG'&&img.src.startsWith('https:')){
    if(!img.closest('.labelArt,.atmosphere'))img.src=img.dataset.fallback||art(cur)
   }
  },true)
  window.addEventListener('message',onVideoMessage)
  document.addEventListener('visibilitychange',()=>{
   document.body.classList.toggle('background',document.hidden)
   progress(true)
  })
 }
 return {init,displayTitle,picture,header,home,chartPage,pressHero,playSet,browse,filterChart,performer,follow,collectionPage,library,preferences,searchPage,filterPanel,intro,result,options,mini,full,progress,soundTools}
})()
