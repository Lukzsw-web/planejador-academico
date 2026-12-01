// E2E do Conversor para PDF (Playwright). Pré-requisito: node conversor-pdf.fixtures.js e servidor em http://localhost:8765
const {chromium}=require('playwright'),fs=require('fs'),{PDFDocument}=require('pdf-lib');
const FX=require('os').tmpdir()+'/conversor-fx/',OUT=[];const R=(n,ok,i)=>{OUT.push([n,ok]);console.log((ok?'PASS ':'FAIL ')+n+(i?' — '+i:''))};
async function info(buf){const d=await PDFDocument.load(buf);return d.getPages().map(p=>{const s=p.getSize();return [Math.round(s.width),Math.round(s.height)]})}
(async()=>{
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:800},acceptDownloads:true,serviceWorkers:'allow'});
const reqs=[];ctx.on('request',r=>reqs.push([r.method(),r.url()]));
const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(()=>{localStorage.setItem('planejador_onboarded_v1','1');localStorage.setItem('farmacia_nome','Maria')});
await p.goto('http://localhost:8765/index.html');await p.waitForTimeout(2500);
await p.click('#bottom-nav-farmacia');await p.waitForTimeout(1200);await p.evaluate(async()=>{await FarmacIA.ask('Maria');});await p.waitForTimeout(1500);await p.evaluate(async()=>{await FarmacIA.ask('ela');});await p.waitForTimeout(1800);
async function abrirCartao(){
 // seleciona opção pdf pela API da barra e envia
 await p.evaluate(()=>{const o=document.querySelector('#farma-sheet-list [data-id="pdf"], #farma-sheet-list li');});
 await p.click('#farma-plus, .farma-composer-mark, [data-farma-plus]').catch(()=>{});
}
// caminho direto: evento real do app
async function enviarPdf(files){
 const paths=files.map(f=>FX+f);
 await p.evaluate(()=>{window.__bot0=document.querySelectorAll('.pdfc').length});
 // abre folha "+", escolhe opção, anexa via input
 await p.evaluate(()=>{const b=document.querySelector('#farma-plus')||document.querySelector('.farma-composer-mark');b&&b.click()});
 await p.waitForTimeout(400);
 await p.evaluate(()=>{const li=document.querySelector('[data-farma-opcao="pdf"]');li&&li.click()});
 await p.waitForTimeout(300);
 await p.setInputFiles('#farma-file-arquivos',paths);
 await p.waitForTimeout(300);
 await p.evaluate(()=>{const f=document.querySelector('#farma-form')||document.querySelector('form');f.requestSubmit?f.requestSubmit():f.dispatchEvent(new Event('submit',{cancelable:true}))});
 await p.waitForSelector('.pdfc',{timeout:8000}).catch(()=>{});
 await p.waitForTimeout(800);
}
let duranteConv=[];
async function converter(){
 const ini=reqs.length;try{return await converter0()}finally{duranteConv=duranteConv.concat(reqs.slice(ini))}}
