const NOTE_NAMES=['До','До♯','Ре','Ре♯','Ми','Фа','Фа♯','Соль','Соль♯','Ля','Ля♯','Си']
const KEY_PROFILES=[
 [6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],
 [6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17]
]

function estimateKey(samples,rate){
 const size=2048,chroma=new Float64Array(12),windows=7
 for(let frame=0;frame<windows;frame++){
  const maxStart=Math.max(0,samples.length-size)
  const start=Math.min(maxStart,Math.floor(rate*.3+frame*Math.max(0,(maxStart-rate*.3)/(windows-1))))
  if(start+size>samples.length)break
  const real=new Float32Array(size),imag=new Float32Array(size)
  for(let i=0;i<size;i++)real[i]=samples[start+i]*(.5-.5*Math.cos(2*Math.PI*i/(size-1)))
  for(let i=1,j=0;i<size;i++){
   let bit=size>>1
   for(;j&bit;bit>>=1)j^=bit
   j^=bit
   if(i<j){const x=real[i];real[i]=real[j];real[j]=x}
  }
  for(let len=2;len<=size;len<<=1){
   const angle=-2*Math.PI/len,stepR=Math.cos(angle),stepI=Math.sin(angle)
   for(let base=0;base<size;base+=len){
    let wr=1,wi=0
    for(let k=0;k<len/2;k++){
     const even=base+k,odd=even+len/2
     const tr=wr*real[odd]-wi*imag[odd],ti=wr*imag[odd]+wi*real[odd]
     real[odd]=real[even]-tr;imag[odd]=imag[even]-ti
     real[even]+=tr;imag[even]+=ti
     const next=wr*stepR-wi*stepI;wi=wr*stepI+wi*stepR;wr=next
    }
   }
  }
  for(let bin=3;bin<size/2;bin++){
   const hz=bin*rate/size
   if(hz<55||hz>1600)continue
   const midi=Math.round(69+12*Math.log2(hz/440))
   chroma[(midi%12+12)%12]+=Math.hypot(real[bin],imag[bin])
  }
 }
 const mean=chroma.reduce((sum,value)=>sum+value,0)/12
 const spread=Math.sqrt(chroma.reduce((sum,value)=>sum+(value-mean)**2,0))
 let best=null,second=-Infinity
 for(let mode=0;mode<2;mode++)for(let root=0;root<12;root++){
  const profile=KEY_PROFILES[mode],profileMean=profile.reduce((sum,value)=>sum+value,0)/12
  const profileSpread=Math.sqrt(profile.reduce((sum,value)=>sum+(value-profileMean)**2,0))
  let score=0
  for(let i=0;i<12;i++)score+=(chroma[(i+root)%12]-mean)*(profile[i]-profileMean)
  score=spread&&profileSpread?score/(spread*profileSpread):0
  if(best&&score<=best.score){second=Math.max(second,score);continue}
  if(best)second=Math.max(second,best.score)
  best={root,mode,score}
 }
 if(!best||best.score<.08||best.score-second<.003)return null
 return NOTE_NAMES[best.root]+(best.mode?' мин':' маж')
}

export function analyzePcm(buffer,sampleRate=22050){
 const samples=new Float32Array(buffer.buffer,buffer.byteOffset,Math.floor(buffer.byteLength/4))
 if(samples.length<sampleRate*8)return {bpm:0,key:null}
 const hop=Math.max(1,Math.round(sampleRate/100)),frames=Math.min(9000,Math.floor(samples.length/hop))
 const flux=new Float32Array(frames)
 let last=0,power=0,sumSquares=0
 for(let frame=0;frame<frames;frame++){
  let energy=0
  const start=frame*hop,end=Math.min(samples.length,start+hop)
  for(let i=start;i<end;i+=4)energy+=samples[i]*samples[i]
  power+=energy
  const level=Math.sqrt(energy)
  flux[frame]=Math.max(0,level-last)
  last=level;sumSquares+=flux[frame]*flux[frame]
 }
 let highest=0,bestLag=0
 for(let lag=33;lag<Math.min(101,frames);lag++){
  let score=0
  for(let i=lag;i<frames;i++)score+=flux[i]*flux[i-lag]
  if(score>highest){highest=score;bestLag=lag}
 }
 const bpm=sumSquares&&highest/sumSquares>.13?Math.round(6000/bestLag):0
 return {bpm,key:estimateKey(samples,sampleRate)}
}
