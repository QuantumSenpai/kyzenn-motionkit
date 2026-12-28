import { curves, ease } from './math.ts'
import type { Curve } from './contracts.ts'

export const placement = ['Playhead Start','Playhead End','Center on Playhead','Layer In','Layer Out','Nearest Beat']
// Shared 160 × 90 artwork for the preview and editable AE paths.
const arc = (r:number,start:number,end:number) => Array.from({length:33},(_,i)=>{
  const a=(start+(end-start)*i/32)*Math.PI/180
  return [80+r*Math.cos(a),45+r*Math.sin(a)].map(v=>+v.toFixed(2))
})
export const strokes:Record<string,number[][][]> = {
  eclipse:[arc(30,-65,195),arc(24,110,385),arc(34,208,256)],
  scope:[...Array.from({length:4},(_,i)=>arc(28,i*90+9,i*90+81)),[[74,45],[86,45]],[[80,39],[80,51]]],
  ascent:[[[26,68],[62,32],[84,54],[130,12]],[[107,12],[130,12],[130,35]]],
  returnArrow:[[[25,24],[112,24],[124,28],[130,37],[130,49],[124,58],[112,62],[36,62]],[[50,48],[36,62],[50,76]]],
  streak:[[[14,48],[113,48],[132,29]],[[44,56],[100,56]],[[88,39],[111,39]]],
  pulse:[[[12,46],[53,46],[65,35],[76,69],[86,16],[96,53],[105,46],[148,46]]],
}
type Tracks = Record<string, number[]>
type Recipe = { group:string; frames:number; ease:string; tracks:Tracks; words?:boolean; times?:number[]; shake?:number[]; typography?:boolean; cut?:boolean; tint?:number[][]; plugins?:string[] }
export const studio:Record<string,Recipe> = {}
function add(group:string,name:string,tracks:Tracks,frames=12,ease='Smooth',words=false) {
  studio[name]={group,frames,ease,tracks,words}
}
function zoom(name:string,z:number[],frames=12,curve='Smooth',extra:Tracks={}) {
  add('Smooth Zooms',name,{z,...extra},frames,curve)
}
zoom('Smooth Zoom In',[0,28])
zoom('Smooth Zoom Out',[28,0])
zoom('Smooth Zoom In Out',[0,34,0],22)
zoom('Fast Zoom',[0,55],6,'Aggressive')
zoom('Slow Cinematic Zoom',[0,12],48,'Cinematic')
zoom('Exponential Zoom',[0,70],16,'Exponential')
zoom('Velocity Zoom',[0,62],10,'Velocity Zoom')
zoom('Bounce Zoom',[0,42,18,30,26],16,'Snappy')
zoom('Rotation Zoom',[0,38],14,'Smooth',{turn:[0,22]})
zoom('Reverse Zoom',[55,0],9,'Fast Start')
zoom('Zoom with Motion Blur',[0,47],12,'Fast End',{radial:[0,19,0]})
function amv(name:string,tracks:Tracks,frames=10,curve='Impact') {
  add('AMV Transitions',name,tracks,frames,curve)
}
amv('Smooth Twixtor-style Motion Accent',{z:[0,19,21,22,38],radial:[0,9,1,1,0]},20,'Smooth')
amv('Spin Zoom',{z:[0,60],turn:[0,180],spin:[0,26,0]},14,'Exponential')
amv('Whip Pan',{x:[0,-160,94,0],z:[0,44,30,0],blur:[0,115,85,0]},9,'Fast End')
amv('Squeeze',{sx:[0,3,0],sy:[0,68,0]},10,'Smooth')
amv('Stretch',{sx:[0,82,0],sy:[0,6,0]},8,'Snappy')
amv('Swirl',{twirl:[0,125,0]},14,'Smooth')
amv('Warp',{wave:[0,66,0]},12,'Aggressive')
amv('Turbulent Hit',{warp:[0,85,24,0]},9)
amv('RGB Impact',{red:[0,48,0],blue:[0,24,0],exposure:[0,1,0]},6)
amv('Chromatic Shake',{x:[0,37,-22,11,0],red:[0,32,0],blue:[0,48,0],z:[0,12,0]},8)
amv('Rotational Blur',{spin:[0,34,0]},12,'Smooth')
amv('Directional Blur',{blur:[0,76,0]},10,'Fast Start')
amv('Glow Burst',{glow:[0,3,0]},12,'Fast Start')
amv('White Flash',{white:[0,100,0]},6)
amv('Dark Flash',{black:[0,95,0]},8)
amv('Lens Distortion',{lens:[0,76,0]},14,'Smooth')
amv('Optics Compensation',{lens:[0,95,0],z:[0,42,0]},16,'Exponential')
amv('Flicker',{exposure:[0,2,-1,1.5,-.6,0]},6,'Linear')
amv('Digital Glitch',{wave:[0,28,-18,0],red:[0,40,0],x:[0,42,-31,0],z:[0,13,10,0]},6,'Linear')
amv('Displacement Impact',{warp:[0,115,0],blur:[0,32,0]},8)
add('Plugins','S_BlurMoCurves',{distance:[0,40],rotate:[0,9],shift:[0,32,0],shutter:[1]},12,'Velocity Zoom')
add('Plugins','S_Shake',{shake:[0,1.2,.35,0],frequency:[11]},12,'Impact')
add('Plugins','S_Glow',{brightness:[0,2.8,0],width:[.2,.6,.2]},16,'Cinematic')
add('Plugins','S_DistortRGB',{rgb:[0,.95,0],redWarp:[-.65],blueWarp:[.8]},8,'Aggressive')
add('Plugins','S_WarpChroma',{chroma:[0,.8,0],toZ:[.86]},12,'Smooth')
add('Plugins','S_Flicker',{flicker:[0,.55,.12,0]},8,'Impact')
add('Plugins','S_Blur',{softness:[0,.42,0]},12,'Smooth')
add('Plugins','S_Rays',{rays:[0,2.4,0],length:[.1,.4,.1]},18,'Cinematic')
export function pluginId(name:string) {
  if(name==='Deep Glow')return 'PEDG'
  if(name==='BCC+ Directional Blur')return 'BCC_DIRECTIONALBLUR'
  if(name==='BCC+ Glow')return 'BCC_GLOW'
  return name
}
add('Plugins','BCC+ Directional Blur',{bccBlur:[0,32,0]},12,'Smooth')
add('Plugins','BCC+ Glow',{bccGlow:[0,85,0]},14,'Fast Start')
add('Plugins','Deep Glow',{radius:[20,95,20],light:[0,2,0]},14,'Cinematic')

