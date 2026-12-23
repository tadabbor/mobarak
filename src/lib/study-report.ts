export type StudyRun = {text:string; bold?:boolean; color?:string};
export type StudyLine = {level?:number; note?:boolean; quran?:boolean; indent?:number; runs:StudyRun[]};

const encoder=new TextEncoder();
const xml=(value:string)=>value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,"")
  .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");

// Word accepts uncompressed ZIP parts. No network service sees notebook text.
function archive(parts:Record<string,string>) {
  const local:Uint8Array<ArrayBuffer>[]=[], directory:Uint8Array<ArrayBuffer>[]=[];
  let offset=0, size=0;
  for(const [name,value] of Object.entries(parts)){
    const path=encoder.encode(name),data=encoder.encode(value);
    let crc=-1;
    for(const byte of data){
      crc^=byte;
      for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    const header=new Uint8Array(30+path.length);
    const h=new DataView(header.buffer);
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);
    h.setUint16(12,33,true);h.setUint32(14,~crc,true);
    h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);
    h.setUint16(26,path.length,true);header.set(path,30);
    local.push(header,data);
    const entry=new Uint8Array(46+path.length);
    const e=new DataView(entry.buffer);
    e.setUint32(0,0x02014b50,true);e.setUint16(4,20,true);
    entry.set(header.subarray(4,30),6);
    e.setUint32(42,offset,true);entry.set(path,46);
    directory.push(entry);
    offset+=header.length+data.length;
    size+=entry.length;
  }
  const end=new Uint8Array(22), v=new DataView(end.buffer);
  v.setUint32(0,0x06054b50,true);
  v.setUint16(8,directory.length,true);v.setUint16(10,directory.length,true);
  v.setUint32(12,size,true);v.setUint32(16,offset,true);
  return new Blob([...local,...directory,end],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
}

const colors:Record<string,string>={gold:"FCE9AC",mint:"BFECDC",blue:"CCE6FF",rose:"FBD2D9"};
const shade=(run:StudyRun)=>run.color && Object.hasOwn(colors,run.color)?colors[run.color]:"";
export function wordReport(lines:StudyLine[]){
  const w='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const relationship=(part:string,target:string)=>`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${part}" Target="${target}"/></Relationships>`;
  const paragraphs=lines.map(line=>{
    const size=line.level?Math.max(28,40-line.level*4):line.note?22:line.quran?32:26;
    const runs=line.runs.map(run=>{
      const text=xml(run.text).split(/\r?\n/).join('</w:t><w:br/><w:t xml:space="preserve">');
      const fill=shade(run);
      return `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:cs="Arial"/>${run.bold||line.level?'<w:b/><w:bCs/>':''}<w:color w:val="${line.note?'496653':line.level?'10594B':'202725'}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${fill?'<w:shd w:fill="'+fill+'"/>':''}<w:rtl/></w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;
    }).join("");
    return `<w:p><w:pPr>${line.level?'<w:pStyle w:val="Heading'+line.level+'"/><w:keepNext/>':''}<w:bidi/><w:spacing w:after="120" w:line="385" w:lineRule="auto"/><w:ind w:right="${(line.indent||0)*300}"/><w:jc w:val="right"/></w:pPr>${runs}</w:p>`;
  }).join("");
  return archive({
    "[Content_Types].xml":'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>',
    "_rels/.rels":relationship("officeDocument","word/document.xml"),
    "word/_rels/document.xml.rels":relationship("styles","styles.xml"),
    "word/styles.xml":`<w:styles xmlns:w="${w}">${Array.from({length:7},(_,i)=>`<w:style w:type="paragraph" w:styleId="Heading${i+1}"><w:name w:val="heading ${i+1}"/><w:pPr><w:outlineLvl w:val="${i}"/></w:pPr></w:style>`).join("")}</w:styles>`,
    "word/document.xml":`<w:document xmlns:w="${w}"><w:body>${paragraphs}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:bidi/></w:sectPr></w:body></w:document>`,
  });
}

// Render all sections, including folded passages, without changing editor state.
export function printReport(lines:StudyLine[]){
  const report=document.createElement("article");
  report.dir="rtl";
  report.className="print-study";
  for(const line of lines){
    const block=document.createElement(line.level?"h"+Math.min(line.level,6):"p");
    block.style.paddingInlineStart=(line.indent||0)*1.25+"em";
    if(line.quran)block.className="font-quran";
    if(line.note)block.className="report-note";
    for(const run of line.runs){
      const el=document.createElement(run.bold?"strong":"span");
      el.textContent=run.text;
      if(shade(run))el.style.backgroundColor="#"+shade(run);
      block.append(el);
    }
    report.append(block);
  }
  document.querySelectorAll("body > .print-study").forEach(old=>old.remove());
  document.body.append(report);
  const cleanup=()=>report.remove();
  window.addEventListener("afterprint",cleanup,{once:true});
  window.print();
}
