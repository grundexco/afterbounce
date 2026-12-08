import {tubeLine} from "./visualizer-editions.js";
import { musicLine } from "./visualizer-music.mjs";
import { compositions, titleFaces, titleFontEpoch } from "./visualizer-titles.mjs";

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const layouts = new WeakMap(), lights = new WeakMap();
const dark = "#0a100e", paper = "#fff8e9";
const cachedLight = (ctx, color) => {
  let cache = lights.get(ctx);
  if (!cache) lights.set(ctx, cache = new Map());
  if (cache.has(color)) return cache.get(color);
  const tile = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(128,128) :
    ctx.canvas?.ownerDocument?.createElement("canvas");
  if (!tile) return null;
  tile.width = tile.height = 128;
  const g = tile.getContext("2d");
  if (!g) return null;
  const glow = g.createRadialGradient(64,64,0,64,64,64);
  glow.addColorStop(0,color);
  glow.addColorStop(.53,color+"ad");
  glow.addColorStop(1,color+"00");
  g.fillStyle = glow; g.fillRect(0,0,128,128);
  cache.set(color,tile);
  return tile;
};

// One overscanned drawing of the original art, one small cached light texture.
// The phase comes from the audio envelope in Dynamic mode. No extra render loop.
export function drawMovingArt(ctx, box, frame, style, render) {
  const [ax,ay] = compositions[style] ?? compositions.orbit;
  const {intensity:k, bass, mid, attack, time, palette} = frame;
  const t = time*.48, dx = Math.sin(t+ax*3)-Math.sin(ax*3), dy = Math.cos(t*.8+ay*3)-Math.cos(ay*3);
  const z = k*(.047 + .042*bass + .012*attack);
  const {x,y,width:w,height:h}=box;
  ctx.save();
  ctx.beginPath(); ctx.rect(x,y,w,h); ctx.clip();
  render(ctx,{x:x-w*(z*.5+k*.008*dx),y:y-h*(z*.5+k*.009*dy),width:w*(1+z),height:h*(1+z)},frame);
  const light = cachedLight(ctx,palette.lightDye);
  if (light && k>0) {
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = k*(.14+.14*mid+.07*bass);
    ctx.drawImage(light,x+w*(.55-ax+.15*dx)-w*.47,y+h*(ay-.18+.12*dy)-h*.29,w*1.2,h*.92);
  }
  ctx.restore();
}

function typeset(ctx, config, size, measure) {
  const face=titleFaces[config.font] ?? titleFaces.bricolage;
  const key=[titleFontEpoch(),config.font,config.style,config.showTitle,config.title,config.subtitle,size,measure].join("\u0001");
  const old=layouts.get(ctx);
  if (old?.key===key) return old;
  let title = String(config.showTitle===false ? "" : config.title||"").trim().slice(0,80);
  if (config.style==="flyer") title=title.toLocaleUpperCase();
  const fitWidth=config.style==="flyer" ? measure*1.45 : measure;
  const credit = String(config.showTitle===false ? "" : config.subtitle||"").trim().slice(0,100);
  const family='"'+face.family+'", '+(config.font==="newsreader" ? "serif" : "sans-serif");
  const font = px => (face.italic ? "italic " : "") + face.weight+" "+px+"px "+family;
  const width = str => ctx.measureText(str).width;
  const shorten = (str, force = false, limit=measure) => {
    if (!force && width(str)<=limit) return str;
    const chars=Array.from(str);
    while (chars.length && width(chars.join("")+"…")>limit) chars.pop();
    return chars.join("").trimEnd()+"…";
  };
  let px=size, lines=[];
  for (let i=0;i<=8;i++) {
    px=size*(1-.043*i); ctx.font=font(px);
    lines=[];
    for (const word of title.split(/\s+/).filter(Boolean)) {
      const last=lines.length-1;
      if (last<0 || width(lines[last]+" "+word)>fitWidth) lines.push(word);
      else lines[last]+=" "+word;
    }
    if (lines.length<=2 && lines.every(line=>width(line)<=fitWidth)) break;
  }
  // Short track names are identities, not prose. Balance them across two
  // headline lines before using Canvas' width fitting; never omit a word.
  if (title && title.length<=42 && ["flyer","tube","disc"].includes(config.style)) {
    ctx.font=font(size);
    const words=title.split(/\s+/);
    lines=[title];
    if (words.length>1 && width(title)>fitWidth) {
      let best=Infinity;
      for(let cut=1;cut<words.length;cut++){
        const pair=[words.slice(0,cut).join(" "),words.slice(cut).join(" ")];
        const widest=Math.max(...pair.map(width));
        if(widest<best){best=widest;lines=pair;}
      }
    }
    px=Math.min(size,Math.max(size*.68,size*fitWidth/Math.max(1,...lines.map(width))));
  } else {
    const more=lines.length>2;
    lines=lines.slice(0,2).map((line,i)=>shorten(line,more && i===1,fitWidth));
  }
  const creditSize=size*.43;
  ctx.font=font(creditSize);
  const sub=shorten(credit);
  const result={key,lines,sub,px,creditSize,titleFont:font(px),subFont:font(creditSize)};
  layouts.set(ctx,result);
  return result;
}

