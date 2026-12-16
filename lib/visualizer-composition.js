import {tubeLine} from "./visualizer-editions.js";
import { musicLine } from "./visualizer-music.mjs";
import {fitArtworkText} from "./fit-artwork-text.mjs";
import { compositions, titleFaces, currentTitleFace, titleFontEpoch } from "./visualizer-titles.mjs";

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
  const face=titleFaces[currentTitleFace(config.font)] ?? titleFaces.bricolage;
  const key=[titleFontEpoch(),config.font,config.style,config.showTitle,config.title,config.subtitle,size,measure].join("\u0001");
  const old=layouts.get(ctx);
  if (old?.key===key) return old;
  let title= config.showTitle===false ? "" : String(config.title||"").trim();
  if(config.style==="flyer") title=title.toLocaleUpperCase();
  const credit=config.showTitle===false ? "" : config.subtitle;
  const fontAt=px=>(face.italic?"italic ":"")+face.weight+" "+px+'px "'+face.family+'", '+(face.italic?"serif":"sans-serif");
  const head=fitArtworkText(ctx,title,measure*.98,size,fontAt,2);
  const sub=fitArtworkText(ctx,credit,measure*.98,Math.min(size*.43,head.size*.70),fontAt,2);
  const result={key,lines:head.lines,credits:sub.lines,px:head.size,creditSize:sub.size,
    titleFont:head.font,subFont:sub.font,fontAt};
  layouts.set(ctx,result);
  return result;
}

// The clip editor pairs each face with a title treatment. Saved studio recipes
// keep the original positions even when the same style name is used.
const clipTitles = {
  soapfilm: [.78,.30,"right",.55,.052,"swell"],
  dyefront: [.12,.26,"left",.56,0,"wick"],
  ribbon: [.16,.54,"left",.60,-.104,"swell"],
  phosphor: [.79,.62,"right",.58,0,"echo"],
  filings: [.45,.25,"center",.60,0,"orbit"],
  slitscan: [.79,.33,"right",.45,0,"slide"],
};

export function drawIntegratedTitle(ctx, config, box, frame, width, height, elapsed) {
  const [ax,ay,align,ratio,tilt,motion]= (config.film ? clipTitles[config.style] : null) ?? compositions[config.style] ?? compositions.orbit;
  const portrait=height>width*1.2, unit=frame.unit;
  const left=width*(portrait ? .09 : .075), right=width*(portrait ? .79 : .91);
  const top=height*(portrait ? .15 : .135), bottom=height*(portrait ? .72 : .84);
  const widePress=motion==="press" && box.width>box.height*1.3;
  const measure=Math.min(box.width*(widePress ? .43 : ratio),right-left-unit*.03);
  const coverFont={press:.161,tube:.175,disc:.119}[motion];
  const {lines,credits,px,creditSize,titleFont,subFont,fontAt}=typeset(ctx,config,unit*(coverFont || (portrait ? .096 : .084)),measure);
  const meta=musicLine(config.musicInfo);
  if (!lines.length && !credits.length && !meta) return;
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
  if(config.film) dy-=frame.attack*.018*k;
  const firstOffset=align==="left"?0:align==="right"?measure:measure/2;
  const baselineStep=px*1.03, creditGap=px*.21+creditSize;
  const bodyTop=lines.length?px*.90:credits.length?creditSize*.90:0;
  const creditStart=lines.length?(lines.length-1)*baselineStep+creditGap:0;
  const metaSize=unit*.033, metaY=(lines.length||credits.length)?-bodyTop-unit*.019:0;
  const above=meta?-metaY+metaSize:bodyTop;
  const below=credits.length?creditStart+(credits.length-1)*creditSize*1.14+creditSize*.28:
    lines.length?(lines.length-1)*baselineStep+px*.22:metaSize*.25;
  const slant=Math.abs(tilt)*measure;
  const limit=motion==="press" && !widePress ? Math.min(bottom,box.y+box.height*.408):bottom;
  const scale=Math.min(1,(limit-top)/Math.max(1,above+below+2*slant));
  const x=clamp(box.x+box.width*(ax+dx),left+firstOffset,right-measure+firstOffset);
  const y=clamp(box.y+box.height*((widePress ? .40 : ay)+dy)+unit*.022*(1-eased),
    top+(above+slant)*scale,limit-(below+slant)*scale);
  const isPaper=motion==="wick" || config.style==="filings", scrim=cachedLight(ctx,isPaper?paper:dark);
  ctx.save(); ctx.translate(x,y);
  ctx.transform(Math.cos(tilt),Math.sin(tilt),-Math.sin(tilt),Math.cos(tilt),0,0);
  if(scale<1)ctx.scale(scale,scale);
  const x0=-firstOffset;
  if (scrim && !["press","tube"].includes(motion)) {
    ctx.globalAlpha=isPaper ? .60 : ["bars","orbit","ribbon","phosphor"].includes(config.style) ? .34 : .72;
    ctx.drawImage(scrim,x0-measure*.40,-above-unit*.12,measure*1.80,above+below+unit*.25);
  }
  ctx.textAlign=align; ctx.textBaseline="alphabetic"; ctx.font=titleFont;
  ctx.globalAlpha=config.film ? .84+.16*eased : .18+.82*eased;
  if(config.film){
    ctx.shadowColor=isPaper?"#bd542b45":"#ffc88399";
    ctx.shadowBlur=unit*(.012+.025*frame.attack);
  }
  const ink=motion==="tube" ? (config.palette==="sage" ? "#92ffcf" : frame.palette.ink) : isPaper?dark:paper;
  if (meta) {
    ctx.font=fontAt(metaSize);
    ctx.fillStyle=ink; ctx.fillText(meta,0,metaY,measure);
    ctx.font=titleFont;
  }
  for (let i=0;i<lines.length;i++) {
    const by=i*baselineStep;
    if (motion==="echo") {
      ctx.fillStyle=frame.palette.secondary;
      ctx.fillText(lines[i],-unit*(.004+.009*mid),by+unit*.004,measure);
    }
    ctx.fillStyle=ink;
    if (motion==="tube") tubeLine(ctx,lines[i],0,by,px,titleFont,align,ink,frame,measure);
    else ctx.fillText(lines[i],0,by,measure);
  }
  if (credits.length) {
    ctx.font=subFont; ctx.fillStyle=ink;
    ctx.globalAlpha*=.87;
    credits.forEach((line,i)=>ctx.fillText(line,0,creditStart+i*creditSize*1.14,measure));
  }
  ctx.restore();
}