async function converter0(){
 const dl=p.waitForEvent('download',{timeout:60000}).catch(()=>null);
 await p.locator('.pdfc').last().locator('.pdfc-converter').click();
 await p.locator('.pdfc').last().locator('.pdfc-baixar, .pdfc-msg.is-erro').first().waitFor({timeout:60000});
 const a=p.locator('.pdfc').last().locator('.pdfc-baixar');
 if(!await a.count())return null;
 const d=await Promise.all([p.waitForEvent('download'),a.click()]).then(x=>x[0]);
 const path=await d.path();return fs.readFileSync(path);
}
const novoChat=async()=>{await p.evaluate(()=>{try{FarmaVisual.novaConversa&&FarmaVisual.novaConversa()}catch(_){}})};
// T1 JPG
await enviarPdf(['a.jpg']);
const cartoes=await p.locator('.pdfc').count();
R('Integração chatbot: cartão aparece',cartoes>=1,'cartões='+cartoes);
const txtBot=await p.evaluate(()=>[...document.querySelectorAll('.farma-msg, .farma-bubble, [class*=msg]')].map(e=>e.textContent).join('|'));
R('Sem "undefined" nem resposta de chat normal',!/undefined/.test(txtBot)&&!/ainda está em preparação|Ainda não consigo ler/.test(txtBot));
let buf=await converter();
R('1 JPG → PDF',buf&&(await info(buf)).length===1,buf&&JSON.stringify(await info(buf)));
const ls=await p.evaluate(()=>JSON.stringify(Object.keys(localStorage).map(k=>localStorage[k].length)));
// T2 PNG
await enviarPdf(['b.png']);buf=await converter();
R('2 PNG → PDF',buf&&(await info(buf)).length===1,buf&&JSON.stringify(await info(buf)));
// T3/T4 várias imagens, orientações diferentes
await enviarPdf(['a.jpg','b.png','c.webp','d.bmp','e.gif','rot.jpg']);buf=await converter();
let inf=buf&&await info(buf);
R('3 Várias imagens (JPG,PNG,WEBP,BMP,GIF,JPG-EXIF) → 1 PDF',inf&&inf.length===6,JSON.stringify(inf));
R('4 Orientações diferentes (paisagem/retrato)',inf&&inf[0][0]>inf[0][1]&&inf[1][0]<inf[1][1]&&inf[2][0]>inf[2][1],JSON.stringify(inf));
// T5 merge PDFs
await enviarPdf(['p1.pdf','p2.pdf']);buf=await converter();inf=buf&&await info(buf);
R('5 Mesclar PDFs (2+1 págs, ordem e orientação)',inf&&inf.length===3&&inf[0][0]<inf[0][1]&&inf[2][0]>inf[2][1],JSON.stringify(inf));
// Formatos de texto
await enviarPdf(['t.txt','h.html','w.docx','o.odt']);buf=await converter();inf=buf&&await info(buf);
R('Extra: TXT+HTML+DOCX+ODT → PDF',inf&&inf.length>=4,JSON.stringify(inf));
// T6/T7 incompatível e corrompido junto com válido
await enviarPdf(['x.exe','a.jpg']);
const metaExe=await p.locator('.pdfc').last().locator('.pdfc-item.is-erro .pdfc-meta').allTextContents();
R('6 Arquivo incompatível (.exe) recusado com mensagem',metaExe.length===1&&metaExe[0].length>5,metaExe.join(';'));
buf=await converter();R('6b Válido ainda converte ao lado do inválido',buf&&(await info(buf)).length===1);
await enviarPdf(['bad.jpg','bad.pdf','bad.docx','a.jpg']);
await p.locator('.pdfc').last().locator('.pdfc-converter').click();
await p.locator('.pdfc').last().locator('.pdfc-baixar').waitFor({timeout:30000});
const metas=await p.locator('.pdfc').last().locator('.pdfc-item .pdfc-meta').allTextContents();
const msgs=await p.locator('.pdfc').last().locator('.pdfc-msg').allTextContents();
R('7 Corrompidos (JPG/PDF/DOCX) não derrubam; válido sai',metas.filter(m=>/não|erro|corromp|inválid|ficou/i.test(m)).length>=3&&!errs.length,JSON.stringify(metas)+' | '+msgs.join(' / ')+' | pageerrors='+errs.length);
// T8 arquivo muito grande
await enviarPdf(['huge.txt']);
const mh=await p.locator('.pdfc').last().locator('.pdfc-item.is-erro .pdfc-meta').allTextContents();
R('8a Arquivo >30 MB recusado',mh.length===1,mh.join(';'));
await enviarPdf(['big.jpg']);const t0=Date.now();buf=await converter();
R('8b Foto grande 6000x4000 (17 MB) converte e reduz',buf&&buf.length<8e6,buf&&(buf.length/1e6).toFixed(2)+' MB em '+(Date.now()-t0)+' ms');
// T10 sem envio a servidor
const externos=duranteConv.filter(r=>!/^http:\/\/localhost:8765\//.test(r[1])&&!/^(data|blob):/.test(r[1]));
const posts=duranteConv.filter(r=>r[0]!=='GET');
console.log('requisições durante conversões:',duranteConv.length,JSON.stringify(duranteConv.map(r=>r[0]+' '+r[1].slice(0,60))));
R('12 Nenhuma requisição externa e nenhum POST/PUT',externos.length===0&&posts.length===0,'externas='+JSON.stringify(externos.slice(0,3))+' nãoGET='+JSON.stringify(posts.slice(0,3)));
// T11 telas pequenas
for(const w of [320,360]){await p.setViewportSize({width:w,height:700});await p.waitForTimeout(300);
 const ov=await p.evaluate(()=>{const c=document.querySelector('.pdfc:last-of-type')||[...document.querySelectorAll('.pdfc')].pop();const r=c.getBoundingClientRect();return {sw:document.documentElement.scrollWidth,iw:innerWidth,r:r.right,rl:r.left}});
 R('11 Tela '+w+'px sem rolagem horizontal',ov.sw<=ov.iw&&ov.r<=ov.iw+1,JSON.stringify(ov))}
await p.screenshot({path:require('os').tmpdir()+'/conversor-320.png'});
// T9 offline
await p.waitForTimeout(1500);
const sw=await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();const k=await caches.keys();let n=0,libs=0;for(const c of k){const ks=await (await caches.open(c)).keys();n+=ks.length;libs+=ks.filter(x=>/pdf-lib|jszip|conversor-pdf/.test(x.url)).length}return {sw:!!(r&&r.active),n,libs}});
console.log('SW',JSON.stringify(sw));
await ctx.setOffline(true);
const p2=await ctx.newPage();await p2.addInitScript(()=>{localStorage.setItem('planejador_onboarded_v1','1');localStorage.setItem('farmacia_nome','Maria')});
await p2.goto('http://localhost:8765/index.html').catch(e=>console.log('goto',e.message));await p2.waitForTimeout(2500);
await p2.click('#bottom-nav-farmacia');await p2.waitForTimeout(1000);
const off=await p2.evaluate(async()=>{try{const r=await ConversorPDF.converter([{arquivo:new File([new Uint8Array([0xff,0xd8])],'x.jpg')}]);return 'sem erro?'}catch(e){return 'esperado:'+e.message}});
// conversão real offline com PNG gerado no navegador
const off2=await p2.evaluate(async()=>{const c=document.createElement('canvas');c.width=200;c.height=100;c.getContext('2d').fillRect(0,0,200,100);const bl=await new Promise(r=>c.toBlob(r,'image/png'));const f=new File([bl],'o.png',{type:'image/png'});const t=new File(['texto offline'],'o.txt',{type:'text/plain'});const res=await ConversorPDF.converter([{arquivo:f},{arquivo:t}].map(x=>x.arquivo?x:x),()=>{});return {pag:res.paginas,tam:res.blob.size}}).catch(e=>({erro:e.message}));
R('9 Offline após cache: converte imagem+TXT',off2&&off2.pag>=2,JSON.stringify(off2)+' '+JSON.stringify(sw));
await b.close();
const f=OUT.filter(x=>!x[1]).length;console.log('\nTOTAL',OUT.length,'PASS',OUT.length-f,'FAIL',f);
})();