export function drawIntegratedTitle(ctx, config, box, frame, width, height, elapsed) {
  const [ax,ay,align,ratio,tilt,motion]=compositions[config.style] ?? compositions.orbit;
  const portrait=height>width*1.2, unit=frame.unit;
  const left=width*(portrait ? .09 : .075), right=width*(portrait ? .79 : .91);
  const top=height*(portrait ? .15 : .135), bottom=height*(portrait ? .72 : .84);
  const widePress=motion==="press" && box.width>box.height*1.3;
  const measure=Math.min(box.width*(widePress ? .43 : ratio),right-left-unit*.03);
  const coverFont={press:.161,tube:.175,disc:.119}[motion];
  const {lines,sub,px,creditSize,titleFont,subFont}=typeset(ctx,config,unit*(coverFont || (portrait ? .096 : .084)),measure);
  const meta=musicLine(config.musicInfo);
  if (!lines.length && !sub && !meta) return;
  const k=frame.intensity, bass=frame.bass*k, mid=frame.mid*k;
  const phase=frame.time*.63;
  const eased=elapsed==null || !k ? 1 : 1-(1-clamp(elapsed/.64,0,1))**3;
  let dx=0,dy=0;
  if (motion==="press") dy=-bass*.006;
  if (motion==="tube") dy=Math.sin(phase)*k*.009;
  if (motion==="disc") {dy=-bass*.009;dx=mid*.008;}
  if (motion==="orbit") { dx=Math.sin(phase)*.009*k; dy=Math.sin(phase*.7)*.007*k; }
  if (motion==="meter") dy=-bass*.023;
  if (motion==="wick") { dy=-bass*.017; dx=mid*.009; }
  if (motion==="slide") dx=Math.sin(phase)*.017*k+mid*.009;
  if (motion==="swell") dy=Math.sin(phase)*.012*k-bass*.019;
  if (motion==="light") dx=bass*.014;
  if (motion==="echo") { dx=mid*.012; dy=-bass*.009; }
  const firstOffset=align==="left"?0:align==="right"?measure:measure/2;
  const baselineStep=px*1.03, creditGap=px*.21+creditSize;
  const bodyTop=lines.length?px*.82:sub?creditSize:0;
  const metaY=(lines.length||sub)?-bodyTop-unit*.018:0;
  const above=meta?-metaY+unit*.033:bodyTop, below=lines.length?(lines.length-1)*baselineStep+(sub?creditGap:px*.19):creditSize*.25;
  const slant=Math.abs(tilt)*measure;
  const x=clamp(box.x+box.width*(ax+dx),left+firstOffset,right-measure+firstOffset);
  const minY=top+above+slant;
  const maxY=motion==="press" && !widePress ? Math.min(bottom,box.y+box.height*.408)-below-slant : bottom-below-slant;
  const y=clamp(box.y+box.height*((widePress ? .40 : ay)+dy)+unit*.022*(1-eased),Math.min(minY,maxY),maxY);
  const isPaper=motion==="wick" || config.style==="filings", scrim=cachedLight(ctx,isPaper?paper:dark);
  ctx.save(); ctx.translate(x,y);
  ctx.transform(Math.cos(tilt),Math.sin(tilt),-Math.sin(tilt),Math.cos(tilt),0,0);
  const x0=-firstOffset;
  if (scrim && !["press","tube"].includes(motion)) {
    ctx.globalAlpha=isPaper ? .60 : ["bars","orbit","ribbon","phosphor"].includes(config.style) ? .34 : .72;
    ctx.drawImage(scrim,x0-measure*.40,-above-unit*.12,measure*1.80,above+below+unit*.25);
  }
  ctx.textAlign=align; ctx.textBaseline="alphabetic"; ctx.font=titleFont;
  ctx.globalAlpha=.18+.82*eased;
  const ink=motion==="tube" ? (config.palette==="sage" ? "#92ffcf" : frame.palette.ink) : isPaper?dark:paper;
  if (meta) {
    ctx.font="600 "+unit*.033+"px system-ui, sans-serif";
    ctx.fillStyle=ink; ctx.fillText(meta,0,metaY,measure);
    ctx.font=titleFont;
  }
  for (let i=0;i<lines.length;i++) {
    const by=i*baselineStep;
    if (motion==="echo") {
      ctx.fillStyle=frame.palette.secondary;
      ctx.fillText(lines[i],-unit*(.004+.009*mid),by+unit*.004);
    }
    ctx.fillStyle=ink;
    if (motion==="tube") tubeLine(ctx,lines[i],0,by,px,titleFont,align,ink,frame,measure);
    else ctx.fillText(lines[i],0,by,measure);
  }
  if (sub) {
    ctx.font=subFont; ctx.fillStyle=ink;
    ctx.globalAlpha*=.87;
    ctx.fillText(sub,0,lines.length?(lines.length-1)*baselineStep+creditGap:0);
  }
  ctx.restore();
}
