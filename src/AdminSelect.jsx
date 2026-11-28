import React,{useEffect,useId,useRef,useState} from 'react';
import {Check,ChevronDown} from 'lucide-react';
export function AdminSelect({label,value,onChange,options,disabled=false}){
 const [open,setOpen]=useState(false),id=useId(),root=useRef(null),trigger=useRef(null);
 const selected=options.find(option=>String(option.value)===String(value));
 useEffect(()=>{if(!open)return;const close=e=>{if(!root.current?.contains(e.target))setOpen(false);};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);},[open]);
 useEffect(()=>{if(open)root.current?.querySelector('[aria-selected="true"]')?.focus();},[open]);
 function choose(next){onChange(next);setOpen(false);trigger.current?.focus();}
 function keys(e){
  if(e.key==='Escape'){e.preventDefault();setOpen(false);trigger.current?.focus();}
  if(e.key==='Tab'&&open){setOpen(false);trigger.current?.focus();}
  if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
   e.preventDefault();if(!open){setOpen(true);return;}
   const buttons=[...root.current.querySelectorAll('[role="option"]')],at=buttons.indexOf(document.activeElement);
   const index=e.key==='Home'?0:e.key==='End'?buttons.length-1:(at+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
   buttons[index]?.focus();
  }
 }
 return <div className="admin-select" ref={root} onKeyDown={keys}>
  <button ref={trigger} type="button" role="combobox" aria-label={label} aria-expanded={open} aria-controls={id} aria-haspopup="listbox" disabled={disabled} className="admin-select-trigger" onClick={()=>setOpen(!open)}><span>{selected?.label||'선택해 주세요'}</span><ChevronDown size={16} aria-hidden="true"/></button>
  {open&&<div className="admin-select-menu" id={id} role="listbox" aria-label={label}>{options.map(option=><button key={option.value} type="button" role="option" aria-selected={String(option.value)===String(value)} tabIndex={-1} onClick={()=>choose(option.value)}><span>{option.label}</span>{String(option.value)===String(value)&&<Check size={16} aria-hidden="true"/>}</button>)}</div>}
 </div>;
}
