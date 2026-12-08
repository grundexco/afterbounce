// Layout is measured once per text/face/size. Never discard part of a track or artist name.
const splitGraphemes = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined,{granularity:"grapheme"}) : null;
export function fitArtworkText(ctx, value, measure, preferred, fontAt, maxLines=2) {
  const text=String(value || "").trim(), words=text.split(/\s+/).filter(Boolean);
  if (!words.length) return {lines:[],size:preferred,font:fontAt(preferred)};
  const width=s=>ctx.measureText(s).width;
  for (let attempt=0;attempt<=44;attempt++) {
    const size=preferred*.93**attempt, font=fontAt(size);
    ctx.font=font;
    if(width(text)<=measure) return {lines:[text],size,font};
    let lines=[], line="";
    for(const word of words){
      if(line && width(line+" "+word)>measure){lines.push(line);line="";}
      // Keep ordinary names whole. A long unspaced identifier can wrap at an intact glyph.
      if(attempt>=3 && word.length>20 && width(word)>measure){
        const glyphs=splitGraphemes?Array.from(splitGraphemes.segment(word),s=>s.segment):Array.from(word);
        for(const glyph of glyphs){
          if(line && width(line+glyph)>measure){lines.push(line);line="";}
          line+=glyph;
        }
      }else line=line?line+" "+word:word;
    }
    if(line)lines.push(line);
    if(lines.length<=maxLines && lines.every(s=>width(s)<=measure)){
      if(lines.length===2 && words.length>1){
        let best=Math.max(...lines.map(width));
        for(let cut=1;cut<words.length;cut++){
          const pair=[words.slice(0,cut).join(" "),words.slice(cut).join(" ")];
          const widest=Math.max(...pair.map(width));
          if(widest<best){lines=pair;best=widest;}
        }
      }
      return {lines,size,font};
    }
  }
  // Defensive fallback for unusual font metrics. Keep every glyph and scale to fit.
  ctx.font=fontAt(preferred);
  const size=preferred*Math.min(1,measure/Math.max(1,width(text)));
  return {lines:[text],size,font:fontAt(size)};
}
