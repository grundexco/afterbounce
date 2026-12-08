import {titleFontEpoch} from "./visualizer-titles.mjs";
// Original short-form print, tube and optical-disc studies. Every moving feature
// uses the same analyser/phase as the existing styles; all work is client-side.
const tau=Math.PI*2;
const colors = p => [p.secondary,p.shadowDye,p.accent,p.lightDye,p.ink];
const signal=(a,u)=>(a?.[Math.min(a.length-1,Math.floor(u*a.length))]||0)/255;
function clipped(ctx,box,draw) {
  const {x,y,width:w,height:h}=box;
  ctx.save(); ctx.beginPath(); ctx.rect(x,y,w,h); ctx.clip();
  ctx.translate(x,y); draw(w,h); ctx.restore();
}
function rule(ctx,x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
export function flyerPress(ctx,box,f) {
  clipped(ctx,box,(w,h)=>{
    const p=f.palette, k=f.intensity, low=k*f.bass, t=f.time*.38, u=Math.min(w,h);
    ctx.fillStyle="#16171b";ctx.fillRect(0,0,w,h);
    const wide=w>h*1.3, x=w*(wide ? .55 : .055), y=h*(wide ? .14 : .44), fw=w*(wide ? .40 : .89), fh=h*(wide ? .69 : .41);
    ctx.save();ctx.beginPath();ctx.rect(x,y,fw,fh);ctx.clip();
    // Three ink plates under a moving stack of contours. One path per band,
    // with actual low-to-high FFT bins along the printed horizon.
    const dyes=colors(p);ctx.fillStyle=dyes[3];ctx.fillRect(x,y,fw,fh);
    for(let j=0;j<9;j++){
      const d=j/8;ctx.beginPath();ctx.moveTo(x,y+fh);
      for(let i=0;i<=80;i++){
        const a=i/80, bin=signal(f.frequencyData,.02+.82*a*a);
        const slope=(a-.5)*.22, swell=Math.sin(a*8.2-d*3+t)*.12+Math.sin(a*19+d*4-t*.7)*.041;
        const rough=Math.sin(a*129+d*7)*Math.sin(a*47-d*9)*.012;
        ctx.lineTo(x+a*fw,y+fh*(.10+.68*d+slope+swell+rough-k*bin*.085-low*.075*Math.sin(a*5+d)));
      }
      ctx.lineTo(x+fw,y+fh);ctx.closePath();
      const shade=ctx.createLinearGradient(0,y+fh*d*.78,0,y+fh*(d*.78+.24));
      shade.addColorStop(0,[dyes[2],dyes[1],dyes[3],dyes[2],dyes[1],dyes[0],dyes[0],dyes[1],dyes[0]][j]);
      shade.addColorStop(1,[dyes[3],dyes[2],dyes[2],dyes[1],dyes[0],dyes[1],dyes[0],dyes[0],dyes[1]][j]);
      ctx.fillStyle=shade;ctx.fill();
    }
    ctx.restore();
    const ink="#dedbd0";rule(ctx,x,h*.085,fw,u*.002,ink);rule(ctx,x,h*.415,fw,u*.002,ink);
    // A narrow registration strip is driven by the same waveform as the print.
    const ordinate=h*.383;
    ctx.strokeStyle=ink;ctx.globalAlpha=.64;ctx.lineWidth=Math.max(.6,u*.0018);ctx.beginPath();
    for(let i=0;i<70;i++) {
      const sample=(f.timeData?.[Math.floor(i/70*(f.timeData?.length||1))]??128)/128-1;
      const yy=ordinate+sample*h*.019*k;
      if(i)ctx.lineTo(w*(.57+i*.34/69),yy);else ctx.moveTo(w*.57,yy);
    }
    ctx.stroke();ctx.globalAlpha=1;
    const foot=h*.865;rule(ctx,x,foot,fw,u*.002,ink);
    for(let i=0;i<32;i++){
      const v=signal(f.frequencyData,i/35);
      ctx.globalAlpha=.33+.62*v; rule(ctx,x+i*fw/32,foot+u*.014,fw/32-u*.003,u*(.014+k*v*.055),p.accent);
    }
    ctx.globalAlpha=1;
  });
}
export function tubeType(ctx,box,f){
  clipped(ctx,box,(w,h)=>{
    const p=f.palette,k=f.intensity, u=Math.min(w,h), low=f.bass*k, t=f.time*.29;
    const cx=w*(.48+.045*k*Math.sin(t)),cy=h*(.48+.038*k*Math.cos(t*.72));
    const g=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.max(w,h)*.7);
    g.addColorStop(0,"#24433e");g.addColorStop(.42,"#0a201e");g.addColorStop(.77,"#030c0b");g.addColorStop(1,"#030405");
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    // The line through the idle screen becomes a stack of scope traces on sound.
    ctx.lineWidth=Math.max(.6,u*.0018);ctx.strokeStyle=p.accent;
    for(let j=0;j<6;j++){
      ctx.beginPath();const y=h*(.63+j*.018);
      for(let i=0;i<=88;i++){
        const a=i/88, sig=(f.timeData?.[Math.min((f.timeData?.length||1)-1,Math.floor(a*(f.timeData?.length||1)))]??128)/128-1;
        const py=y+h*(sig*.11*k+Math.sin(a*7+t+j*.15)*(.008+.034*low))*Math.sin(Math.PI*a);
        if(i===0)ctx.moveTo(0,py);else ctx.lineTo(w*a,py);
      }ctx.globalAlpha=.12+.19*(1-j/6);ctx.stroke();
    }ctx.globalAlpha=1;
    // Fixed raster spacing prevents flicker. At most 150 cheap horizontal bands.
    ctx.fillStyle="#02100c"; ctx.globalAlpha=.24;
    for(let i=0;i<150;i++)ctx.fillRect(0,h*i/150,w,Math.max(.5,h/650));
    ctx.globalAlpha=1;
  });
}
export function prismDisc(ctx,box,f){
  clipped(ctx,box,(w,h)=>{
    const p=f.palette,k=f.intensity,t=f.time*.47,u=Math.min(w,h);
    const low=k*f.bass, mid=k*f.mid;
    const field=ctx.createLinearGradient(0,h*.84,w,h*.14);
    field.addColorStop(0,p.shadowDye);field.addColorStop(.29,p.accent);field.addColorStop(.49+.04*mid,p.lightDye);field.addColorStop(.73,p.secondary);field.addColorStop(1,p.shadowDye);
    ctx.fillStyle=field;ctx.fillRect(0,0,w,h);
    const cx=w*.58+u*.028*k*Math.sin(t*.63), cy=h*.40-u*low*.018, r=u*(.485+low*.018);
    ctx.save();ctx.translate(cx,cy);
    ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.clip();
    const a=-.73+k*.38*Math.sin(t)+low*.09;
    const cos=Math.cos(a),sin=Math.sin(a);
    const foil=ctx.createLinearGradient(-r*cos,-r*sin,r*cos,r*sin);
    [[0,p.background],[.14,p.shadowDye],[.30,p.ink],[.37,p.secondary],[.48,p.background],[.53,p.background],[.59,p.accent],[.68,p.lightDye],[.80,p.accent],[.91,p.shadowDye],[1,p.background]].forEach(([at,c])=>foil.addColorStop(at,c));
    ctx.fillStyle=foil;ctx.fillRect(-r,-r,2*r,2*r);
    // Fine grooves and their level-dependent reflections are vector strokes.
    ctx.lineWidth=Math.max(.55,u*.0015);
    for(let j=0;j<50;j++){
      const depth=(j+1)/50; ctx.beginPath();ctx.arc(0,0,r*(.27+.72*depth),0,tau);
      ctx.strokeStyle=j%3?p.ink:p.background;ctx.globalAlpha=.09+.10*signal(f.frequencyData,depth)*k;ctx.stroke();
    }
    ctx.globalAlpha=1;ctx.fillStyle=p.background;ctx.beginPath();ctx.arc(0,0,r*.22,0,tau);ctx.fill();
    ctx.strokeStyle=p.ink;ctx.globalAlpha=.55;ctx.stroke();ctx.globalAlpha=1;
    ctx.fillStyle=p.lightDye;ctx.beginPath();ctx.arc(0,0,r*.035,0,tau);ctx.fill();
    ctx.restore();
    rule(ctx,w*.075,h*.12,w*.85,u*.002,p.ink);
  });
}

