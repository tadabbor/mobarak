import {notesOn} from "@/lib/study-notes";
import type {Editor} from "@tiptap/core";
import type {SurahData} from "@/lib/quran";
import type {StudyLine,StudyRun} from "@/lib/study-report";
import {studyDocument} from "@/lib/study-document";
import {ayahMarker} from "@/lib/ayah-marker";
import {studyDigits,studyT as st} from "@/lib/study-messages";
import {quranDisplayText} from "@/lib/quran-display";
import {displayWordText} from "@/lib/word-parts";
import {numberedItems} from "./study-structure";

export function studyOutput(editor:Editor, data:SurahData):StudyLine[]{
  const doc=editor.state.doc, numbers=numberedItems(doc);
  const {words}=studyDocument(data);
  const label=({word,ayah}:typeof words[number])=>word?quranDisplayText(displayWordText(word)):ayahMarker(ayah).text;
  const lines:StudyLine[]=[{level:1,runs:[{text:st("studyOf",{name:data.fa})}]}];
  doc.descendants((node,pos,parent,index)=>{
    if(!node.isBlock)return false;
    if(!node.isTextblock)return true;
    const runs:StudyRun[]=[], notes:StudyLine[]=[];
    const resolved=doc.resolve(pos);
    let indent=node.attrs.level||0,legacy=false,quran=false,quranPrefix=false;
    for(let d=1;d<=resolved.depth;d++){
      if(resolved.node(d).type.name==="studyNote")legacy=true;
      if(resolved.node(d).type.name==="listItem")indent++;
    }
    if(!index && parent?.type.name==="listItem"){
      const number=numbers.get(resolved.before());
      runs.push({text:number?studyDigits(number)+". ":"• ",bold:true});
    }
    node.forEach(child=>{
      const color=child.marks.find(m=>m.type.name==="studyTint")?.attrs.color;
      const bold=child.marks.some(m=>m.type.name==="bold");
      if(child.type.name==="verseWord"){
        quran=true;
        const {index}=child.attrs;
        const {ayah}=words[index];
        if(!quranPrefix && parent?.type.name==="listItem" && node.textContent && !/[:：]\s*$/.test(node.textContent))
          runs.push({text:":"});
        quranPrefix=true;
        if(runs.length)runs.push({text:" ",color:runs[runs.length-1].color===color?color:undefined});
        runs.push({text:label(words[index]),bold,color});
        for(const anchor of notesOn(child.attrs))notes.push({note:true,indent:indent+1,runs:[
          {text:st("verse")+" "+studyDigits(ayah)+" ۔ "+words.slice(index,anchor.last+1).map(label).join(" ")+"  ",color,bold:true},
          {text:anchor.text}
        ]});
      }else if(child.isText)runs.push({text:child.text||"",bold,color});
      else if(child.type.name==="hardBreak")runs.push({text:"\n"});
    });
    if(runs.length)lines.push({runs,quran,indent:node.type.name==="heading"?0:indent,note:legacy,
      level:node.type.name==="heading"?node.attrs.level+1:undefined},...notes);
    return false;
  });
  return lines;
}
