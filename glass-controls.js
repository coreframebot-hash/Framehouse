/* Glass controls replace the browser's platform-rendered select popup. */
function glassSelectOptions(select) {
  return Array.from(select.options,option=>({value:option.value,label:option.textContent,disabled:option.disabled}));
}
function renderGlassSelect(select) {
  const wrap=select.closest(".glass-select-wrap");
  if(!wrap)return;
  const options=glassSelectOptions(select);
  const signature=JSON.stringify(options);
  if(wrap.dataset.signature===signature)return;
  wrap.dataset.signature=signature;
  const menu=wrap.querySelector(".glass-select-menu");
  menu.replaceChildren(...options.map((option,index)=>{
    const button=document.createElement("button");
    button.type="button";
    button.className="glass-select-option";
    button.setAttribute("role","option");
    button.setAttribute("aria-selected",String(select.value===option.value));
    button.disabled=option.disabled;
    button.dataset.optionIndex=String(index);
    button.textContent=option.label;
    button.addEventListener("click",()=>chooseGlassOption(select,index));
    return button;
  }));
  syncGlassSelect(select);
}
function syncGlassSelect(select) {
  const wrap=select.closest(".glass-select-wrap");
  if(!wrap)return;
  const selected=select.options[select.selectedIndex];
  const button=wrap.querySelector(".glass-select-trigger");
  if(button) {
    button.textContent=selected?.textContent || "Choose…";
    button.setAttribute("aria-label",select.getAttribute("aria-label") || select.dataset.glassLabel || select.name || "Choose an option");
    button.disabled=select.disabled;
  }
  wrap.querySelectorAll(".glass-select-option").forEach(option=>
    option.setAttribute("aria-selected",String(option.dataset.optionIndex===String(select.selectedIndex))));
}
function closeGlassSelect(select,focus=false) {
  const wrap=select.closest(".glass-select-wrap");
  if(!wrap)return;
  const trigger=wrap.querySelector(".glass-select-trigger");
  trigger.setAttribute("aria-expanded","false");
  wrap.classList.remove("open");
  if(focus)trigger.focus();
}
function chooseGlassOption(select,index) {
  const option=select.options[index];
  if(!option || option.disabled)return;
  const wrap=select.closest(".glass-select-wrap");
  if(select.selectedIndex!==index) {
    select.selectedIndex=index;
    select.dispatchEvent(new Event("input",{bubbles:true}));
    select.dispatchEvent(new Event("change",{bubbles:true}));
  }
  syncGlassSelect(select);
  closeGlassSelect(select,true);
}
function openGlassSelect(select) {
  const wrap=select.closest(".glass-select-wrap");
  if(!wrap)return;
  document.querySelectorAll(".glass-select-wrap.open").forEach(other=>{
    if(other!==wrap)closeGlassSelect(other.querySelector("select"));
  });
  wrap.classList.add("open");
  const trigger=wrap.querySelector(".glass-select-trigger");
  trigger.setAttribute("aria-expanded","true");
  const option=wrap.querySelector('.glass-select-option[aria-selected="true"]') || wrap.querySelector(".glass-select-option:not(:disabled)");
  option?.focus();
}
function enhanceGlassSelect(select) {
  if(select.closest(".glass-select-wrap")) {renderGlassSelect(select);return;}
  const wrap=document.createElement("span");
  wrap.className="glass-select-wrap";
  select.parentNode.insertBefore(wrap,select);
  wrap.append(select);
  const label=select.closest("label");
  const visibleLabel=label?Array.from(label.childNodes).filter(node=>node.nodeType===Node.TEXT_NODE)
    .map(node=>node.textContent.trim()).filter(Boolean).join(" "):"";
  if(visibleLabel)select.dataset.glassLabel=visibleLabel;
  const trigger=document.createElement("button");
  trigger.type="button";
  trigger.className="glass-select-trigger"+(select.classList.contains("title-select")?" title-select":"");
  trigger.setAttribute("aria-haspopup","listbox");
  trigger.setAttribute("aria-expanded","false");
  const menu=document.createElement("span");
  menu.className="glass-select-menu";
  menu.setAttribute("role","listbox");
  trigger.addEventListener("click",()=>wrap.classList.contains("open")?closeGlassSelect(select):openGlassSelect(select));
  trigger.addEventListener("keydown",event=>{
    if(event.key==="ArrowDown" || event.key==="ArrowUp" || event.key==="Enter" || event.key===" ") {
      event.preventDefault();openGlassSelect(select);
    }
  });
  menu.addEventListener("keydown",event=>{
    const options=Array.from(menu.querySelectorAll(".glass-select-option:not(:disabled)"));
    const current=options.indexOf(document.activeElement);
    let next=current;
    if(event.key==="ArrowDown")next=Math.min(options.length-1,current+1);
    else if(event.key==="ArrowUp")next=Math.max(0,current-1);
    else if(event.key==="Home")next=0;
    else if(event.key==="End")next=options.length-1;
    else if(event.key==="Enter" || event.key===" ") {
      event.preventDefault();document.activeElement?.click();return;
    } else if(event.key==="Escape") {event.preventDefault();closeGlassSelect(select,true);return;}
    else return;
    event.preventDefault();options[next]?.focus();
  });
  wrap.addEventListener("focusout",()=>setTimeout(()=>{
    if(!wrap.contains(document.activeElement))closeGlassSelect(select);
  },0));
  wrap.append(trigger,menu);
  select.addEventListener("change",()=>syncGlassSelect(select));
  renderGlassSelect(select);
}
function enhanceGlassControls(root=document) {
  root.querySelectorAll("select").forEach(enhanceGlassSelect);
}
enhanceGlassControls();
const glassControlObserver=new MutationObserver(records=>{
  for(const record of records) {
    if(record.type==="childList") {
      record.addedNodes.forEach(node=>{
        if(node.nodeType!==Node.ELEMENT_NODE)return;
        if(node.matches("select"))enhanceGlassSelect(node);
        enhanceGlassControls(node);
      });
      const parent=record.target.closest?.(".glass-select-wrap");
      if(parent)renderGlassSelect(parent.querySelector("select"));
    }
  }
});
glassControlObserver.observe(document.body,{childList:true,subtree:true});
document.addEventListener("pointerdown",event=>{
  if(event.target.closest?.(".glass-select-wrap"))return;
  document.querySelectorAll(".glass-select-wrap.open").forEach(wrap=>closeGlassSelect(wrap.querySelector("select")));
});
document.addEventListener("keydown",event=>{
  if(event.key!=="Tab")return;
  const open=document.querySelector(".glass-select-wrap.open");
  if(open && !open.contains(event.target))closeGlassSelect(open.querySelector("select"));
});
