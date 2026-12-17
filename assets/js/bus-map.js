// Animated bus map on the home page. Data: SEPTA and Transit Forward Philly (CC BY 4.0).
fetch("/assets/data/bus-map.json").then(r=>r.json()).then(M=>{
const box=document.getElementById('map'),cv=box.querySelector('canvas'),cx=cv.getContext('2d'),btn=document.getElementById('pause');
const T={ramp:[[0,60,72,100],[3.3,150,80,72],[6.6,255,122,89],[10,255,214,194]],off:'#1C3152',w:1.2,center:(W,H)=>W<760?{x:W*.5,y:H*.56,k:H*4.6}:{x:W*.7,y:H*.53,k:Math.max(H*4.1,W*2.4)}};
const kx=Math.cos(40*Math.PI/180),V={x0:-75.40,x1:-74.95,y0:39.86,y1:40.14};let W,H,k,ox,oy,h=16,raf=0,last=0;
const col=v=>{v=Math.max(0,Math.min(10,v));const s=T.ramp;let i=0;while(i<s.length-2&&v>s[i+1][0])i++;const a=s[i],b=s[i+1],t=(v-a[0])/(b[0]-a[0]);return`rgb(${[1,2,3].map(j=>Math.round(a[j]+(b[j]-a[j])*t))})`};
const at=r=>{const i=h-4,a=Math.floor(i),b=Math.min(21,a+1),t=i-a,p=r[a],q=r[b];return p==null?(t>.5?q:null):q==null?(t<.5?p:null):p+(q-p)*t};
const name=x=>{x%=24;return`${x%12||12} ${x<12?'a.m.':'p.m.'}`};
function size(){const d=Math.min(2,devicePixelRatio||1);W=box.clientWidth;H=box.clientHeight;cv.width=W*d;cv.height=H*d;cx.setTransform(d,0,0,d,0,0);const c=T.center(W,H);k=c.k;ox=c.x-(-75.163-V.x0)*kx*k;oy=c.y-(V.y1-39.995)*k;draw()}
function draw(){cx.clearRect(0,0,W,H);cx.lineCap=cx.lineJoin='round';const R=M.r.map(r=>[at(r[0]),r[1]]).sort((a,b)=>(a[0]??-99)-(b[0]??-99));
for(const[v,g]of R){cx.beginPath();for(const l of g)for(let i=0;i<l.length;i+=2)cx[i?'lineTo':'moveTo'](ox+(l[i]/1e4-75.6-V.x0)*kx*k,oy+(V.y1-39.8-l[i+1]/1e4)*k);cx.strokeStyle=v==null?T.off:col(v);cx.lineWidth=v==null?1:T.w+Math.max(0,Math.min(10,v))*.26;cx.stroke()}
const n=Math.round(h);document.getElementById('clock').textContent=name(n);document.getElementById('late').textContent=M.h[n-4].toFixed(1)}
const step=t=>{if(last)h+=(t-last)/900;last=t;if(h>=25)h=4;draw();raf=requestAnimationFrame(step)};
const play=()=>{last=0;raf=requestAnimationFrame(step);btn.textContent='Pause the map'},stop=()=>{cancelAnimationFrame(raf);raf=0;btn.textContent='Play the day'};
btn.onclick=()=>raf?stop():play();new ResizeObserver(size).observe(box);size();
if(matchMedia('(prefers-reduced-motion:reduce)').matches)stop();else{h=5;play();new IntersectionObserver(e=>{if(!e[0].isIntersecting&&raf){cancelAnimationFrame(raf);raf=0;box.dataset.r=1}else if(e[0].isIntersecting&&box.dataset.r){delete box.dataset.r;play()}}).observe(box)}}).catch(()=>{document.getElementById("pause").hidden=true});
