"use client";
import {useEffect, useId, useRef, useState} from "react";

// The label preserves enharmonic spellings. Existing custom keys remain unchanged until chosen.
const roots = ["C","C♯","D♭","D","D♯","E♭","E","F","F♯","G♭","G","G♯","A♭","A","A♯","B♭","B","C♭","B♯","E♯","F♭"];
export function KeyPicker({value,onChange}) {
  const id=useId(), trigger=useRef(null), wrapper=useRef(null), menu=useRef(null);
  const [open,setOpen]=useState(false),[mode,setMode]=useState("major");
  function show(){
    setMode(/minor$|^[A-G][#♯b♭]?m$/i.test(value)?"minor":"major");
    setOpen(true);
  }
  function close(restore){setOpen(false);if(restore)trigger.current?.focus({preventScroll:true});}
  function choose(key){onChange(key);close(true);}
  useEffect(()=>{
    if(!open)return;
    const popup=menu.current, panel=popup?.closest(".studio-tools");
    popup?.querySelector('input:checked')?.focus({preventScroll:true});
    if(panel){
      const bounds=panel.getBoundingClientRect(), choices=popup.getBoundingClientRect();
      const delta=choices.height>bounds.height ? choices.top-bounds.top : Math.max(0,choices.bottom-bounds.bottom+4);
      panel.scrollTop+=delta;
    }
    const outside=e=>{if(!wrapper.current?.contains(e.target))setOpen(false);};
    document.addEventListener("pointerdown",outside);
    return ()=>document.removeEventListener("pointerdown",outside);
  },[open]);
  return <div className="key-picker" ref={wrapper} onBlur={e=>{if(e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))setOpen(false);}}
    onKeyDown={e=>{if(open&&e.key==="Escape"){e.stopPropagation();e.preventDefault();close(true);}}}>
    <span id={id+"-label"}>Musical key</span>
    <button type="button" aria-labelledby={id+"-label "+id+"-value"} aria-expanded={open} aria-controls={open?id:undefined}
      aria-haspopup="dialog" ref={trigger} onClick={()=>open?close(false):show()}
      onKeyDown={e=>{if(e.key==="ArrowDown"){e.preventDefault();show();}}}>
      <span id={id+"-value"}>{value||"Choose key"}</span> <span aria-hidden="true">⌄</span></button>
    {open&&<div className="key-menu" role="dialog" id={id} ref={menu} aria-label="Choose musical key">
      <div className="key-modes" role="radiogroup" aria-label="Key quality">
      {["major","minor"].map(m=><label key={m}><input type="radio" name={id+"-quality"} checked={mode===m} onChange={()=>setMode(m)}/>
        <span>{m==="major"?"Major":"Minor"}</span></label>)}</div>
      <div className="key-notes" role="group" aria-label="Key root">{roots.map(root=>{
        const key=root+" "+mode;
        return <button key={root} type="button" aria-label={key} aria-pressed={value===key}
          onKeyDown={e=>{
            const group=e.currentTarget.parentElement, columns=getComputedStyle(group).gridTemplateColumns.split(" ").length;
            const delta={ArrowRight:1,ArrowLeft:-1,ArrowDown:columns,ArrowUp:-columns}[e.key];
            if(delta!==undefined||e.key==="Home"||e.key==="End"){
              e.preventDefault();const i=roots.indexOf(root);
              group.children[e.key==="Home"?0:e.key==="End"?roots.length-1:Math.max(0,Math.min(roots.length-1,i+delta))]?.focus();
            }
          }} onClick={()=>choose(key)}>{root}</button>;
      })}</div>
      <button type="button" className="clear-key" onClick={()=>choose("")}>Clear key</button>
    </div>}
  </div>;
}
export function TempoStepper({value,onChange}) {
  const id=useId();
  const limit=n=>Math.max(20,Math.min(300,n));
  function step(delta){onChange(limit(Math.round(((value??120)+delta)*100)/100));}
  return <div className="tempo-control"><label htmlFor={id}>Tempo (BPM)</label>
    <div><button type="button" aria-label="Decrease tempo" disabled={value!=null&&value<=20} onClick={()=>step(-1)}>−</button>
    <input id={id} type="number" inputMode="decimal" min="20" max="300" step="any" placeholder="BPM" value={value??""}
      onChange={e=>onChange(e.target.value===""?null:Number(e.target.value))}
      onBlur={()=>{if(value!=null&&value!==limit(value))onChange(limit(value));}}
      onKeyDown={e=>{if(e.key==="ArrowUp"||e.key==="ArrowDown"){e.preventDefault();step(e.key==="ArrowUp"?1:-1);}}}/>
    <button type="button" aria-label="Increase tempo" disabled={value!=null&&value>=300} onClick={()=>step(1)}>+</button></div>
  </div>;
}
