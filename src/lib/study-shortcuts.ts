const shortcuts = {
  chapter:"Alt+1", section:"Alt+2", ordered:"Shift+7", bullet:"Shift+L",
  undo:"Z", redo:"Y", deeper:"M", shallower:"Shift+M",
  addNote:"Alt+M", bold:"B", copySelection:"C", breakSelected:"Enter",
} as const;

export function studyShortcut(name:string){
  if(!Object.hasOwn(shortcuts,name))return "";
  const chord=shortcuts[name as keyof typeof shortcuts];
  if(chord==="Enter")return chord;
  const mac=typeof navigator!=="undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  return mac ? "⌘+"+(name==="redo"?"Shift+Z":chord.replace("Alt","⌥")) : "Ctrl+"+chord;
}
export function studyTitle(label:string,name:string){
  const shortcut=studyShortcut(name);
  const tab=name==="deeper"?"Tab":name==="shallower"?"Shift+Tab":"";
  const hint=tab?tab+" / "+shortcut:shortcut;
  return hint ? label+"  \u2066"+hint+"\u2069" : label;
}

export function studyKeyAction(e:KeyboardEvent){
  if(e.isComposing || !(e.ctrlKey || e.metaKey) || e.getModifierState("AltGraph"))return;
  const key=e.code.replace(/^(Key|Digit)/,"");
  const chord=(e.altKey?"Alt+":"")+(e.shiftKey?"Shift+":"")+key;
  if(chord==="Shift+Z")return "redo";
  if(chord==="Shift+8")return "bullet";
  return Object.keys(shortcuts).find(name=>shortcuts[name as keyof typeof shortcuts]===chord);
}