// Track insertion order is the effect order. Keep mixed stacks explicit in the host packet.
export const impacts:Record<string,Record<string,number>>={
  'Halftone Invert + Deep Glow':{dots:84,invert:83,radius:28,light:.18},
  'Color Dots + Contrast + Glow':{colorDots:96,contrast:13,glow:.36},
  'Rings + Exposure':{rings:36,exposure:.42},
  'Invert + Deep Glow':{invert:94,radius:48,light:.32},
  'Monochrome Dots':{dots:90,contrast:9,tone:100},
  'Chromatic Glow':{chroma:.09,toZ:1,glow:.28},
  'RGB Split + Directional Blur':{rgb:.12,redWarp:-.32,blueWarp:.32,blur:7},
  'Manga Ink':{poster:6,contrast:18,sharp:12,tone:100},
  'Negative Exposure':{invert:96,exposure:-.32},
  'Scanline Glitch':{warp:5,lines:16,contrast:12},
  'Digital Displacement':{mosaic:240,stretch:132,warp:10,sharp:8},
  'White Exposure Flash':{exposure:1.28,glow:.26},
  'Dark Contrast':{exposure:-.65,contrast:23},
  'Sharpen + Glow':{sharp:24,glow:.42},
  'Posterize + Halftone':{poster:8,dots:73},
  'Cinematic Radial':{radial:7,exposure:.28,contrast:6},
}
export const grades:Record<string,Record<string,number>>={
  'Clean Cinematic':{exposure:.08,contrast:9,sharp:6},
  'Dark AMV':{exposure:-.32,contrast:14,sharp:11},
  'High Contrast Cinema':{contrast:22,exposure:-.08},
  'Automotive Night':{exposure:-.16,contrast:12,sharp:9,tone:21},
  'Warm Automotive':{exposure:.12,contrast:11,tone:19},
  'Cool Monochrome':{contrast:9,tone:100},
  'Soft Glow':{exposure:-.08,glow:.23},
  'Clean Clarity':{sharp:16,contrast:5},
  'Manga Black and White':{contrast:19,sharp:14,tone:100},
}
const external:Record<string,string>={dots:'S_HalfTone',colorDots:'S_HalfToneColor',rings:'S_HalfToneRings',radius:'PEDG',chroma:'S_WarpChroma',rgb:'S_DistortRGB'}
for(const [name,values] of Object.entries({...impacts,...grades})){
  add(name in grades?'Color Correction':'One Framers',name,Object.fromEntries(Object.entries(values).map(([k,v])=>[k,[v]])),1)
  const r=studio[name]
  r.plugins=Object.keys(values).map(k=>external[k]).filter(Boolean)
  if(values.tone)r.tint=[[.025,.025,.025,1],[.97,.97,.97,1]]
}
studio['Warm Automotive'].tint=[[.06,.025,.02,1],[1,.87,.69,1]]
studio['Automotive Night'].tint=[[.01,.04,.11,1],[.72,.9,1,1]]
studio['Cool Monochrome'].tint=[[.02,.035,.06,1],[.88,.94,.99,1]]
const hits:Record<string,Record<string,number>>={
  'RGB Split':{red:38,blue:13},Glitch:{wave:38,red:24,exposure:1},
  'Digital Corruption':{mosaic:48,warp:44},'Channel Shift':{green:45,red:12},
  'Exposure Blast':{exposure:3},'White Impact':{white:100},'Black Impact':{black:100},
  Invert:{invert:100},'Glow Impact':{glow:3.2},'Motion Blur Hit':{radial:24},
  'Directional Blur Hit':{blur:88},'Chromatic Aberration':{red:15,blue:28,green:4},
  Displacement:{warp:92},'Wave Glitch':{wave:55},'Scanline Hit':{lines:48},
  Posterize:{poster:5},'Pixel Stretch':{stretch:12},'Sharpen Impact':{sharp:68},
  'Contrast Hit':{contrast:78},'Zoom Hit':{z:36}
}
for(const [name,values] of Object.entries(hits))
  add('One Framers',name,Object.fromEntries(Object.entries(values).map(([k,v])=>[k,[v]])),1)

