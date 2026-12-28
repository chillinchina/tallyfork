import { normalizeTextFont, withTextFonts } from './text-fonts.js';
const freeze = value => { if(value && typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value; };
export const defaults=freeze({text:'Every table holds a story.\nSome arrive on handwritten cards.\nOthers are remembered by heart.',font:'serif',fontSize:54,fontWeight:400,lineHeight:1.3,tracking:0,alignment:'start',tag:'p',ink:'#f7eccb',mode:'both',origin:'center',duration:1050,stagger:95,delay:120,easing:'ease-out',intensity:1});
export function normalize(value={}){
 const v=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
 const number=(key,min,max)=>{const x=v[key],n=typeof x==='number'||typeof x==='string'&&x.trim()?Number(x):NaN;return Math.max(min,Math.min(max,Number.isFinite(n)?n:defaults[key]));};
 const choice=(key,values)=>values.includes(v[key])?v[key]:defaults[key];
 return {text:typeof v.text==='string'?v.text:defaults.text,font:normalizeTextFont(value?.font, choice('font',['serif','sans','mono','inherit'])),fontSize:number('fontSize',16,120),fontWeight:Math.round(number('fontWeight',100,900)/100)*100,lineHeight:number('lineHeight',1,2),tracking:number('tracking',-.03,.1),alignment:choice('alignment',['start','center','end']),tag:choice('tag',['p','span','div','section','h1','h2','h3','h4','h5','h6']),ink:typeof v.ink==='string'&&/^#[\da-f]{6}$/i.test(v.ink)?v.ink.toLowerCase():defaults.ink,mode:choice('mode',['entrance','interaction','both']),origin:choice('origin',['start','center','end','random']),duration:number('duration',200,2400),stagger:number('stagger',0,200),delay:number('delay',0,1000),easing:choice('easing',['linear','ease-out','ease-in-out']),intensity:number('intensity',0,1)};
}
const range=(key,label,min,max,step,unit='')=>({key,label,type:'range',min,max,step,unit,numberInput:true});
const select=(key,label,values)=>({key,label,type:'select',options:values.map(value=>({value,label:String(value)}))});
export const configurationContract=freeze(withTextFonts({schemaVersion:1,templateId:'wordmorrow',title:'Wordmorrow',defaults,normalize,toRuntimeOptions:normalize,groups:([
 {id:'lettering',title:'Lettering',level:'simple',fields:[{key:'text',label:'Text',type:'textarea',hint:'Original spaces and newlines remain. Long or shaping-sensitive text uses one native block.'},select('font','Font family',['serif','sans','mono','inherit']),range('fontSize','Type size',16,120,1,'px'),select('fontWeight','Weight',[100,200,300,400,500,600,700,800,900]),range('lineHeight','Line height',1,2,.05),range('tracking','Tracking',-.03,.1,.005,'em'),select('alignment','Alignment',['start','center','end']),select('tag','Semantic tag',['p','span','div','section','h1','h2','h3','h4','h5','h6']),{key:'ink',label:'Ink',type:'color'}]},
 {id:'emergence',title:'Emergence',level:'simple',fields:[select('mode','Behavior mode',['entrance','interaction','both']),select('origin','Reveal origin',['start','center','end','random']),range('duration','Unit duration',200,2400,10,'ms'),range('stagger','Word stagger',0,200,5,'ms'),range('delay','Entrance delay',0,1000,10,'ms'),select('easing','Easing',['linear','ease-out','ease-in-out']),range('intensity','Emergence intensity',0,1,.05)]}
]).map(group => ({ ...group, fields: group.fields.map(field =>
    ["fontSize","lineHeight","tracking","alignment"].includes(field.key) ? { ...field, editorCategory: 'layout' } : field) })),presets:[
  {
    "id": "soft-center",
    "label": "Soft center",
    "values": {
      "origin": "center",
      "duration": 1050,
      "stagger": 95,
      "delay": 120,
      "easing": "ease-out",
      "intensity": 1
    },
    "description": "Changes motion only; preserves your copy, typography, colors and cursor appearance."
  },
  {
    "id": "from-start",
    "label": "From the start",
    "values": {
      "origin": "start",
      "duration": 700,
      "stagger": 65,
      "delay": 0,
      "easing": "ease-out",
      "intensity": 1
    },
    "description": "Changes motion only; preserves your copy, typography, colors and cursor appearance."
  },
  {
    "id": "from-end",
    "label": "From the end",
    "values": {
      "origin": "end",
      "duration": 900,
      "stagger": 80,
      "delay": 0,
      "easing": "ease-in-out",
      "intensity": 1
    },
    "description": "Changes motion only; preserves your copy, typography, colors and cursor appearance."
  },
  {
    "id": "scattered",
    "label": "Scattered words",
    "values": {
      "origin": "random",
      "duration": 1100,
      "stagger": 110,
      "delay": 100,
      "easing": "ease-out",
      "intensity": 1
    },
    "description": "Changes motion only; preserves your copy, typography, colors and cursor appearance."
  },
  {
    "id": "slow-read",
    "label": "Slow reading",
    "values": {
      "origin": "start",
      "duration": 1800,
      "stagger": 150,
      "delay": 180,
      "easing": "ease-in-out",
      "intensity": 0.65
    },
    "description": "Changes motion only; preserves your copy, typography, colors and cursor appearance."
  }
],presetPreservedFields:['text'],actions:[{id:'randomize',label:'Randomize style',presetAction:'random'},{id:'replay',label:'Replay'},{id:'pause',label:'Pause'},{id:'play',label:'Play'},{id:'reset',label:'Reset motion'}]}));
