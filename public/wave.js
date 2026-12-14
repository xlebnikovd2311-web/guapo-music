// Opt-in Guapo interface. Shared playback and library live in index.html.
window.waveUI = (() => {
 const mixNames=['Hip-Hop','Trap','R&B','Phonk']
 const coverIds=[0,6,4,1]
 const feedNames=[['forYou','Для тебя'],['chart','Чарт'],['new','Новое'],['collections','Подборки']]
 let feed='forYou',genreFocus='',visibleGenres=[]
 const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
  for(const entry of entries)entry.target.classList.toggle('paused',!entry.isIntersecting)
 })
 function picture(t){
  const fallback=art(t)
  if(!t.art)return '<img alt="" src="'+fallback+'">'
  return '<img alt="" style="background-image:url('+fallback+')" src="'+esc(t.art)+'" loading="lazy" decoding="async" referrerpolicy="no-referrer">'
 }
 const brand='<span class="signature"><svg viewBox="0 0 42 32" aria-hidden="true"><g transform="skewX(-15)" fill="currentColor"><rect x="6" y="12" width="6" height="13" rx="3"/><rect x="14" y="4" width="6" height="26" rx="3"/><rect x="22" y="0" width="6" height="26" rx="3"/><rect x="30" y="7" width="6" height="22" rx="3"/><rect x="38" y="10" width="6" height="11" rx="3"/></g></svg>guapo<span>music</span></span>'
 function navigation(){
  const here=['online','sc'].includes(tab)?'search':tab
  const pages=[['home','home','Главная'],['search','search','Поиск'],['waveStart','dj','Почерк'],['chart','slope','Чарт'],['lib','lib','Медиатека']]
  return '<nav class="bottomNav">'+pages.map(([id,n,title])=>'<button data-a="'+id+'" '+(id!=='waveStart'&&id===here?'class="chosen" aria-current="page"':'')+(id==='waveStart'?' class="navCenter" aria-label="Запустить Почерк"':'')+'>'+icon(n)+(id==='waveStart'?'':title)+'</button>').join('')+'</nav>'
 }
 function desktopNavigation(){
  const here=['online','sc'].includes(tab)?'search':tab,pages=[['home','home','Почерк'],['search','search','Поиск'],['chart','slope','Чарт'],['lib','lib','Медиатека']]
  return '<nav>'+pages.map(([id,n,title])=>'<button data-a="'+id+'" '+(id===here?'class="chosen" aria-current="page"':'')+'>'+icon(n)+title+'</button>').join('')+'</nav>'
 }
 function header(){
  const side=$('#sidebar')
  if(tab!=='home'||collection)observer?.disconnect()
  if(side.dataset.tab===tab)return
  side.dataset.tab=tab
  side.innerHTML='<header><button aria-label="На главную" data-a="home">'+brand+'</button>'+desktopNavigation()+
   '<div class="topTools">'+btn('history','clock','История')+btn('preferences','settings','Настройки')+'</div></header>'
 }
 function section(title,list,all){
  if(!list.length)return ''
  return '<div class="sectionHead"><h2>'+title+'</h2>'+button(all,'Все '+icon('right'),'')+'</div><div class="records">'+list.slice(0,6).map(t=>
   '<button class="record" data-a="track:'+t.id+'">'+pic(t)+info(t)+'</button>').join('')+'</div>'
 }
 function eligible(){return songs.filter(t=>autoDJEligible(t)&&!hidden(t))}
 function catalogChart(){
  return eligible().filter(t=>t.origin==='Audius').sort((a,b)=>catalogScore(b)-catalogScore(a))
 }
 function catalogScore(t){return Math.log1p(t.playCount||0)+2.2*Math.log1p(t.favoriteCount||0)+1.4*Math.log1p(t.repostCount||0)+recommendationQuality(t)}
 function catalogNew(){return eligible().filter(t=>t.releaseAt&&Number.isFinite(Date.parse(t.releaseAt))).sort((a,b)=>Date.parse(b.releaseAt)-Date.parse(a.releaseAt))}
 function authors(){
  const grouped=new Map()
  for(const t of eligible().filter(x=>x.origin==='Audius')){
   const key=String(t.artist||'').trim();if(!key)continue
   const row=grouped.get(key)||{name:key,count:0,score:0,art:t.art||'',query:key}
   row.count++;row.score+=catalogScore(t);if(!row.art&&t.art)row.art=t.art;grouped.set(key,row)
  }
  return [...grouped.values()].sort((a,b)=>b.score-a.score).slice(0,12)
 }
 function chartRows(list){
  return '<div class="chartRows">'+list.slice(0,12).map((t,i)=>'<div class="chartRow"><span class="chartRank">'+(i+1)+'</span><button class="line" data-a="track:'+t.id+'">'+pic(t)+info(t)+'</button><small class="chartStat">'+fmtCount(t.playCount)+'</small>'+btn('more:'+t.id,'more','Действия')+'</div>').join('')+'</div>'
 }
 function fmtCount(n){n=Number(n)||0;return n>=1e6?(n/1e6).toFixed(1)+' млн':n>=1000?(n/1000).toFixed(1)+' тыс.':String(Math.round(n))}
 function artistCards(list){
  if(!list.length)return '<p class="artistEmpty">Авторы появятся, когда загрузится каталог.</p>'
  return '<div class="authorShelf">'+list.slice(0,8).map((a,i)=>'<button class="authorCard" data-a="catalogArtist:'+i+'"><span class="authorPhoto">'+(a.art?'<img src="'+esc(a.art)+'" alt="" loading="lazy" decoding="async">':'<span>'+esc(a.name.slice(0,1).toUpperCase())+'</span>')+'<i>'+icon('play')+'</i></span><strong>'+esc(a.name)+'</strong><small>'+a.count+' трек.</small></button>').join('')+'</div>'
 }
 function mixIds(kind){
  if(kind==='daily')return waveList(30,null,true).map(x=>x.t.id)
  if(kind==='chart')return catalogChart().slice(0,30).map(t=>t.id)
  if(kind==='new')return catalogNew().slice(0,30).map(t=>t.id)
  if(kind==='favorites')return valid(S.fav).map(t=>t.id)
  if(kind==='genre')return eligible().filter(t=>t.genre===genreFocus).map(t=>t.id)
  return []
 }
 function dailyCard(){
  const list=waveList(30,null,true).map(x=>x.t),lead=list[0]
  if(!lead)return '<p class="artistEmpty">Подбор появится, когда каталог загрузит подходящие треки.</p>'
  return '<button class="dailyCard" data-a="mixPlay:daily"><span class="dailyArt">'+pic(lead)+'</span><span class="dailyCopy"><b>Слушайте сегодня</b><small>'+list.length+' треков · обновляется по твоим оценкам</small></span><span class="dailyGo">'+icon('play')+'</span></button>'
 }
 function feedMarkup(){
  if(genreFocus){const list=eligible().filter(t=>t.genre===genreFocus).sort((a,b)=>catalogScore(b)-catalogScore(a));return '<div class="sectionHead"><h2>'+esc(genreFocus)+'</h2><button data-a="feedGenre:-1">Сбросить</button></div>'+chartRows(list)}
  const userLists=S.lists.map((p,i)=>'<button class="collectionCard" data-a="list:'+i+'"><span class="collectionArt">'+icon('queue')+'</span><strong>'+esc(p.name)+'</strong><small>'+p.ids.length+' треков · твой плейлист</small></button>').join('')
  if(feed==='chart'){
   const list=catalogChart();return '<p class="feedNote">Рейтинг по прослушиваниям, добавлениям в избранное и репостам в каталоге.</p>'+(list.length?chartRows(list):'<p class="artistEmpty">В чарте появятся треки после загрузки музыкального каталога.</p>')
  }
  if(feed==='new'){
   const list=catalogNew();return '<p class="feedNote">Новые релизы с датой публикации в каталоге.</p>'+(list.length?chartRows(list):'<p class="artistEmpty">Пока каталог не отдал даты новых релизов. Здесь не показываются случайные записи без даты.</p>')
  }
  if(feed==='collections'){
   const genres=[...new Set(eligible().map(t=>t.genre))].filter(g=>g&&g!=='Музыка').slice(0,8)
   const genreCards=genres.map((g,i)=>'<button class="collectionCard genreCollection" data-a="feedGenre:'+i+'"><span class="collectionArt" style="--genre-hue:'+((i*48+88)%360)+'deg">'+icon('sound')+'</span><strong>'+esc(g)+'</strong><small>'+eligible().filter(t=>t.genre===g).length+' треков · Guapo mix</small></button>').join('')
   visibleGenres=genres
   return '<div class="collectionGrid">'+userLists+genreCards+'</div>'+(S.fav.length?button('favorites','Любимые треки · '+S.fav.length,'chip'):'')
  }
  const chart=catalogChart(),fresh=catalogNew(),people=authors(),picked=(S.artists||[]).map(id=>artistChoices.find(a=>a[0]===id)).filter(Boolean)
  const artistMatches=eligible().filter(t=>artistFit(t)>=4)
  return dailyCard()+(fresh.length?section('Открыть новое',fresh,'homeFeed:new'):'')+(chart.length?'<div class="sectionHead"><h2>Чарт каталога</h2>'+button('homeFeed:chart','Все '+icon('right'),'')+'</div>'+chartRows(chart.slice(0,5)):'')+(picked.length?'<div class="sectionHead"><h2>Твои артисты</h2><button class="artistEdit" data-a="artistSetup">Изменить</button></div><div class="artistChips">'+picked.map(([id,name])=>'<button class="artistChip" data-a="artistSearch:'+id+'">'+esc(name)+'<span>↗</span></button>').join('')+'</div>':'')+(artistMatches.length?section('Нашёл для тебя',artistMatches,'all'):'')+(people.length?'<div class="sectionHead"><h2>Популярные авторы</h2><small>в открытом каталоге</small></div>'+artistCards(people):'')+(S.lists.length?'<div class="sectionHead"><h2>Твои плейлисты</h2>'+button('lib','Все '+icon('right'),'')+'</div><div class="collectionGrid">'+userLists+'</div>':'')
 }
 function home(){
  const m=$('main'),recent=valid(S.history)
  if(window.guapoTelegram?.needsOnboarding()||window.guapoArtistSetupOpen){
   const first=window.guapoTelegram?.profile?.firstName
   document.body.classList.add('artistWelcome')
   const selected=new Set(S.artists||[])
   m.innerHTML='<section class="artistIntro"><div class="eyebrow">НАСТРОИМ ПОЧЕРК</div><h1>'+(first?'Привет, '+esc(first):'Каких артистов ты слушаешь?')+'</h1><p>Выбери от трёх до восьми любимых артистов. Почерк учтёт их в первых рекомендациях.</p><div class="artistGrid">'+artistChoices.map(([id,name,genre])=>'<button class="artistChoice '+(selected.has(id)?'selected':'')+'" data-a="artistPick:'+id+'" aria-pressed="'+selected.has(id)+'"><span>'+esc(name)+'</span><small>'+esc(genre)+'</small></button>').join('')+'</div><div class="artistActions"><button class="primary" data-a="finishSetup" '+(selected.size<3?'disabled':'')+'>Начать слушать · '+selected.size+'/3</button><button class="skipSetup" data-a="skipSetup">Пока пропустить</button></div></section>'
   return
  }
  document.body.classList.remove('artistWelcome')
  const active=radio&&(d||stream||youtubeEmbeddedTrack),featured=active?cur:(recommendations()[0]||cur),caption=active?(playing?'В плеер':'Продолжить'):'Слушать'
  if(!$('#waveHome')){
   m.innerHTML='<div id="waveHome"><section class="waveHero" id="waveHero"><div class="heroShade"></div><header class="waveTop"><div>'+brand+'</div><div class="topTools">'+btn('preferences','eq','Настройки')+btn('preferences','dj','Режимы')+'</div></header><div class="waveHeroContent"><div class="eyebrow">'+bars+' МОЯ ВОЛНА</div><h1>Почерк</h1><button class="heroPlay" data-a="waveStart" aria-label="Запустить Почерк">'+icon('play')+'</button><div class="heroTrack" id="heroTrack"></div><div class="heroLinks">'+button('lib','Плейлисты','heroLink')+button('favorites','Любимые треки','heroLink')+'</div></div></section><div class="genrePills" id="genrePills"></div><div class="feedTabs" id="feedTabs"></div><div id="feedContent"></div></div>'
  }
  const hero=$('#waveHero'),artwork=featured?.art||photos[0],heroKey=(featured?.id||'')+'|'+playing+'|'+caption
  observer?.observe(hero)
  if(hero.dataset.key!==heroKey){hero.dataset.key=heroKey;const safeArtwork=String(artwork||'').replace(/["\\\n\r]/g,'');hero.style.setProperty('--hero-image','url("'+safeArtwork+'")');$('#heroTrack').innerHTML=featured?'<strong>'+esc(featured.title)+'</strong><small>'+esc(featured.artist)+'</small>':'';$('.heroPlay').innerHTML=icon(active&&playing?'pause':'play');$('.heroPlay').setAttribute('aria-label',active&&playing?'Пауза':'Запустить Почерк')}
  const genres=[...new Set(eligible().map(t=>t.genre))].filter(g=>g&&g!=='Музыка').slice(0,7);visibleGenres=genres
  $('#genrePills').innerHTML=genres.map((g,i)=>button('feedGenre:'+i,esc(g),genreFocus===g?'genrePill active':'genrePill')).join('')
  $('#feedTabs').innerHTML=feedNames.map(([id,label])=>button('homeFeed:'+id,label,feed===id?'feedTab active':'feedTab')).join('')
  const markup=feedMarkup(),key=feed+'|'+genreFocus+'|'+markup.slice(0,400)+'|'+eligible().length
  const target=$('#feedContent');if(target.dataset.key!==key){target.dataset.key=key;target.innerHTML=markup}
 }
 function chartPage(){
  const list=catalogChart(),m=$('main')
  m.innerHTML='<header class="chartHeader"><div><div class="eyebrow">GUAPO · КАТАЛОГ</div><h1>Чарт</h1><p class="feedNote">Рейтинг по прослушиваниям, добавлениям в избранное и репостам.</p></div></header>'+(list.length?chartRows(list):'<p class="artistEmpty">Каталог загружается. Чарт появится, когда появятся данные.</p>')
 }
 function setFeed(value){feed=feedNames.some(x=>x[0]===value)?value:'forYou';genreFocus=''}
 function setGenre(index){if(index<0){genreFocus='';return}const value=visibleGenres[index];if(value)genreFocus=genreFocus===value?'':value}
 function artistQuery(index){return authors()[index]?.query||''}
 function library(){
  const tabs=[['favorites','heart','Избранное',valid(S.fav).length],['history','clock','История',valid(S.history).length],['import5','down','Загрузки',downloads.size]]
  $('main').innerHTML='<header><h1>Медиатека</h1>'+btn('pick','folder','Открыть файлы','round')+'</header><div class="libraryLinks">'+tabs.map(([a,n,l,num])=>button(a,icon(n)+'<strong>'+l+'</strong><small>'+num+'</small>'+icon('right'),'')).join('')+'</div><div class="sectionHead"><h2>Плейлисты</h2>'+(S.lists.length?btn('new','plus','Создать плейлист','round'):'')+'</div>'+
   (S.lists.length?lists().replace('<h2>Плейлисты</h2>','').replace(button('new','+ Создать плейлист'), ''):button('new','Создать первый плейлист','emptyList'))+
   (lost().length?'<h2>Забытое любимое</h2>'+throwback():'')+
   (musicMode==='local'?'<h2>На устройстве</h2>'+rows(localSet):'')
 }
 function preferences(){
  const links=[['dj','dj','Auto DJ',S.mode],['eq','eq','Эквалайзер',S.enabled?S.eqName||'Свой':'Выкл.'],['studio','slope','Эволюция и повторы',''],['helpSearch','globe','Источники',''],['help','keys','Управление','']]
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
  return status+(!q?'<div class="chips">'+mixNames.map((n,i)=>button('style4:'+i,n)).join('')+'</div>':'')+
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
  if(!radio)return ''
  const state=rating4(cur)
  return '<div class="ratings" aria-label="Оценка трека">'+
   '<button class="rate '+(state==='like'?'selected':'')+'" data-a="rateUp:'+esc(cur.id)+'" aria-pressed="'+(state==='like')+'">'+icon('thumbUp')+' Нравится</button>'+
   '<button class="rate '+(state==='dislike'?'rejected':'')+'" data-a="rateDown:'+esc(cur.id)+'" aria-pressed="'+(state==='dislike')+'">'+icon('thumbDown')+' Не нравится</button></div>'
 }
 function mini(){
  const volume=muted?0:Math.round(S.level*100)
  $('footer').innerHTML='<div class="mini"><button class="line" data-a="open">'+pic(cur)+info(cur)+'</button>'+heart(cur)+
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
  const label=radio?'Почерк':video?'YouTube':(cur.origin||'Guapo Music')
  const head='<div class="spread">'+btn('shrink','down','Свернуть')+button(radio?'wave':'queue',esc(label)+icon('down'),'label')+btn('more:'+cur.id,'more','Действия')+'</div>'
  const detail='<div><div class="spread">'+info(cur)+heart(cur)+'</div>'+ratings()+(loading?'<small id="waitText" role="status">Загрузка…</small>':transportState())+'</div>'
  const wave='<div><canvas class="wave" width="840" height="90" tabindex="0" role="slider" aria-label="Позиция" aria-valuemin="0"></canvas><div class="spread times"><span id="time"></span><span id="endTime"></span></div></div>'
  const controls='<div class="controls">'+btn('prev','prev','Назад')+playBtn('go')+btn('next','next','Далее')+'</div>'
  const tools='<div class="spread tools">'+button('soundTools',icon('eq')+' Звук','')+button('queue',icon('queue')+' Очередь','')+'</div>'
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
     c.fillStyle=i/100<pct?'#daff4f':'#ffffff65'
     c.fillRect(8.4*i,45-h/2,5,h)
    }
   }else{
    c.fillStyle='#ffffff4d';c.fillRect(0,41,840,8)
    c.fillStyle='#daff4f';c.fillRect(0,41,840*pct,8)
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
    const bg=img.style.backgroundImage
    img.src=bg?bg.slice(5,-2):art(cur)
   }
  },true)
  window.addEventListener('message',onVideoMessage)
  document.addEventListener('visibilitychange',()=>{
   document.body.classList.toggle('background',document.hidden)
   progress(true)
  })
 }
 return {init,picture,header,home,chartPage,setFeed,setGenre,artistQuery,mixIds,library,preferences,searchPage,filterPanel,intro,result,options,mini,full,progress,soundTools}
})()