function text(group:string,name:string,frames:number,curve:string,values:Record<string,number>,words=false) {
  add(group==='Subtitle'?'Subtitle Animation':group+' Typography',name,Object.fromEntries(Object.entries({opacity:0,...values}).map(([k,v])=>[k,[v]])),frames,curve,words)
}
text('Smooth TikTok','Smooth Character Reveal',16,'Smooth',{rise:24})
text('Smooth TikTok','Blur and Tracking Reveal',20,'Cinematic',{soft:22,tracking:32})
text('Minimal','Smooth Scale Entrance',16,'Snappy',{size:85})
text('Kinetic','Directional Word Slide',15,'Fast Start',{slide:85},true)
text('Kinetic','Fast Kinetic Reveal',8,'Aggressive',{tracking:-28,slide:-42})
text('AMV','Glitch Typography',7,'Linear',{scramble:8,slide:-20})
text('AMV','Distorted Text',10,'Impact',{angle:-22,wide:165,tracking:-15})
text('AMV','Shake Typography',9,'Aggressive',{angle:17,slide:36,soft:7})
text('Cinematic','Progressive Blur',32,'Cinematic',{soft:40})
text('Cinematic','Spaced Letter Reveal',28,'Smooth',{tracking:65})
text('Minimal','Vertical Mask Reveal',14,'Fast Start',{rise:52})
text('Impact','Text Stretch',10,'Impact',{wide:210})
text('Impact','Text Squeeze',10,'Snappy',{wide:24})
text('Subtitle','Beat-Synced Word Reveal',24,'Linear',{rise:14},true)
text('Subtitle','Smooth Tracking Exit',20,'Fast End',{tracking:44},true)
text('Cinematic','Cinematic Fade',36,'Cinematic',{})
function sound(name:string,tracks:Tracks,frames=18,curve='Smooth'){
  add('Audio',name,tracks,frames,curve)
}
sound('Smooth Fade In',{volume:[-60,-12,0]})
sound('Smooth Fade Out',{volume:[0,-12,-60]})
sound('Fade In and Out',{volume:[-60,0,0,-60]},48)
sound('Fast Fade',{volume:[-48,0]},5,'Fast Start')
sound('Cinematic Fade (Audio)',{volume:[-72,-24,-6,0]},60,'Cinematic')
sound('Audio Duck',{volume:[0,-14,-14,0]},24)
sound('Mute Hit',{volume:[0,-90,-90,0]},6)
sound('Reverb In',{wet:[0,55],dry:[100],decay:[70]},24)
sound('Reverb Out',{wet:[55,0],dry:[100],decay:[50]},18)
sound('Reverb Tail',{wet:[15,60,0],dry:[100,25,0],decay:[95]},48)
sound('Low Pass In',{low:[420,18000]},20,'Fast Start')
sound('Low Pass Out',{low:[18000,420]},20,'Fast End')
sound('High Pass In',{high:[3500,30]},16)
sound('High Pass Out',{high:[30,3500]},16)
sound('Muffled Audio',{low:[16000,670,670,16000]},32)
sound('Underwater Audio',{low:[16000,380,16000],wet:[0,42,0],dry:[100],decay:[32]},36)
sound('Bass Impact Accent',{bass:[0,6,0],volume:[0,-6,0]},10,'Impact')

