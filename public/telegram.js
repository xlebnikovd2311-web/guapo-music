// Telegram Mini App adapter for the shared Guapo player.
(() => {
 const app=window.Telegram?.WebApp
 if(!app)return
 try{
  app.ready()
  app.expand()
  app.setHeaderColor('#0b0b0d')
  app.setBackgroundColor('#0b0b0d')
  app.disableVerticalSwipes?.()
 }catch{}

 document.documentElement.classList.add('telegramApp')
 const updateViewport=()=>{
  const height=app.viewportHeight||window.innerHeight
  document.documentElement.style.setProperty('--tg-viewport-height',height+'px')
 }
 updateViewport()
 app.onEvent?.('viewportChanged',updateViewport)
 app.onEvent?.('themeChanged',()=>{
  try{app.setHeaderColor('#0b0b0d');app.setBackgroundColor('#0b0b0d')}catch{}
 })

 const cloud=app.CloudStorage
 const cloudGet=key=>new Promise(resolve=>{
  if(!cloud)return resolve(null)
  try{
   if(cloud.getItem)cloud.getItem(key,(error,value)=>resolve(error?null:value??null))
   else if(cloud.getItems)cloud.getItems([key],(error,values)=>resolve(error?null:values?.[key]??null))
   else resolve(null)
  }catch{resolve(null)}
 })
 const cloudSet=(key,value)=>new Promise(resolve=>{
  if(!cloud?.setItem)return resolve(false)
  try{cloud.setItem(key,value,error=>resolve(!error))}catch{resolve(false)}
 })
 const user=app.initDataUnsafe?.user
 let profile=null

 const back=app.BackButton
 back?.onClick?.(()=>window.dispatchEvent(new CustomEvent('guapo:back')))
 window.guapoTelegram={
  isTelegram:!!(app.initData&&user),
  get profile(){return profile},
  async loadProfile(){
   if(!app.initData||!user)return null
   let raw=await cloudGet('guapo_profile_v1')
   if(!raw){try{raw=localStorage.getItem('guapo_profile_v1')}catch{}}
   try{profile=raw?JSON.parse(raw):null}catch{profile=null}
   if(profile&&String(profile.telegramId)!==String(user.id))profile=null
   if(!profile||typeof profile!=='object'){
    profile={telegramId:String(user.id),firstName:String(user.first_name||''),username:String(user.username||''),artists:[],onboardingDone:false,createdAt:Date.now()}
    await this.saveProfile(profile)
   }
   profile.telegramId=String(user.id)
   profile.firstName=String(user.first_name||profile.firstName||'')
   profile.username=String(user.username||profile.username||'')
   profile.artists=Array.isArray(profile.artists)?profile.artists.filter(id=>/^[a-z0-9]+$/.test(id)):[]
   profile.onboardingDone=profile.onboardingDone===true
   return profile
  },
  async saveProfile(next){
   if(!next||typeof next!=='object')return false
   profile={...next}
   const raw=JSON.stringify(profile),stored=await cloudSet('guapo_profile_v1',raw)
   try{localStorage.setItem('guapo_profile_v1',raw)}catch{}
   return stored
  },
  needsOnboarding(){return !!(app.initData&&user&&profile&&!profile.onboardingDone)},
  ready(){try{app.ready();app.expand()}catch{}},
  backVisible(visible){if(!back)return;try{visible?back.show():back.hide()}catch{}},
  haptic(){try{app.HapticFeedback?.impactOccurred('light')}catch{}}
 }
 document.addEventListener('click',event=>{
  if(event.target.closest('button[data-a]'))window.guapoTelegram.haptic()
 },{passive:true})
})()
