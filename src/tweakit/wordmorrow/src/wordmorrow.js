import { textFontStacks } from './text-fonts.js';
import {defaults,normalize} from './configuration.js';
const fonts={ ...textFontStacks, serif:'Georgia, "Times New Roman", serif',sans:'Arial, Helvetica, sans-serif',mono:'"Courier New", monospace',inherit:'inherit'};
const ease=(p,name)=>name==='linear'?p:name==='ease-in-out'?p*p*(3-2*p):1-(1-p)**3;
// Only isolated Latin words are eligible. All other scripts keep a native block.
function split(text){
 if(text.length>12000)return {reason:'long-text',parts:null};
 if(!globalThis.Intl?.Segmenter)return {reason:'segmenter-unavailable',parts:null};
 if(/[^\p{Script=Latin}\p{Number}\p{Punctuation}\p{Separator}\p{Mark}\s]/u.test(text)||/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u00a0\u202f]/u.test(text))return {reason:'native-shaping',parts:null};
 const parts=text.split(/(\s+)/u),words=parts.filter(s=>s&&!/^\s+$/u.test(s));
 if(words.length>160||words.some(s=>s.length>40))return {reason:'long-text',parts:null};
 return {reason:null,parts};
}
export function mountWordmorrow(host,options={}){
 if(!host?.ownerDocument)throw new TypeError('Wordmorrow needs a DOM host.');
 const doc=host.ownerDocument,win=doc.defaultView,original=[...host.childNodes],events=new AbortController(),media=win.matchMedia('(prefers-reduced-motion: reduce)');
 let config=normalize(options),destroyed=false,paused=false,frame=0,last=null,elapsed=0,units=[],text,reason=null,ready=false,selectionStart=null;
 const root=doc.createElement('div');root.className='wordmorrow';root.setAttribute('role','group');root.setAttribute('aria-label','Text emergence');host.replaceChildren(root);
 function cancel(){if(frame)win.cancelAnimationFrame(frame);frame=0;last=null;}
 function styleUnit(unit){const p=unit.progress,k=(1-ease(p,config.easing))*config.intensity;unit.node.style.transform=k?`scale(${1-.42*k})`:'';unit.node.style.opacity=k?String(1-.9*k):'';unit.node.style.filter=k?`blur(${14*k}px)`:'';}
 function paint(){units.forEach(styleUnit);}
 function settle(){cancel();units.forEach(u=>{u.progress=1;u.active=false;});paint();}
 function tick(now){frame=0;if(destroyed||paused||media.matches)return;const dt=last===null?0:Math.max(0,now-last);last=now;elapsed+=dt;let active=false;for(const u of units){if(u.active){u.time+=dt;u.progress=Math.max(0,Math.min(1,(u.time-u.delay)/u.duration));u.active=u.progress<1;styleUnit(u);active||=u.active;}}if(active)frame=win.requestAnimationFrame(tick);else last=null;}
 function schedule(){if(!frame&&!destroyed&&!paused&&!media.matches&&units.some(u=>u.active))frame=win.requestAnimationFrame(tick);}
 function launch(selected=units,entrance=false){
  if(destroyed||media.matches||config.intensity===0){settle();return;}
  // Repeated direct activation while emerging is ignored; deliberate replay replaces the timeline.
  let ordered=[...selected];if(config.origin==='end')ordered.reverse();else if(config.origin==='center'){const mid=(ordered.length-1)/2;ordered.sort((a,b)=>Math.abs(selected.indexOf(a)-mid)-Math.abs(selected.indexOf(b)-mid));}else if(config.origin==='random'){let seed=17;for(let i=ordered.length-1;i>0;i--){seed=(seed*1664525+1013904223)>>>0;const j=seed%(i+1);[ordered[i],ordered[j]]=[ordered[j],ordered[i]];}}
  const delay=entrance?config.delay:0,stagger=Math.min(config.stagger,Math.max(0,(6000-delay-config.duration)/Math.max(1,ordered.length-1)));
  ordered.forEach((u,i)=>{u.time=0;u.delay=Math.min(6000-config.duration,delay+i*stagger);u.duration=config.duration;u.progress=0;u.active=true;styleUnit(u);});elapsed=0;last=null;schedule();
 }
 function fit(){
  if(destroyed||!text)return;
  // Measure layout, never transformed ink. No animation state or DOM replacement on resize/fonts.
  const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
  // Center the paragraph's intrinsic column, retaining its configured line alignment.
  const reserve=8;let size=config.fontSize;root.style.setProperty('--wm-size',size+'px');text.style.width='fit-content';text.style.maxWidth=Math.max(1,w-reserve*2)+'px';
  for(let i=0;i<8;i++){const width=text.scrollWidth,height=text.offsetHeight;if(width<=w-reserve*2&&height<=h-reserve*2)break;size*=Math.min((w-reserve*2)/Math.max(1,width),(h-reserve*2)/Math.max(1,height),.95);root.style.setProperty('--wm-size',Math.max(1,size)+'px');}
 }
 function applyStyles(){for(const[k,v]of Object.entries({ink:config.ink,font:fonts[config.font],weight:config.fontWeight,leading:config.lineHeight,tracking:config.tracking+'em',align:config.alignment}))root.style.setProperty('--wm-'+k,v);root.tabIndex=config.mode==='entrance'?-1:0;root.setAttribute('aria-description',config.mode==='entrance'?'': 'Press Enter or Space to replay the text emergence. Selecting text does not replay it.');}
 function build(){cancel();const result=win.getComputedStyle(host).direction==='rtl'?{reason:'native-shaping',parts:null}:split(config.text);reason=result.reason;text=doc.createElement(config.tag);text.className='wm__text';units=[];
  if(result.parts){for(const part of result.parts){if(!part||/^\s+$/u.test(part)){text.append(doc.createTextNode(part));continue;}const node=doc.createElement('span');node.className='wm__word';node.textContent=part;text.append(node);units.push({node,progress:1,active:false});}}
  else{text.textContent=config.text;if(config.text)units.push({node:text,progress:1,active:false});}
  root.replaceChildren(text);root.dataset.fallback=reason||'none';applyStyles();fit();paint();
 }
 function activate(event){if(config.mode==='entrance'||paused||!win.getSelection()?.isCollapsed)return;if(event.type==='click'){if(selectionStart&&Math.hypot(event.clientX-selectionStart.x,event.clientY-selectionStart.y)>5)return;const unit=units.find(u=>u.node===event.target||u.node.contains(event.target));if(unit&&!unit.active)launch([unit]);}else if((event.key==='Enter'||event.key===' ')&&!event.repeat&&event.target===root){event.preventDefault();if(!units.some(u=>u.active))launch();}}
 root.addEventListener('pointerdown',e=>{selectionStart={x:e.clientX,y:e.clientY};},{signal:events.signal});root.addEventListener('pointercancel',()=>{selectionStart=null;},{signal:events.signal});root.addEventListener('click',activate,{signal:events.signal});root.addEventListener('keydown',activate,{signal:events.signal});
 const observer=new ResizeObserver(fit);observer.observe(host);doc.fonts?.addEventListener('loadingdone',fit,{signal:events.signal});media.addEventListener('change',()=>{if(media.matches)settle();},{signal:events.signal});
 build();if(config.mode!=='interaction')launch(units,true);ready=true;
 const controller={root,ready:Promise.resolve(),async update(value={}){if(destroyed)return;const next=normalize({...config,...value}),rebuild=next.text!==config.text||next.tag!==config.tag;config=next;if(rebuild){build();if(config.mode!=='interaction')launch(units,true);}else{applyStyles();fit();paint();if(config.intensity===0)settle();}return controller.getState();},pause(){paused=true;cancel();},play(){if(destroyed)return;paused=false;schedule();},togglePause(){paused?controller.play():controller.pause();},replay(){cancel();launch();},reset(){cancel();launch(units,true);},getState(){return {...config,ready,destroyed,paused,reducedMotion:media.matches,elapsed,animating:units.some(u=>u.active),fallback:reason,unitCount:units.length,units:units.map(u=>({progress:u.progress,active:u.active,delay:u.delay||0})),effectiveFontSize:parseFloat(root.style.getPropertyValue('--wm-size'))};},destroy(){if(destroyed)return;destroyed=true;cancel();events.abort();observer.disconnect();if(root.parentNode===host)host.replaceChildren(...original);}};
 return controller;
}
export {defaults};