// Normalized event times. Tracks with only endpoints span the complete interval.
function score(group:string,name:string,frames:number,ease:string,times:number[],tracks:Tracks) {
  studio[name]={group,frames,ease,times,tracks}
}
function lens(group:string,name:string,frames:number,curve:string,times:number[],z:number[],motion:Tracks={}){
  score(group,name,frames,curve,times,{z,...motion})
}
const push='Cinematic Zooms',speed='Velocity Zooms',punch='Impact Zooms',roll='Rotational Zooms'
lens(push,'Cinematic Push',54,'Cinematic Smooth',[0,1],[0,23],{x:[0,-46],y:[0,18],turn:[0,-1.4]})
lens(push,'Cinematic Pull',64,'Camera Inertia',[0,1],[35,0],{x:[60,0],turn:[2.3,0]})
lens(push,'Floating Zoom',60,'Smooth',[0,.35,.76,1],[9,17,21,18],{x:[-22,31,9,-12],y:[6,-17,14,4],turn:[0,1,-.6,0]})
lens(push,'Slow Drift',84,'Cinematic Smooth',[0,1],[14,19],{x:[-88,94],y:[-15,24]})
lens(push,'Focus Pull Zoom',32,'Cinematic Smooth',[0,.38,.72,1],[0,6,24,22],{focus:[24,36,0,0]})
lens(speed,'Velocity Zoom In',14,'AMV Velocity',[0,1],[0,96],{radial:[0,27,0]})
lens(speed,'Velocity Zoom Out',15,'Rapid Deceleration',[0,1],[112,0],{radial:[31,0]})
lens(speed,'Exponential Push',22,'Exponential Push',[0,1],[0,145],{x:[0,116],turn:[0,6]})
lens(speed,'Fast Slow Fast',24,'Fast Slow Fast',[0,1],[0,92],{x:[0,-107]})
lens(speed,'Slow Fast Slow',20,'Slow Fast Slow',[0,1],[0,78],{y:[0,75]})
lens(speed,'Speed Ramp Accent',18,'Whip',[0,.16,.68,.89,1],[0,27,31,75,69],{radial:[0,12,0,20,0]})
lens(speed,'Reverse Velocity',16,'AMV Velocity',[0,1],[104,0],{turn:[-13,0],x:[-82,0]})
lens(speed,'Aggressive Zoom',8,'Whip',[0,.18,.75,1],[0,4,129,89],{exposure:[0,0,1.2,0],radial:[0,6,36,0]})
const hit=[0,.14,.34,.56,.76,1]
lens(punch,'Punch Zoom',12,'Soft Impact',hit,[0,4,66,19,27,22],{y:[0,9,-44,11,-3,0],radial:[0,3,21,1,0,0]})
lens(punch,'Impact Zoom',10,'Hard Impact',[0,.2,.4,.7,1],[0,7,88,27,34],{turn:[0,-1,7,-2,0],exposure:[0,0,1.6,0,0]})
lens(punch,'Double Impact',20,'Rapid Deceleration',[0,.12,.38,.51,.65,.84,1],[0,54,18,21,92,37,42],{radial:[0,18,0,0,30,0,0]})
lens(punch,'Elastic Zoom',22,'Smooth Recovery',[0,.21,.39,.56,.72,.86,1],[0,83,24,53,34,43,40])
lens(punch,'Snap Zoom',6,'Hard Impact',[0,.17,.5,1],[0,71,46,51],{blur:[0,42,0,0]})
lens(punch,'Zoom Recovery',26,'Smooth Recovery',[0,.27,.55,1],[104,17,23,0],{turn:[-16,4,-1,0],radial:[26,4,0,0]})
lens(punch,'Zoom with Directional Shake',14,'Hard Impact',hit,[0,74,42,25,23,19],{x:[0,-154,108,-43,15,0],turn:[0,6,-3,1,-.5,0],blur:[0,65,26,14,3,0]})
for(const sign of [1,-1])lens(roll,sign>0?'Clockwise Roll Zoom':'Counterclockwise Roll Zoom',18,'Cinematic Smooth',[0,1],[0,87],{turn:[0,sign*26]})
lens(roll,'Spin In',16,'Whip',[0,.32,.52,.65,.8,1],[0,112,128,114,77,62],{turn:[0,47,87,134,181,180],spin:[0,32,52,41,14,0]})
lens(roll,'Spin Out',19,'Camera Inertia',[0,.2,.36,.56,.78,1],[130,125,124,114,58,0],{turn:[-180,-132,-89,-44,7,0],spin:[0,30,42,31,7,0]})
lens(roll,'Micro Rotation',35,'Smooth',[0,.6,1],[0,15,12],{turn:[0,3.1,1.2],x:[0,34,18]})
lens(roll,'Whip Rotation',11,'Whip',[0,.2,.54,.82,1],[0,18,118,36,0],{turn:[0,-4,49,-8,0],spin:[0,5,60,12,0]})

// Peak displacement, axis, cross-axis spread, roll, cycles, decay and second impulse.
function shake(name:string,frames:number,amp:number,axis:number,spread:number,roll:number,cycles:number,decay:number,echo=0,extra:Tracks={}){
  const drift=decay===0
  const count=Math.min(frames,Math.ceil(cycles*2.6)+3)
  const times=Array.from({length:count+1},(_,i)=>i===0?0:i===count?1:drift?i/count:(1+(i-1)*(frames-1)/(count-1))/frames)
  const zeros=times.map(()=>0)
  score('Camera Shakes',name,frames,drift?'Cinematic Smooth':'Smooth Recovery',times,{x:zeros,y:zeros,turn:zeros,z:zeros,...extra})
  studio[name].shake=[amp,axis,spread,roll,cycles,decay,echo]
}
shake('Smooth Handheld',54,20,25,.67,1.2,1.4,0)
shake('Cinematic Handheld',72,32,-16,.55,1.8,1.85,0)
shake('Micro Shake',24,7,60,.52,.32,5,0)
shake('Soft Impact',15,32,-30,.34,1.4,2.3,4)
shake('Hard Impact',12,121,38,.31,5.7,3.4,5)
shake('Heavy AMV Shake',22,159,-21,.57,8,5,3.7,.34,{exposure:[0,1.2,0]})
shake('Directional Shake',14,103,-34,.06,2,3,4.4,0,{blur:[0,36,0]})
shake('Horizontal Hit',11,132,0,.02,.8,2.5,4)
shake('Vertical Hit',13,86,90,.03,.5,2.7,4.8)
shake('Rotational Shake',18,22,8,.36,12,2.8,3.5)
shake('Zoom Shake',16,74,132,.65,3,3.7,3,0,{radial:[0,15,0]})
shake('Twitch',6,69,4,.17,.6,1.8,7)
shake('Double Twitch',12,72,178,.19,1.1,3.4,8,.48)
shake('Bass Impact',20,100,86,.31,3,1.9,4.6,0,{radial:[0,11,0]})
shake('Earthquake',42,83,73,.75,4.2,7,2,.46)
shake('Controlled Decay',28,94,-55,.39,4,4,5.8)
shake('Camera Recoil',19,112,-77,.12,6,1.3,5)
shake('Glitch Shake',10,113,2,.15,.5,3,6,.38,{wave:[0,18,-8,0],red:[0,30,0]})
shake('Impact Shake',13,96,-32,.4,4.7,3.1,4.2)