// Cache transparent type once; bend narrow columns around the tube's waist.
// Strip sampling is bounded and doesn't read pixels back from the canvas.
const glyphs = new WeakMap();
export function tubeLine(ctx,text,x,y,size,font,align,ink,frame,measure) {
  let cache=glyphs.get(ctx);if(!cache)glyphs.set(ctx,cache=new Map());
  const key=[titleFontEpoch(),text,font,ink,measure].join("|");
  let plate=cache.get(key);
  if(!plate){
    const width=Math.ceil(Math.min(measure,ctx.measureText(text).width)+size*.23),height=Math.ceil(size*1.55);
    const tile=typeof OffscreenCanvas==="function"?new OffscreenCanvas(width,height):ctx.canvas?.ownerDocument?.createElement("canvas");
    if(!tile){ctx.fillText(text,x,y);return;}
    tile.width=width;tile.height=height;const g=tile.getContext("2d");
    if(!g){ctx.fillText(text,x,y);return;}
    g.font=font;g.fillStyle=ink;g.shadowColor=ink;g.shadowBlur=size*.075;g.textBaseline="alphabetic";g.fillText(text,size*.10,size*1.04,measure);
    g.shadowBlur=0;g.globalCompositeOperation="source-atop";g.fillStyle="#092a25";g.globalAlpha=.34;
    for(let xx=0;xx<width;xx+=Math.max(2,size*.043))g.fillRect(xx,0,Math.max(.6,size*.012),height);
    plate={tile,width,height};if(cache.size>=8)cache.clear();cache.set(key,plate);
  }
  const {tile,width:w,height:h}=plate, left=x-(align==="center"?w*.5:align==="right"?w:0);
  const low=frame.intensity*frame.bass;
  for(let i=0;i<40;i++){
    const a=Math.floor(i*w/40),b=Math.floor((i+1)*w/40);
    if(b<=a)continue;
    const bend=((i+.5)/20-1)**2, stretch=.69+bend*(.75+low*.23);
    const dy=y-size*1.04-(stretch-1)*h*.47+size*.045*low*Math.sin(i/10+frame.time);
    const warp=u=>w*(u+.028*Math.sin(tau*u));
    const x1=warp(a/w),x2=warp(b/w);
    ctx.drawImage(tile,a,0,b-a,h,left+x1,dy,x2-x1+.2,h*stretch);
  }
}
