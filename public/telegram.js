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

 const back=app.BackButton
 back?.onClick?.(()=>window.dispatchEvent(new CustomEvent('guapo:back')))
 window.guapoTelegram={
  ready(){try{app.ready();app.expand()}catch{}},
  backVisible(visible){if(!back)return;try{visible?back.show():back.hide()}catch{}},
  haptic(){try{app.HapticFeedback?.impactOccurred('light')}catch{}}
 }
 document.addEventListener('click',event=>{
  if(event.target.closest('button[data-a]'))window.guapoTelegram.haptic()
 },{passive:true})
})()