const cutTimes=[0,.25,.42,.5,.61,.79,1]
function transition(name:string,tracks:Tracks,frames=12,curve='Whip'){
  score('Cut Transitions',name,frames,curve,cutTimes,tracks)
  studio[name].cut=true
}
transition('Cut Pulse',{z:[0,1,5,11,6,1,0],y:[0,-1,5,-14,7,-2,0],turn:[0,-.1,.3,-1.1,.45,-.12,0],spin:[0,.4,3,15,6,1,0]},14,'Cinematic Smooth')
transition('Directional Whip',{x:[0,18,-145,-380,205,34,0],z:[0,8,37,70,47,14,0],blur:[0,4,76,166,96,12,0]},12,'Fast End')
transition('Smooth Pan',{x:[0,-16,-88,-173,131,35,0],z:[0,6,12,23,19,7,0],blur:[0,0,17,33,14,4,0]},22,'Cinematic Smooth')
transition('Rotation Transition',{turn:[0,-3,17,42,-31,-6,0],z:[0,14,70,112,99,23,0],spin:[0,2,17,48,27,3,0]},16)
transition('Warp Zoom',{z:[0,7,34,88,40,8,0],lens:[0,8,33,90,29,8,0]},14)
transition('Turbulent Impact',{warp:[0,4,36,122,63,19,0],z:[0,7,21,49,30,13,0]},11)
transition('Chromatic Impact',{red:[0,3,29,78,18,4,0],blue:[0,0,9,35,40,5,0],exposure:[0,0,.3,1.2,.1,0,0]},9)
transition('RGB Separation',{red:[0,5,36,70,6,0,0],green:[0,0,4,14,14,4,0],blue:[0,0,3,49,56,8,0]},15)
transition('Twirl',{twirl:[0,-8,64,205,83,14,0],spin:[0,0,13,29,8,0,0]},17)
transition('Flash Zoom',{z:[0,8,52,108,54,9,0],white:[0,0,25,100,36,0,0]},10)
transition('Exposure Burst',{exposure:[0,-.35,.7,3.4,1.2,.3,0]},8)
transition('Cinematic Dissolve',{fade:[0,8,58,100,67,14,0]},26,'Cinematic Smooth')
transition('Glitch Cut',{wave:[0,7,-22,44,-11,8,0],red:[0,3,0,52,22,0,0],exposure:[0,-.4,1,-1,1.4,0,0]},9,'Linear')
transition('Twitch Transition',{x:[0,8,-62,162,-86,21,0],z:[0,2,13,24,17,5,0],green:[0,0,13,39,4,0,0]},10,'Linear')
transition('Displacement Cut',{warp:[0,8,43,157,38,5,0],blur:[0,2,21,68,22,4,0]})
transition('Motion Smear',{x:[0,-12,39,188,-93,6,0],z:[0,4,12,28,13,3,0],blur:[0,12,88,210,120,26,0]},14)
transition('Radial Blur Transition',{z:[0,3,17,52,16,4,0],radial:[0,4,20,54,26,7,0]},15)
for(const name of ['Stretch','Squeeze','Glow Burst','Dark Flash','White Flash','Lens Distortion','Optics Compensation','Whip Pan'])studio[name].cut=true
function title(group:string,name:string,frames:number,curve:string,motion:Tracks,words=false,times?:number[]){
  const longest=Math.max(2,...Object.values(motion).map(a=>a.length))
  const opacity=Array.from({length:longest},(_,i)=>i?100:0)
  score(group+' Typography',name,frames,curve,times||opacity.map((_,i)=>i/(longest-1)),{opacity,...motion})
  studio[name].typography=true
  studio[name].words=words
}
const gentle='Cinematic Smooth',quick='Rapid Deceleration',recover='Smooth Recovery'
title('Film','Cinematic Word Reveal',28,gentle,{rise:[18,3,0],tracking:[25,5,0],soft:[12,2,0],opacity:[0,88,100]},true,[0,.56,1])
title('Action','Beat Scale',11,recover,{size:[132,97,100],tracking:[-12,2,0],soft:[6,0,0]},true,[0,.47,1])
title('Smooth','Smooth Fade Up',20,gentle,{rise:[38,0]})
title('Smooth','Smooth Fade Down',21,gentle,{rise:[-44,0]})
title('Smooth','Character Drift',27,'Camera Inertia',{slide:[-36,0],rise:[17,0],angle:[-6,0]})
title('Smooth','Blur Reveal',18,gentle,{soft:[36,0],size:[108,100]})
title('Smooth','Tracking Reveal',25,'Smooth',{tracking:[78,0],soft:[9,0]})
title('Smooth','Soft Scale',24,gentle,{size:[72,100]})
title('Smooth','Gentle Word Rise',26,recover,{rise:[29,0],soft:[8,0]},true)
title('Smooth','Mask Reveal',18,'Fast Start',{rise:[110,0]})
title('Action','Impact Typography',12,'Hard Impact',{size:[210,87,105,100],soft:[22,2,0,0],angle:[-9,3,-1,0]},true,[0,.31,.62,1])
title('Action','Velocity Text',13,'Whip',{slide:[-260,18,0],wide:[171,89,100],soft:[29,3,0]},true,[0,.68,1])
title('Action','Character Punch',14,quick,{size:[36,148,89,100],rise:[34,-17,3,0]})
title('Action','Glitch Reveal',10,'Linear',{scramble:[11,-7,4,0,2,0],slide:[45,-24,33,-9,7,0],opacity:[0,100,38,92,62,100]})
title('Action','RGB Text Impact',14,quick,{size:[180,92,100],red:[0,44,0],blue:[0,18,0]},true)
title('Action','Micro Shake Text',12,'Soft Impact',{slide:[-19,12,-7,4,-2,0],angle:[6,-4,2,-1,0,0]})
title('Action','Stretch Reveal',11,'Whip',{wide:[248,76,100],tracking:[-42,18,0]})
title('Action','Distortion Reveal',16,recover,{wide:[20,157,87,100],angle:[-29,8,-3,0],tracking:[58,-15,8,0]})
title('Action','Flicker Entrance',12,'Linear',{opacity:[0,92,14,100,40,79,100],soft:[16,1,9,0,4,2,0]},true)
title('Action','Flash Typography',9,'Hard Impact',{size:[152,94,100],soft:[33,4,0],opacity:[0,100,100]},true,[0,.23,1])
title('Kinetic','Word-by-Word Pop',16,quick,{size:[42,128,91,103,100]},true,[0,.28,.55,.78,1])
title('Kinetic','Elastic Character Bounce',22,recover,{rise:[78,-29,15,-6,2,0],size:[48,128,87,106,98,100]},false,[0,.23,.46,.67,.85,1])
title('Kinetic','Cascade',25,gentle,{rise:[-126,14,0],angle:[18,-7,0]})
title('Kinetic','Character Rotation',17,'Soft Impact',{angle:[109,-16,5,0],rise:[48,-7,2,0]})
title('Kinetic','Staggered Scale',18,'Snappy',{size:[18,121,100]})
title('Kinetic','Alternating Direction',19,gentle,{slide:[82,-8,0],angle:[12,-2,0]})
title('Kinetic','Wave Reveal',26,'Smooth',{rise:[48,-28,9,-4,0]})
title('Kinetic','Rolling Characters',21,'Fast Start',{angle:[-164,12,0],slide:[-57,4,0]})
title('Kinetic','Overshoot Entrance',18,'Camera Inertia',{slide:[-146,29,-5,0],size:[80,105,97,100]},true)
title('Kinetic','Dynamic Tracking',23,'Whip',{tracking:[-63,74,-16,0],soft:[12,0,0,0]})
title('Film','Slow Tracking Expansion',54,gentle,{tracking:[-39,0],opacity:[0,100]},true)
title('Film','Cinematic Blur',40,gentle,{soft:[58,0],tracking:[43,0],size:[116,100]})
title('Film','Progressive Reveal',39,'Cinematic',{slide:[-12,0],soft:[18,0]})
title('Film','Elegant Fade',44,gentle,{opacity:[0,26,100]},true)
title('Film','Minimal Subtitle',21,'Smooth',{rise:[12,0]},true)
title('Film','Film Title',60,'Camera Inertia',{tracking:[95,0],rise:[16,0],size:[91,100]})
title('Film','Dramatic Letter Reveal',36,'Whip',{angle:[-33,0],rise:[80,0],soft:[31,0]})
title('Film','Soft Focus',42,'Cinematic',{soft:[24,11,0],size:[102,101,100]},true)
title('Caption','Pop Caption',10,'Snappy',{size:[55,124,100]},true)
title('Caption','Bounce Caption',15,quick,{rise:[47,-13,5,0],size:[70,114,96,100]},true)
title('Caption','Active Word Emphasis',20,gentle,{size:[86,134,100],rise:[0,-9,0]},true)
title('Caption','Smooth Word Reveal',18,gentle,{slide:[24,0],soft:[7,0]},true)
title('Caption','Highlight Reveal',17,quick,{tracking:[-23,4,0],size:[83,113,100]},true)
title('Caption','Beat-Synced Words',32,quick,{size:[38,119,100],rise:[25,-7,0]},true)
for(const [name,values] of Object.entries({
  'Ultraviolet Hit':{invert:91,contrast:35,glow:1.25},
  'Ember Hit':{poster:5,sharp:24,contrast:26},
  'Ice Negative Hit':{invert:100,blue:12,glow:.7},
  'Signal Tear Hit':{wave:19,lines:17,red:16,contrast:30},
  'RGB Impact Hit':{red:56,blue:23,exposure:1.2},'Hard Glitch':{wave:68,green:34,contrast:56},
  'Radial Blur Impact':{radial:42,z:16},'Exposure Burst Hit':{exposure:2.2,sharp:31},
  'White Hit':{white:84,glow:2},'Dark Hit':{black:79,contrast:43},'Glow Hit':{glow:4,exposure:.6},
  'Displacement Hit':{warp:123,z:24},'Twitch Hit':{x:89,z:22,blur:48},
  'Distortion Hit':{lens:67,z:29},'Chromatic Hit':{red:35,blue:51,contrast:28}
}))add('One Framers',name,Object.fromEntries(Object.entries(values).map(([k,v])=>[k,[v]])),1)
studio['Ultraviolet Hit'].tint=[[.022,.006,.17,1],[.92,.13,1,1]]
studio['Ember Hit'].tint=[[.08,.012,.025,1],[1,.55,.19,1]]
studio['Ice Negative Hit'].tint=[[.008,.04,.16,1],[.54,1,.99,1]]
studio['Signal Tear Hit'].tint=[[.04,.01,.08,1],[1,.19,.36,1]]

