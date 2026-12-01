// Gera os arquivos de teste do conversor em $TMP/conversor-fx (NODE_PATH com sharp, docx, jszip, pdf-lib): node conversor-pdf.fixtures.js
const sharp=require('sharp'),fs=require('fs'),{PDFDocument,StandardFonts}=require('pdf-lib'),docx=require('docx'),JSZip=require('jszip');
const os=require('os');const d=os.tmpdir()+'/conversor-fx/';fs.mkdirSync(d,{recursive:true});
(async()=>{
const mk=(w,h,c)=>sharp({create:{width:w,height:h,channels:3,background:c}});
await mk(800,600,'#c33').jpeg().toFile(d+'a.jpg');
await mk(600,900,'#3a3').png().toFile(d+'b.png');
await mk(1000,500,'#33c').webp().toFile(d+'c.webp');
await mk(300,300,'#cc3').raw().toBuffer().then(async r=>{await sharp(r,{raw:{width:300,height:300,channels:3}}).png().toFile(d+'tmp.png')});
// BMP manual 24bit
const w=40,h=30,row=Math.ceil(w*3/4)*4,buf=Buffer.alloc(54+row*h);buf.write('BM');buf.writeUInt32LE(buf.length,2);buf.writeUInt32LE(54,10);buf.writeUInt32LE(40,14);buf.writeInt32LE(w,18);buf.writeInt32LE(h,22);buf.writeUInt16LE(1,26);buf.writeUInt16LE(24,28);buf.writeUInt32LE(row*h,34);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=54+y*row+x*3;buf[o]=200;buf[o+1]=x*6;buf[o+2]=50}
fs.writeFileSync(d+'d.bmp',buf);
await mk(200,200,'#0aa').gif().toFile(d+'e.gif');
// exif-rotated jpeg (orientation 6)
await mk(800,400,'#a0a').jpeg().withMetadata({orientation:6}).toFile(d+'rot.jpg');
// big image 6000x4000 noisy
const n=Buffer.alloc(6000*4000*3);for(let i=0;i<n.length;i++)n[i]=(i*7919>>3)&255;
await sharp(n,{raw:{width:6000,height:4000,channels:3}}).jpeg({quality:90}).toFile(d+'big.jpg');
// PDFs
for(const [nm,[pw,ph],np] of [['p1',[595,842],2],['p2',[842,595],1]]){const p=await PDFDocument.create();const f=await p.embedFont(StandardFonts.Helvetica);for(let i=0;i<np;i++){const pg=p.addPage([pw,ph]);pg.drawText(nm+' pagina '+(i+1),{x:50,y:ph-80,size:24,font:f})}fs.writeFileSync(d+nm+'.pdf',await p.save())}
fs.writeFileSync(d+'t.txt','Linha um com acentuação: ção, é, ã.\nSegunda linha.\n\n'+'Parágrafo longo '.repeat(400));
fs.writeFileSync(d+'h.html','<html><body><h1>Título</h1><p>Texto <b>forte</b> e <i>itálico</i>.</p><ul><li>a</li><li>b</li></ul><script>alert(1)</script></body></html>');
const doc=new docx.Document({sections:[{children:[new docx.Paragraph({heading:docx.HeadingLevel.HEADING_1,children:[new docx.TextRun('Titulo DOCX')]}),new docx.Paragraph({children:[new docx.TextRun({text:'Corpo ',bold:true}),new docx.TextRun('normal do documento.')]})]}]});
fs.writeFileSync(d+'w.docx',await docx.Packer.toBuffer(doc));
const z=new JSZip();z.file('mimetype','application/vnd.oasis.opendocument.text');
z.file('content.xml','<?xml version="1.0"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:text><text:h>Titulo ODT</text:h><text:p>Paragrafo do ODT.</text:p></office:text></office:body></office:document-content>');
fs.writeFileSync(d+'o.odt',await z.generateAsync({type:'nodebuffer'}));
// corrompidos / inválidos
fs.writeFileSync(d+'bad.jpg',Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0]),Buffer.from('lixo lixo')]));
fs.writeFileSync(d+'bad.pdf','%PDF-1.4 quebrado');
fs.writeFileSync(d+'bad.docx','nao é zip');
fs.writeFileSync(d+'x.exe',Buffer.from('MZ....'));
fs.writeFileSync(d+'huge.txt',Buffer.alloc(31*1024*1024,65));
console.log(fs.readdirSync(d).map(f=>f+':'+fs.statSync(d+f).size).join(' '));
})();
