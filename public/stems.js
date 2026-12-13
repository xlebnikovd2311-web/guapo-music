(function workerCode(){
 const N=4096,K=N/2+1,H=1024,T=64,windowFn=Float32Array.from({length:N},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/N))
 function fft(a,b,inv=false){
 for(let i=1,j=0;i<N;i++){let k=N>>1;for(;j&k;k>>=1)j^=k;j^=k;if(i<j){let v=a[i];a[i]=a[j];a[j]=v;v=b[i];b[i]=b[j];b[j]=v}}
 for(let size=2;size<=N;size*=2){
 let angle=(inv?2:-2)*Math.PI/size,cr=Math.cos(angle),ci=Math.sin(angle)
 for(let start=0;start<N;start+=size){
 let x=1,y=0
 for(let j=start;j<start+size/2;j++){
 let z=j+size/2,r=x*a[z]-y*b[z],i=y*a[z]+x*b[z]
 a[z]=a[j]-r;b[z]=b[j]-i;a[j]+=r;b[j]+=i
 let old=x;x=x*cr-y*ci;y=y*cr+old*ci
 }
 }}
 if(inv)for(let i=0;i<N;i++)a[i]/=N
 }
 self.onmessage=async e=>{
 try{
 importScripts('./ort.min.js')
 ort.env.wasm.numThreads=1
 const model=await ort.InferenceSession.create('./vocals.onnx',{executionProviders:['wasm']})
 let audio=e.data,out=audio.map(a=>new Float32Array(a.length)),count=Math.ceil(audio[0].length/H)+3
 for(let first=0;first<count;first+=T){
 let mag=new Float32Array(2*K*T),spectra=[]
 for(let ch=0;ch<2;ch++)for(let f=0;f<T;f++){
 let re=new Float32Array(N),im=new Float32Array(N),pos=(first+f-3)*H
 for(let j=0;j<N;j++)re[j]=(audio[ch][pos+j]||0)*windowFn[j]
 fft(re,im);spectra.push([re,im])
 for(let j=0;j<K;j++)mag[(ch*K+j)*T+f]=Math.hypot(re[j],im[j])
 }
 const tensor=new ort.Tensor('float32',mag,[1,2,K,T])
 const prediction=(await model.run({input:tensor})).vocals
 for(let ch=0;ch<2;ch++)for(let f=0;f<T;f++){
 let [re,im]=spectra[ch*T+f],pos=(first+f-3)*H
 for(let j=0;j<N;j++){let i=(ch*K+Math.min(j,N-j))*T+f,g=Math.max(0,Math.min(1,prediction.data[i]/(mag[i]+1e-7)));re[j]*=g;im[j]*=g}
 fft(re,im,true)
 for(let j=0;j<N;j++)if(pos+j>=0&&pos+j<out[ch].length)out[ch][pos+j]+=re[j]*windowFn[j]/1.5
 }
 prediction.dispose?.();tensor.dispose?.();postMessage({progress:Math.min(100,Math.round((first+T)/count*100))})
 }
 postMessage({out},out.map(a=>a.buffer))
 }catch(err){postMessage({error:String(err)})}
 }
}
)()