const LOGO_JPEG = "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";

/* Small synchronous PDF writer. QR codes are vector paths, not canvas/PNG images.
   Keeping generation synchronous lets the download start in the user's click. */
const MM = 72 / 25.4;
const A4 = [210 * MM, 297 * MM];
const num = n => Number(n.toFixed(3)).toString();
const bytes = s => new TextEncoder().encode(s);
const winAnsi = new Map([...'€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'].map((ch, i) => [ch, [128,130,131,132,133,134,135,136,137,138,139,140,142,145,146,147,148,149,150,151,152,153,154,155,156,158,159][i]]));
function pdfText(value) {
  const clean = String(value).normalize('NFC').replace(/🍔/g, '').replace(/\u00a0/g, ' ');
  return '<' + Array.from(clean, ch => {
    const code = ch.codePointAt(0);
    return (winAnsi.get(ch) ?? (code >= 32 && code <= 255 ? code : 63)).toString(16).padStart(2, '0');
  }).join('') + '>';
}
function textAt(value, font, size, x, y) {
  return `BT /${font} ${num(size)} Tf 1 0 0 1 ${num(x)} ${num(y)} Tm ${pdfText(value)} Tj ET\n`;
}
function stream(data, attrs='') {
  const body = typeof data === 'string' ? bytes(data) : data;
  return [bytes(`<< /Length ${body.length} ${attrs} >>\nstream\n`), body, bytes('\nendstream')];
}
function makePdf(pages, logo=false) {
  const objects = [null, null, null,
    [bytes('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')],
    [bytes('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')],
    [bytes('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>')]];
  if (logo) objects.push(stream(Uint8Array.from(atob(LOGO_JPEG), c=>c.charCodeAt(0)), '/Type /XObject /Subtype /Image /Width 180 /Height 180 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode'));
  const kids = [];
  for (const page of pages) {
    const pageId = objects.length, bodyId = pageId + 1;
    kids.push(`${pageId} 0 R`);
    objects.push([bytes(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(page.width)} ${num(page.height)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >>${logo?' /XObject << /Logo 6 0 R >>':''} >> /Contents ${bodyId} 0 R >>`)], stream(page.content));
  }
  objects[1] = [bytes('<< /Type /Catalog /Pages 2 0 R >>')];
  objects[2] = [bytes(`<< /Type /Pages /Count ${kids.length} /Kids [${kids.join(' ')}] >>`)];
  const chunks = [bytes('%PDF-1.4\n'), new Uint8Array([37,226,227,207,211,10])], offsets = [0];
  let length = chunks.reduce((s,c)=>s+c.length,0);
  const add = part => {chunks.push(part); length+=part.length;};
  for(let i=1;i<objects.length;i++){
    offsets[i]=length;
    add(bytes(`${i} 0 obj\n`));
    for(const part of objects[i]) add(part);
    add(bytes('\nendobj\n'));
  }
  const xref=length;
  add(bytes(`xref\n0 ${objects.length}\n0000000000 65535 f \n${offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  const output = new Uint8Array(length);
  let pos=0; for(const c of chunks){output.set(c,pos);pos+=c.length;}
  return output;
}
function qrPath(matrix) {
  if(!Array.isArray(matrix)||!matrix.length||matrix.some(row=>row.length!==matrix.length)) throw new Error('QR inválido');
  const runs=[];
  for(let row=0;row<matrix.length;row++){
    for(let c=0;c<matrix.length;){
      if(!matrix[row][c]){c++;continue;}
      const x=c;while(c<matrix.length&&matrix[row][c])c++;
      runs.push([x,row,c-x]);
    }
  }
  return runs;
}
function card(row,x,y,preview){
  const n=row.matrix.length+8, module=56.8*MM/n;
  const qx=x+16.6*MM, qy=y+8.7*MM;
  const out = [
    'q 1 1 1 rg '+[x,y,90*MM,88*MM].map(num).join(' ')+' re f\n',
    '0.67 G 0.4 w '+[x+.5,y+.5,90*MM-1,88*MM-1].map(num).join(' ')+' re S\n',
    `q ${num(9*MM)} 0 0 ${num(9*MM)} ${num(x+23.3*MM)} ${num(y+75.5*MM)} cm /Logo Do Q\n`,
    '0.10 0.055 0.05 rg\n',
    textAt('ME GUSTA','F1',18,x+34*MM,y+78*MM),
    textAt('MESA '+row.number,'F1',21,x+45*MM-('MESA '+row.number).length*6.2,y+66.5*MM),
    '0 0 0 rg\n'
  ];
  for(const [col,r,len] of qrPath(row.matrix)){
    out.push([qx+(col+4)*module,qy+(n-r-5)*module,len*module,module].map(num).join(' ')+' re\n');
  }
  out.push('f\n');
  const caption = preview?'TESTE • ACESSO PRIVADO':'Escaneie para abrir o cardápio';
  out.push(textAt(caption,'F2',10,x+45*MM-caption.length*2.35,y+5*MM),'Q\n');
  return out.join('');
}
export function makeTablePdf(rows,preview=false){
  if(!rows.length) throw new Error('Nenhuma mesa para exportar');
  const pages=[];
  for(let start=0;start<rows.length;start+=6){
    const content=rows.slice(start,start+6).map((row,i)=>card(row,(13+94*(i%2))*MM,(199-92*Math.floor(i/2))*MM,preview)).join('');
    pages.push({width:A4[0],height:A4[1],content});
  }
  return makePdf(pages,true);
}
export function tableRows(tables,baseUrl,encode){
  return tables.map(t=>({number:String(t.number),matrix:encode(baseUrl+'?table='+encodeURIComponent(t.number))}));
}
const escapeHtml = value => String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export function createPdfDownload(data,filename) {
  const native = window.MeGustaAlerts
  if(native?.savePdf){
    let binary=''
    for(let i=0;i<data.length;i+=16384) binary+=String.fromCharCode(...data.subarray(i,i+16384))
    native.savePdf(filename,btoa(binary))
    return {url:'',filename}
  }
  const url=URL.createObjectURL(new Blob([data],{type:'application/pdf'}))
  const a=document.createElement('a')
  a.href=url
  a.download=filename
  document.body.appendChild(a)
  try { a.click() } finally { a.remove() }
  setTimeout(()=>URL.revokeObjectURL(url),300000)
  return {url,filename}
}
export function makeReceiptPdf(lines,wide=false){
  const width=(wide?80:58)*MM, columns=wide?42:32, font=wide?8.1:7.7, lineHeight=font*1.45;
  const wrapped=[];
  for(const line of lines){
    let chars=Array.from(String(line).replace(/🍔/g,'').replace(/\t/g,'    '));
    if(!chars.length)wrapped.push('');
    while(chars.length){
      if(chars.length<=columns){wrapped.push(chars.join(''));break;}
      const remaining=chars.join('');
      const currency=remaining.lastIndexOf(' R$ ',columns);
      let cut=currency>0&&remaining.length>columns&&currency+remaining.slice(currency).trim().length>=columns?currency:remaining.lastIndexOf(' ',columns);
      if(cut<Math.floor(columns/2))cut=columns;
      wrapped.push(chars.slice(0,cut).join('').trimEnd());
      chars=chars.slice(cut);while(chars[0]===' ')chars.shift();
    }
  }
  if(!wrapped.length)throw new Error('Comanda vazia');
  const pages=[];
  for(let i=0;i<wrapped.length;i+=100){
    const group=wrapped.slice(i,i+100);
    const height=Math.max(45*MM,group.length*lineHeight+20);
    pages.push({width,height,content:'0 0 0 rg\n'+group.map((line,j)=>textAt(line,'F3',font,8,height-12-j*lineHeight)).join('')});
  }
  return makePdf(pages);
}
export function receiptLines(html) {
  const parsed=new DOMParser().parseFromString(html,'text/html');
  const pre=parsed.querySelector('pre');
  if(pre)return pre.textContent.replace(/\\n/g,'\n').split(/\r?\n/);
  parsed.querySelectorAll('script,style').forEach(el=>el.remove());
  parsed.querySelectorAll('br').forEach(el=>el.replaceWith('\n'));
  parsed.querySelectorAll('td,th').forEach(el=>el.append('  '));
  parsed.querySelectorAll('p,div,tr,h1,h2,h3,h4,li').forEach(el=>el.append('\n'));
  return parsed.body.textContent.replace(/\\n/g,'\n').split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
}
export function receiptFilename(title,order){
  const name=String(title||'Comanda').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-|-$/g,'');
  return 'MG-'+(name||'comanda')+(order?.id&&!name.includes(String(order.id))?'-'+order.id:'')+'.pdf';
}