// Shared with ES3. Match rates at interior keys of a monotone run.
// Preserve authored ends, direction changes, linear cuts and custom handles.
export function segmentCurve(c:Curve,v:number[],times:number[],i:number):Curve{
  var h=times[i]-times[i-1], d=v[i]-v[i-1]
  if(!d || !h || (c[0]===0 && c[2]===1))return c
  var x=c[0],y=c[1],u=c[2],w=c[3],a,b
  if(times[i-1]>=.5){
    x=1-c[2];y=1-c[3];u=1-c[0];w=1-c[1]
  }
  if(i>1){
    a=(v[i-1]-v[i-2])/(times[i-1]-times[i-2])
    if(a*d>0){x=1/3;y=x*2*a/(a+d/h)}
    else y=0
  }
  if(i+1<v.length){
    b=(v[i+1]-v[i])/(times[i+1]-times[i])
    if(b*d>0){u=2/3;w=1-(1-u)*2*b/(b+d/h)}
    else w=1
  }
  return [x,y,u,w]
}
export function sample(values:number[],t:number,c:Curve,times?:number[],flow=false){
  if(times && times.length===values.length && values.length>1){
    let i=1
    while(i<times.length-1 && t>times[i])i++
    return values[i-1]+(values[i]-values[i-1])*ease((t-times[i-1])/(times[i]-times[i-1]),'Custom',flow?segmentCurve(c,values,times,i):c)
  }
  const f=t*(values.length-1),i=Math.floor(f)
  return values[i]+(values[Math.ceil(f)]-values[i])*ease(f-i,'Custom',c)
}
// Extend each shot across the seam for slope calculation. Only its visible half is keyed.
export function cutTrack(values:number[],key:string,incoming:boolean){
  if((key!=='x' && key!=='turn') || values.length!==7)return values
  var next=values.slice(0),offset=2*values[3]
  for(var i=0;i<7;i++){
    if(incoming && i<=3)next[i]-=offset
    if(!incoming && i>3)next[i]+=offset
  }
  return next
}
export function defaults(name:string) {
  const r=studio[name]
  return {seed:73, frequency:r.shake?.[4]??3, decay:r.shake?.[5]??3, edge:true,
    axis:r.shake?.[1]??0, roll:r.shake?.[3]??0, stagger:r.words ? .52 : .42,
    grouping:r.words?'Words':'Characters',softness:100,bounce:1,frames:r.frames,curve:curves[r.ease],gain:1,direction:1,rotation:0,blur:1,motionBlur:false,reverse:name==='Smooth Tracking Exit',
    tracks:Object.fromEntries(Object.entries(r.tracks).map(([k,v])=>[k,v.slice()])) as Tracks}
}
export type Options=ReturnType<typeof defaults>
// Keep old arrays on disk. Migrate matching channels and retain timing and controls.
export function legacyOptions(name:string,o:Options){
  if(!Object.hasOwn(studio,name)||!o?.tracks||o.seed!==undefined)return
  const tracks=defaults(name).tracks
  for(const k of Object.keys(tracks))if(o.tracks[k]?.length===tracks[k].length)tracks[k]=o.tracks[k]
  const next={...o,tracks}
  if(validOptions(name,next))return next
}
export function validOptions(name:string,o:Options){
  const r=studio[name]
  return Object.hasOwn(studio,name) && o &&
    (o.seed===undefined || (Number.isInteger(o.seed) && o.seed>=0 && o.seed<=65535 &&
      o.frequency>=.25 && o.frequency<=10 && o.decay>=0 && o.decay<=12 && Math.abs(o.axis)<=180 &&
      o.roll>=0 && o.roll<=30 && o.stagger>=0 && o.stagger<=.9 && o.softness>=0 && o.softness<=100 && o.bounce>=0 && o.bounce<=2 &&
      [o.frequency,o.decay,o.axis,o.roll,o.stagger,o.softness,o.bounce].every(Number.isFinite)
      && ['Characters','Words','Lines','Layer'].includes(o.grouping) && typeof o.edge==='boolean')) && Number.isInteger(o.frames) && o.frames>=1 && o.frames<=600 &&
    (r.frames!==1 || o.frames<=(r.group==='One Framers'?3:1)) && [1,-1].includes(o.direction) && typeof o.reverse==='boolean' &&
    typeof o.motionBlur==='boolean' && [o.gain,o.rotation,o.blur].every(Number.isFinite) &&
    o.gain>=.1 && o.gain<=2 && Math.abs(o.rotation)<=360 && o.blur>=0 && o.blur<=3 &&
    Array.isArray(o.curve) && o.curve.length===4 && o.curve.every((n,i)=>Number.isFinite(n) && n>=(i%2?-1:0) && n<=(i%2?2:1)) &&
    o.tracks && Object.keys(o.tracks).length===Object.keys(r.tracks).length &&
    Object.entries(r.tracks).every(([k,v])=>Array.isArray(o.tracks[k]) && o.tracks[k].length===v.length &&
      o.tracks[k].every(n=>Number.isFinite(n) && Math.abs(n)<=20000))
}
export function channels(o:Options,name='',aspect=16/9){
  const recipe=studio[name]
  const input={...o.tracks}
  if(recipe?.shake){
    const [amp,,spread,,,,echo]=recipe.shake
    // Expand accents at playback so previously saved control arrays stay editable.
    for(const key of Object.keys(input)){
      const accent=input[key]
      if(accent.length<recipe.times!.length)
        input[key]=recipe.times!.map((_,i)=>accent[Math.min(i,accent.length-1)])
    }
    const axis=o.axis*Math.PI/180
    let seed=o.seed
    const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5)
    const x:number[]=[],y:number[]=[],turn:number[]=[],z:number[]=[]
    for(const t of recipe.times!){
      const phase=2*Math.PI*o.frequency*(t-recipe.times![1])
      const tail=Math.max(0,1-t)
      const power=o.decay===0 ? Math.sin(Math.PI*t) : Math.exp(-o.decay*t)+
        (echo && t>=echo ? .82*Math.exp(-o.decay*(t-echo)):0)
      const envelope=t===0 || t===1 ? 0 : amp*power*Math.min(1,tail*4)
      const u=envelope*(Math.cos(phase)+.28*noise()),v=envelope*spread*(Math.sin(phase*.74+.6)+.52*noise())
      x.push(u*Math.cos(axis)-v*Math.sin(axis))
      y.push(u*Math.sin(axis)+v*Math.cos(axis))
      turn.push(o.roll*envelope/amp*Math.cos(.83*phase-.5))
      z.push(envelope*(name==='Zoom Shake' ? .72 : .12))
    }
    Object.assign(input,{x,y,turn,z})
  }
  if(recipe?.typography){
    for(const key of ['rise','slide','angle','size','wide','tracking']){
      const base=key==='size'||key==='wide'?100:0
      if(input[key])input[key]=input[key].map((n,i)=>i?base+(n-base)*o.bounce:n)
    }
  }
  const result:Tracks={}
  for(const [key,values] of Object.entries(input)){
    const amount=/^(focus|shutter|blur|bccBlur|spin|radial|soft|softness)$/.test(key)?o.blur:1
    const sign=/^(x|y|shift|turn|rotate|angle|slide|rise|twirl)$/.test(key)?o.direction:1
    const base=/^(size|wide)$/.test(key)?100:0
    const gain=/^(dots|colorDots|rings|radius|frequency|toZ|redWarp|blueWarp|length|width|dry|decay|low|high|poster|mosaic|stretch|opacity)$/.test(key)?1:o.gain
    const track=values.map(v=>base+(v-base)*gain*amount*sign)
    if(/^(tone|volume|white|black|contrast|wet|invert|bccGlow)$/.test(key))
      for(let i=0;i<track.length;i++)track[i]=Math.max(key==='volume'?-96:key==='contrast'?-100:0,Math.min(key==='volume'?0:100,track[i]))
    result[key]=o.reverse?track.reverse():track
  }
  if(o.edge && result.z && !recipe?.typography && (result.turn || result.x || result.y)){
    const ratio=Math.max(aspect,1/aspect)
    result.z=result.z.map((z,i)=>{
      const t=i/Math.max(1,result.z.length-1)
      const value=(k:string)=>result[k] ? sample(result[k],t,curves.Linear) : 0
      const a=Math.abs(value('turn'))*Math.PI/180
      const pad=2*Math.hypot(value('x'),value('y'))/1080
      return Math.max(z,100*(Math.abs(Math.cos(a))+ratio*Math.abs(Math.sin(a))+pad-1))
    })
  }
  return result
}
export function studioPacket(name:string,o:Options,anchor:string,aspect=16/9){
  const tracks=channels(o,name,aspect)
  return [name,placement.indexOf(anchor),o.frames,+o.reverse,o.rotation,o.blur,+o.motionBlur,...o.curve,
    ...(studio[name].shake ? [o.axis] : []),
    ...(studio[name].typography ? [['Characters','Words','Lines','Layer'].indexOf(o.grouping),o.stagger,o.softness] : []),
    ...Object.keys(studio[name].tracks).map(k=>k+'='+tracks[k].map(v=>Math.round(v*1e6)/1e6).join(','))].join('|')
}
