/* Coletor do relatório público do Power BI (Painel do Sistema de Bilhetagem Digital - Jaé).
 * Abre o relatório para copiar a sessão pública, consulta o modelo sem filtros ocultos
 * do painel e grava cubos JSON gzip com dicionários e manifest de verificações.
 * Não envia dados a lugar nenhum; só escreve em SAIDA. */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const dsr = require('./powerbi-dsr.cjs'), consulta = require('./powerbi-consulta.cjs');
const URL_RELATORIO = process.env.POWERBI_URL, MODO = process.env.MODO || 'completo';
const SAIDA = path.resolve(process.env.SAIDA || 'powerbi-dados'), INICIO = process.env.DATA_INICIAL || '2023-07-01';
const CONCORRENCIA = Number(process.env.CONCORRENCIA || 3);
const FATO = 'fPassageirosHora', MEDIDAS = '_Medidas_Passageiros_Dia';
const F = coluna => ({ entidade: FATO, coluna }), DATA = { entidade: 'dCalendario', coluna: 'Data' };
const QP = { entidade: MEDIDAS, medida: 'Qtde Passageiros' };
const RECEITA = { entidade: '_Medidas_Passageiros_Dia_Financeiro', medida: 'Receita' };
const FILTRO_DATA = { tipo: 'intervaloData', entidade: 'dCalendario', coluna: 'Data' };
const BASE_SERVICO = [F('modo'), F('consorcio'), F('id_servico_jae'), F('servico')];
const CUBOS = [
 { nome:'mensal_servico_transacao',janela:'mes',dims:BASE_SERVICO.concat([F('tipo_transacao')]),medidas:[QP],verificar:true },
 { nome:'mensal_servico_usuario',janela:'mes',dims:BASE_SERVICO.concat([F('tipo_transacao'),F('tipo_usuario')]),medidas:[QP],verificar:true },
 { nome:'mensal_servico_produto',janela:'mes',dims:BASE_SERVICO.concat([F('tipo_transacao'),F('produto')]),medidas:[QP],verificar:true },
 { nome:'mensal_servico_pagamento',janela:'mes',dims:BASE_SERVICO.concat([F('tipo_transacao'),F('meio_pagamento')]),medidas:[QP],verificar:true },
 { nome:'mensal_servico_sentido',janela:'mes',dims:BASE_SERVICO.concat([F('tipo_transacao'),F('sentido')]),medidas:[QP],verificar:true },
 { nome:'mensal_servico_cadastro',janela:'mes',dims:BASE_SERVICO.concat([F('tipo_transacao'),F('cadastro_cliente')]),medidas:[QP],verificar:true },
 { nome:'diario_servico',janela:'dia7',dims:[DATA].concat(BASE_SERVICO),medidas:[QP],verificar:true },
 { nome:'horaria_modo',janela:'mes',dims:[F('hora'),F('modo'),F('tipo_transacao')],medidas:[QP],verificar:true },
 { nome:'receita_mensal',janela:'mes',dims:[F('modo'),F('consorcio')],medidas:[RECEITA,QP],verificar:false },
 { nome:'integracoes_origem_destino',janela:'mes',dividirPorDimensao:true,dims:['modo_origem','consorcio_origem','servico_origem','modo_destino','consorcio_destino','servico_destino'].map(c=>({entidade:'fIntegracoesDia',coluna:c})),medidas:[{entidade:'_Medidas_Integracoes_Dia',medida:'Qtde Integrações'},{entidade:'_Medidas_Integracoes_Dia',medida:'Tempo Médio de Integração em min'}],verificar:false }
];
function colunasDe(entidade,lista){return lista.map(c=>({entidade,coluna:c}));}
const CATALOGOS = [
 {nome:'cat_servicos_fato',dims:[F('modo'),F('consorcio'),F('id_servico_jae'),F('servico'),F('descricao_servico'),F('nome_completo_servico')],medidas:[QP]},
 {nome:'cat_cadastro_servicos',dims:colunasDe('dCadastroServicos',['id_servico_gtfs','id_servico_jae','servico','servico_gtfs','servico_jae','descricao_servico','descricao_servico_gtfs','descricao_servico_jae','latitude','longitude','tabela_origem_gtfs','data_inicio_vigencia','data_fim_vigencia','versao'])},
 {nome:'cat_estacoes_brt',dims:colunasDe('dEstacoesBrt',['id_servico_gtfs','id_servico_jae','servico','servico_gtfs','servico_jae','descricao_servico','descricao_servico_gtfs','descricao_servico_jae','latitude','longitude','tabela_origem_gtfs','sigla_corredor_brt','corredor_brt','data_inicio_vigencia','data_fim_vigencia'])},
 {nome:'cat_tipo_dia',dims:colunasDe('dTipoDia',['data','tipo_dia'])},
 {nome:'cat_calendario',dims:colunasDe('dCalendario',['Data','FeriadoNome','DiaUtilNome','DiaDaSemanaNome','MesAnoNome'])},
 {nome:'cat_integracao_servicos',dims:colunasDe('dServicoIntegracao',['modo','servico'])}
];

let diagnosticosGravados = 0;
function guardarDiagnostico(erro) {
 if (!erro || !erro.diagnostico || diagnosticosGravados >= 8) return;
 const dir = path.join(SAIDA, 'diagnosticos');
 fs.mkdirSync(dir, {recursive:true});
 const nome = 'dsr-' + String(diagnosticosGravados + 1).padStart(2, '0') + '.json';
 fs.writeFileSync(path.join(dir, nome), JSON.stringify({
  erro: String(erro.message || erro), consulta: erro.consultaSpec || null,
  diagnostico: erro.diagnostico
 }, null, 2));
 diagnosticosGravados++;
}
function totalReferenciaMensal(dec, mes) {
 if (!dec || dec.completo !== true || !Array.isArray(dec.colunas) || !Array.isArray(dec.linhas))
  throw new Error('Referência mensal ' + mes + ' retornou resposta incompleta ou inválida.');
 if (dec.linhas.length === 0 && dec.colunas.length === 0) return 0;
 if (dec.colunas.length !== 2)
  throw new Error('Referência mensal ' + mes + ' retornou esquema inválido (' + dec.colunas.length + ' colunas).');
 for (let i = 0; i < dec.linhas.length; i++) {
  const linha = dec.linhas[i], data = linha && linha[0];
  if (typeof data !== 'number' || !Number.isFinite(data) || dsr.dataISO(data).slice(0,7) !== mes)
   throw new Error('Referência mensal ' + mes + ' contém data inválida ou fora do mês na linha ' + i + '.');
 }
 return somarColunaAgrupada(dec.linhas, 1, true, 'Referência mensal ' + mes);
}
function hoje(){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(new Date());}
function validarDataISO(valor,nome){if(typeof valor!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(valor)){throw new Error(nome+' deve estar no formato AAAA-MM-DD.');}const d=new Date(valor+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==valor)throw new Error(nome+' não é uma data válida: '+valor);return valor;}
function validarPeriodo(de,ate){validarDataISO(de,'DATA_INICIAL');validarDataISO(ate,'DATA_FINAL');if(de>ate)throw new Error('DATA_INICIAL não pode ser posterior à DATA_FINAL.');return true;}
function addDias(iso,n){const d=new Date(iso+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function diasEntre(a,b){return Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/864e5);}
function mesesEntre(de,ate){const out=[];let ini=de;while(ini<=ate){const p=ini.split('-').map(Number),fimMes=new Date(Date.UTC(p[0],p[1],0)).toISOString().slice(0,10),fim=fimMes<ate?fimMes:ate;out.push({de:ini,ate:fim});ini=addDias(fim,1);}return out;}
function janelasDeDias(de,ate,n){const out=[];let ini=de;while(ini<=ate){const f0=addDias(ini,n-1),fim=f0<ate?f0:ate;out.push({de:ini,ate:fim});ini=addDias(fim,1);}return out;}
async function capturarSessao(){
 if(!URL_RELATORIO)throw new Error('Defina POWERBI_URL.');
 const {chromium}=require('playwright'),browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  const ctx=await browser.newContext({locale:'pt-BR',timezoneId:'America/Sao_Paulo',viewport:{width:1600,height:1000}}),page=await ctx.newPage();let amostra=null;
  page.on('request',req=>{if(!amostra&&req.method()==='POST'&&/\/public\/reports\/querydata/.test(req.url()))amostra={req,url:req.url(),body:req.postData()};});
  await page.goto(URL_RELATORIO,{waitUntil:'domcontentloaded',timeout:90000});
  for(let i=0;i<120&&!amostra;i++)await page.waitForTimeout(1000);
  if(!amostra)throw new Error('Nenhuma consulta querydata foi observada; não foi possível copiar a sessão.');
  const todos=await amostra.req.allHeaders(),headers={};
  Object.keys(todos).forEach(k=>{const kk=k.toLowerCase();if(kk.charAt(0)===':')return;if(kk.indexOf('x-')===0||['accept','accept-language','origin','referer','user-agent','content-type'].includes(kk))headers[kk]=todos[k];});
  if(!headers['x-powerbi-resourcekey'])throw new Error('Cabeçalho x-powerbi-resourcekey ausente na sessão copiada.');
  const corpo=JSON.parse(amostra.body),q0=corpo.queries[0],cmd=q0.Query.Commands[0].SemanticQueryDataShapeCommand;
  return {url:amostra.url.replace(/\?.*$/,'')+'?synchronous=true',headers,modelId:corpo.modelId,applicationContext:q0.ApplicationContext,filtrosDaAmostra:cmd.Query.Where||[]};
 }finally{await browser.close();}
}
function criarCubo(nome,def){return {nome,def,colunas:null,dic:{},idx:{},dados:{},chaves:new Map(),linhas:0,chunks:0,duplicatasRemovidas:0,datasForaDoIntervalo:0};}
function tipoDaColuna(t){return t===1?'texto':t===7?'data':'num';}
function metadeDeValores(valores){const texto=valores.filter(v=>v!==null&&v!==undefined).map(String);return texto.slice(0,Math.ceil(texto.length/2));}
function adicionar(cubo,extras,dec,intervalo){
 cubo.chunks++;if(!dec.linhas.length)return;
 if(!cubo.colunas){cubo.colunas=Object.keys(extras).map(k=>({chave:k,tipo:'texto'})).concat(dec.colunas.map(c=>({chave:dsr.chaveDe(c.nome),tipo:tipoDaColuna(c.tipo)})));cubo.colunas.forEach(c=>{cubo.dados[c.chave]=[];if(c.tipo!=='num'){cubo.dic[c.chave]=[];cubo.idx[c.chave]=new Map();}});}
 else {const esperadas=Object.keys(extras).map(k=>({chave:k,tipo:'texto'})).concat(dec.colunas.map(x=>({chave:dsr.chaveDe(x.nome),tipo:tipoDaColuna(x.tipo)})));if(esperadas.length!==cubo.colunas.length||esperadas.some((x,i)=>x.chave!==cubo.colunas[i].chave||x.tipo!==cubo.colunas[i].tipo))throw new Error('Cubo '+cubo.nome+': esquema ou ordem das colunas mudou entre janelas.');}
 const nExtras=Object.keys(extras).length,nMedidas=Array.isArray(cubo.def.medidas)?cubo.def.medidas.length:0,nDims=Array.isArray(cubo.def.dims)?cubo.def.dims.length:dec.colunas.length-nMedidas;
 if(nDims<0||(Array.isArray(cubo.def.dims)&&Array.isArray(cubo.def.medidas)&&dec.colunas.length!==nDims+nMedidas))throw new Error('Cubo '+cubo.nome+': quantidade de colunas recebidas ('+dec.colunas.length+') difere das dimensões e medidas solicitadas ('+(nDims+nMedidas)+').');
 function codificar(chave,v){if(v===null||v===undefined)return -1;const m=cubo.idx[chave];let i=m.get(v);if(i===undefined){i=cubo.dic[chave].length;cubo.dic[chave].push(v);m.set(v,i);}return i;}
 dec.linhas.forEach((lin,nLinha)=>{
  if(!Array.isArray(lin)||lin.length!==dec.colunas.length)throw new Error('Cubo '+cubo.nome+': linha '+nLinha+' tem '+(lin&&lin.length)+' valores; esperado '+dec.colunas.length+'.');
  const valores=lin.slice();let fora=false;
  valores.forEach((v,i)=>{const col=dec.colunas[i];if(col.tipo===7&&v!==null){if(typeof v!=='number'||!Number.isFinite(v))throw new Error('Cubo '+cubo.nome+': data inválida na linha '+nLinha+'.');valores[i]=dsr.dataISO(v);if(intervalo&&(valores[i]<intervalo.de||valores[i]>intervalo.ate))fora=true;}});
  if(fora){cubo.datasForaDoIntervalo++;return;}
  for(let i=0;i<nMedidas;i++){const col=dsr.chaveDe(dec.colunas[nDims+i].nome),v=valores[nDims+i];if(col==='Qtde Passageiros'&&(typeof v!=='number'||!Number.isFinite(v)||v<0))throw new Error('Cubo '+cubo.nome+': Qtde Passageiros ausente, inválida ou negativa na linha '+nLinha+'.');if(v!==null&&(typeof v!=='number'||!Number.isFinite(v)))throw new Error('Cubo '+cubo.nome+': medida '+col+' não numérica na linha '+nLinha+'.');}
  const chave=JSON.stringify(Object.keys(extras).map(k=>extras[k]).concat(valores.slice(0,nDims)));
  const medidas=valores.slice(nDims);
  if(cubo.chaves.has(chave)){const anteriores=cubo.chaves.get(chave);if(anteriores.length!==medidas.length||anteriores.some((v,i)=>!Object.is(v,medidas[i])))throw new Error('Cubo '+cubo.nome+': registro duplicado com medidas conflitantes na linha '+nLinha+'.');cubo.duplicatasRemovidas++;return;}
  cubo.chaves.set(chave,medidas);
  Object.keys(extras).forEach(k=>cubo.dados[k].push(codificar(k,extras[k])));
  valores.forEach((v,i)=>{const col=cubo.colunas[nExtras+i];cubo.dados[col.chave].push(col.tipo==='num'?v:codificar(col.chave,v));});
  cubo.linhas++;
 });
}
function gravarCubo(cubo,estatisticas){const dir=path.join(SAIDA,'cubos');fs.mkdirSync(dir,{recursive:true});const conteudo={meta:Object.assign({nome:cubo.nome,linhas:cubo.linhas,geradoEm:new Date().toISOString()},estatisticas||{}),colunas:cubo.colunas||[],dicionarios:cubo.dic,dados:cubo.dados};const buf=zlib.gzipSync(Buffer.from(JSON.stringify(conteudo)),{level:9});fs.writeFileSync(path.join(dir,cubo.nome+'.json.gz'),buf);return buf.length;}
async function pool(tarefas,n){let i=0;const erros=[];await Promise.all(Array.from({length:n},async()=>{while(i<tarefas.length){const t=tarefas[i++];try{await t();}catch(e){guardarDiagnostico(e);erros.push(String(e&&e.message||e));}}}));return erros;}
function janelaCheia(dec){return !dec.completo||dec.linhas.length>=consulta.JANELA-1;}
function specIntervalo(def,de,ate){return {dims:def.dims,medidas:def.medidas,filtros:(def.filtros||[]).concat([Object.assign({},FILTRO_DATA,{de,ate})])};}
async function coletarIntervalo(exec,def,de,ate,emitir){
 const dec=await exec(specIntervalo(def,de,ate));
 if(!janelaCheia(dec)){emitir(de,ate,dec);return;}
 if(de===ate)throw new Error('Janela cheia mesmo para um único dia ('+de+') em '+def.nome+'.');
 const meio=addDias(de,Math.floor(diasEntre(de,ate)/2));await coletarIntervalo(exec,def,de,meio,emitir);await coletarIntervalo(exec,def,addDias(meio,1),ate,emitir);
}
// Cada mês tem até dez partições cronológicas contíguas. Busca o maior
// prefixo que cabe no limite e continua no dia seguinte até cobrir o mês.
async function coletarMesAteDezPartes(exec,def,de,ate,emitir){
 const inteira=await exec(specIntervalo(def,de,ate));
 if(!janelaCheia(inteira)){emitir(de,ate,inteira);return 1;}
 const partes=[];let inicio=de;
 while(inicio<=ate){
  if(partes.length>=10)throw new Error('O mês '+de.slice(0,7)+' exigiria mais de dez partições em '+def.nome+'; coleta interrompida sem declarar o mês completo.');
  let baixo=0,alto=diasEntre(inicio,ate),melhor=null;
  while(baixo<=alto){
   const meio=Math.floor((baixo+alto)/2),fim=addDias(inicio,meio),dec=await exec(specIntervalo(def,inicio,fim));
   if(!janelaCheia(dec)){melhor={de:inicio,ate:fim,dec};baixo=meio+1;}
   else alto=meio-1;
  }
  if(!melhor)throw new Error('O dia '+inicio+' ultrapassa '+consulta.JANELA+' linhas sozinho em '+def.nome+'; dividir apenas por datas não resolve. É necessária subdivisão por dimensões.');
  partes.push(melhor);inicio=addDias(melhor.ate,1);
 }
 partes.forEach(p=>emitir(p.de,p.ate,p.dec));return partes.length;
}
// Cubos em que um único dia já estoura a janela: o período fica inteiro e quem é dividido são os valores das
// dimensões ("está em" metade / "não está em" metade). As partes não se sobrepõem nem deixam sobra (o "não está em"
// leva também os vazios), então cada combinação sai em uma parte só e médias continuam corretas.
// Só emite depois de conferir que a soma da 1ª medida das partes é igual ao total do período.
const MAX_PARTES=400;
async function coletarPorDimensoes(exec,def,de,ate,emitir){
 const base=specIntervalo(def,de,ate),inteira=await exec(base);
 if(!janelaCheia(inteira)){emitir(de,ate,inteira);return 1;}
 const medida=def.medidas[0],partes=[];
 async function dividir(filtros,nivel){
  for(;nivel<base.dims.length;nivel++){
   const dim=base.dims[nivel],valores=await exec({dims:[dim],medidas:[medida],filtros});
   if(janelaCheia(valores))throw new Error('A lista de valores de '+dim.coluna+' não cabe em uma consulta.');
   const lista=valores.linhas.map(l=>l[0]),texto=lista.filter(v=>v!==null&&v!==undefined);
   if(lista.length<2||!texto.length)continue;
   const metade=metadeDeValores(lista);
   for(const tipo of ['em','naoEm']){
    const f=filtros.concat([{tipo,entidade:dim.entidade,coluna:dim.coluna,valores:metade}]),dec=await exec(Object.assign({},base,{filtros:f}));
    if(!janelaCheia(dec)){partes.push(dec);if(partes.length>MAX_PARTES)throw new Error('Mais de '+MAX_PARTES+' partes em '+def.nome+'.');}
    else await dividir(f,nivel);
   }
   return;
  }
  throw new Error('Não há mais dimensões para subdividir '+def.nome+'.');
 }
 await dividir(base.filtros,0);
 const porData=await exec({dims:[DATA],medidas:[medida],filtros:base.filtros});
 if(janelaCheia(porData))throw new Error('Total de conferência de '+def.nome+' veio incompleto.');
 const total=somarColunaAgrupada(porData.linhas,1,false,'Total de conferência'),i=base.dims.length;
 const soma=partes.reduce((s,p)=>s+somarColunaAgrupada(p.linhas.map(l=>[l[i]===null?0:l[i]]),0,true,'Parte de '+def.nome),0);
 if(soma!==total)throw new Error('A soma das partes ('+soma+') difere do total do período ('+total+') em '+def.nome+'.');
 partes.forEach(p=>emitir(de,ate,p));return partes.length;
}
async function coletarCubo(sessao,def,de,ate){
 const exec=spec=>consulta.executar(sessao,spec),cubo=criarCubo(def.nome,def),janelas=def.janela==='dia7'?janelasDeDias(de,ate,7):mesesEntre(de,ate);
 const tarefas=janelas.map(j=>()=>{const emitir=(d1,d2,dec)=>adicionar(cubo,def.janela==='dia7'?{}:{mes:d1.slice(0,7)},dec,{de:d1,ate:d2});const coleta=def.dividirPorDimensao?coletarPorDimensoes(exec,def,j.de,j.ate,emitir):def.janela==='mes'?coletarMesAteDezPartes(exec,def,j.de,j.ate,emitir):coletarIntervalo(exec,def,j.de,j.ate,emitir);return coleta.catch(e=>{if(e&&typeof e==='object')e.message=j.de+' a '+j.ate+': '+e.message;throw e;});});
 return {cubo,erros:await pool(tarefas,CONCORRENCIA)};
}
async function coletarCatalogo(sessao,def){const dec=await consulta.executar(sessao,{dims:def.dims,medidas:def.medidas||[],filtros:[]});if(!dec.completo||dec.linhas.length>=consulta.JANELA-1)throw new Error('Catálogo '+def.nome+' ultrapassou a janela de '+consulta.JANELA+' linhas.');const cubo=criarCubo(def.nome,def);adicionar(cubo,{},dec,null);return cubo;}
function somarColunaAgrupada(linhas,indice,permitirVazio,nome){if(!Array.isArray(linhas)||(!permitirVazio&&!linhas.length))throw new Error((nome||'Consulta agrupada')+' não retornou linhas.');let total=0;for(let i=0;i<linhas.length;i++){const v=linhas[i]&&linhas[i][indice];if(typeof v!=='number'||!Number.isFinite(v))throw new Error((nome||'Consulta agrupada')+' contém valor não numérico na linha '+i+'.');total+=v;}return total;}
function especificacaoReferenciaMensal(j){return {dims:[DATA],medidas:[QP],filtros:[Object.assign({},FILTRO_DATA,{de:j.de,ate:j.ate})]};}
async function totaisPorMes(sessao,de,ate){
 const exec=spec=>consulta.executar(sessao,spec),meses=mesesEntre(de,ate),ref={};
 const erros=await pool(meses.map(j=>async()=>{const dec=await exec(especificacaoReferenciaMensal(j));ref[j.de.slice(0,7)]=totalReferenciaMensal(dec,j.de.slice(0,7));}),CONCORRENCIA);
 return {ref,erros};
}
function somaPorMes(cubo){
 const out={};if(!cubo.colunas)return out;const q=cubo.dados['Qtde Passageiros'],chaveMes=cubo.dados.mes?'mes':cubo.dados.Data?'Data':null;if(!q||!chaveMes)return out;
 const dic=cubo.dic[chaveMes],col=cubo.dados[chaveMes];for(let i=0;i<q.length;i++){if(typeof q[i]!=='number'||!Number.isFinite(q[i])||q[i]<0)throw new Error('Cubo '+cubo.nome+': Qtde Passageiros inválida na linha '+i+' durante a soma mensal.');const m=String(dic[col[i]]).slice(0,7);out[m]=(out[m]||0)+q[i];}return out;
}
async function sondagem(sessao,ate){
 const out={};async function q(nome,spec){try{const dec=await consulta.executar(sessao,spec);out[nome]={colunas:dec.colunas.map(c=>c.nome),completo:dec.completo,nLinhas:dec.linhas.length,linhas:dec.linhas.slice(0,5000)};}catch(e){out[nome]={erro:String(e&&e.message||e)};}}
 const semRioCard={tipo:'naoEm',entidade:'dTipoTransacao',coluna:'tipo_transacao',valores:['RioCard']};
 await q('escopo_painel_2025_ate_hoje',{dims:[{entidade:'dCalendario',coluna:'MesAnoNum'},{entidade:'dCalendario',coluna:'MesAnoNome'}],medidas:[QP],filtros:[semRioCard,Object.assign({},FILTRO_DATA,{de:'2025-01-01',ate})]});
 await q('escopo_painel_2025_ate_20_12_2026',{dims:[{entidade:'dCalendario',coluna:'MesAnoNum'},{entidade:'dCalendario',coluna:'MesAnoNome'}],medidas:[QP],filtros:[semRioCard,Object.assign({},FILTRO_DATA,{de:'2025-01-01',ate:'2026-12-20'})]});
 await q('atualizacao',{dims:[],medidas:[{entidade:MEDIDAS,medida:'Atualizado em:'},{entidade:MEDIDAS,medida:'Última Validação'}],filtros:[]});
 await q('meses_com_dados',{dims:[{entidade:'dCalendario',coluna:'MesAnoNum'},{entidade:'dCalendario',coluna:'MesAnoNome'}],medidas:[QP],filtros:[]});
 for(const c of ['modo','consorcio','tipo_transacao','tipo_usuario','produto','meio_pagamento','cadastro_cliente','sentido'])await q('por_'+c,{dims:[F(c)],medidas:[QP],filtros:[]});
 return out;
}
async function main(){
 const t0=Date.now(),ate=process.env.DATA_FINAL||hoje();
 if(MODO!=='sondagem'&&MODO!=='completo')throw new Error('MODO inválido: use exatamente "sondagem" ou "completo".');
 if(!Number.isInteger(CONCORRENCIA)||CONCORRENCIA<1||CONCORRENCIA>10)throw new Error('CONCORRENCIA deve ser um inteiro entre 1 e 10.');
 validarPeriodo(INICIO,ate);fs.mkdirSync(SAIDA,{recursive:true});
 console.log('Período: '+INICIO+' a '+ate+' | modo: '+MODO+' | concorrência: '+CONCORRENCIA);
 const sessao=await capturarSessao();console.log('Sessão copiada (modelo '+sessao.modelId+').');
 const manifest={geradoEm:new Date().toISOString(),modo:MODO,periodo:{de:INICIO,ate},modeloId:sessao.modelId,filtrosDaAmostraDoPainel:sessao.filtrosDaAmostra,cubos:{},catalogos:{},verificacoes:{},erros:[]};
 const son=await sondagem(sessao,ate);fs.writeFileSync(path.join(SAIDA,'sondagem.json'),JSON.stringify(son,null,1));
 const totalInicial=son.meses_com_dados;
 if(!totalInicial||totalInicial.erro){const motivo=totalInicial&&totalInicial.erro||'resposta ausente';manifest.erros.push('Consulta agrupada de validação falhou: '+motivo);fs.writeFileSync(path.join(SAIDA,'manifest.json'),JSON.stringify(manifest,null,1));throw new Error('A consulta agrupada de validação falhou: '+motivo);}
 if(totalInicial.completo!==true||!Array.isArray(totalInicial.colunas)||totalInicial.colunas.length!==3||!Array.isArray(totalInicial.linhas)){const motivo='A consulta agrupada de validação retornou esquema incompleto ou janela truncada.';manifest.erros.push(motivo);fs.writeFileSync(path.join(SAIDA,'manifest.json'),JSON.stringify(manifest,null,1));throw new Error(motivo);}
 const totalInicialCalculado=somarColunaAgrupada(totalInicial.linhas,2,false,'Total agrupado de passageiros');if(!(totalInicialCalculado>0))throw new Error('A validação agrupada retornou total não positivo.');manifest.verificacoes.totalInicialCalculado=totalInicialCalculado;manifest.verificacoes.mesesComDados=totalInicial.linhas.length;
 console.log('Sondagem gravada. Total inicial calculado por agrupamento: '+totalInicialCalculado+'.');
 if(MODO==='completo'){
  for(const def of CATALOGOS){try{const cubo=await coletarCatalogo(sessao,def);manifest.catalogos[def.nome]={linhas:cubo.linhas,bytes:gravarCubo(cubo)};console.log('Catálogo '+def.nome+': '+cubo.linhas+' linhas');}catch(e){manifest.catalogos[def.nome]={erro:String(e.message||e)};console.log('Catálogo '+def.nome+' FALHOU: '+e.message);}}
  const ref=await totaisPorMes(sessao,INICIO,ate);manifest.verificacoes.referenciaMensal=ref.ref;if(ref.erros.length)manifest.erros=manifest.erros.concat(ref.erros.slice(0,10));
  for(const def of CUBOS){const ini=Date.now();try{
   const r=await coletarCubo(sessao,def,INICIO,ate),info={linhas:r.cubo.linhas,janelas:r.cubo.chunks,duplicatasRemovidas:r.cubo.duplicatasRemovidas,errosDeJanela:r.erros.slice(0,10),nErrosDeJanela:r.erros.length,datasForaDoIntervalo:r.cubo.datasForaDoIntervalo};
   if(def.verificar){const soma=somaPorMes(r.cubo),diverg=[];Object.keys(ref.ref).forEach(m=>{if((soma[m]||0)!==ref.ref[m])diverg.push({mes:m,cubo:soma[m]||0,referencia:ref.ref[m]});});info.verificacao={mesesConferidos:Object.keys(ref.ref).length,divergencias:diverg.slice(0,50),nDivergencias:diverg.length};}
   info.bytes=gravarCubo(r.cubo,{janela:def.janela});info.segundos=Math.round((Date.now()-ini)/1000);manifest.cubos[def.nome]=info;console.log('Cubo '+def.nome+': '+info.linhas+' linhas, '+info.nErrosDeJanela+' erro(s), '+info.segundos+'s'+(info.verificacao?', divergências: '+info.verificacao.nDivergencias:''));
   r.erros.slice(0,10).forEach(m=>console.log('  erro em '+def.nome+', janela '+String(m).slice(0,500)));
  }catch(e){manifest.cubos[def.nome]={erro:String(e.message||e)};console.log('Cubo '+def.nome+' FALHOU: '+e.message);}}
 }
 // Não sinalizar sucesso quando a coleta produziu dados parciais.
 const problemas=[];
 Object.keys(manifest.catalogos||{}).forEach(k=>{if(manifest.catalogos[k].erro)problemas.push('Catálogo '+k+': '+manifest.catalogos[k].erro);});
 Object.keys(manifest.cubos||{}).forEach(k=>{const v=manifest.cubos[k];if(v.erro)problemas.push('Cubo '+k+': '+v.erro);if(v.nErrosDeJanela)problemas.push('Cubo '+k+': '+v.nErrosDeJanela+' janela(s) falharam');if(v.datasForaDoIntervalo)problemas.push('Cubo '+k+': '+v.datasForaDoIntervalo+' data(s) fora do intervalo');if(v.verificacao&&v.verificacao.nDivergencias)problemas.push('Cubo '+k+': '+v.verificacao.nDivergencias+' divergência(s) na conferência mensal');});
 if(manifest.erros.length)problemas.push(...manifest.erros);
 manifest.duracaoSegundos=Math.round((Date.now()-t0)/1000);manifest.status=problemas.length?'incompleto':'concluido';manifest.problemas=problemas;
 fs.writeFileSync(path.join(SAIDA,'manifest.json'),JSON.stringify(manifest,null,1));
 if(problemas.length)throw new Error('Coleta incompleta: '+problemas.length+' problema(s). Manifest preservado. Primeiro problema: '+problemas[0]);
 console.log('Concluído em '+manifest.duracaoSegundos+'s.');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exit(1);});
module.exports={mesesEntre,janelasDeDias,coletarIntervalo,coletarMesAteDezPartes,coletarPorDimensoes,janelaCheia,specIntervalo,criarCubo,adicionar,metadeDeValores,somaPorMes,addDias,validarDataISO,validarPeriodo,somarColunaAgrupada,especificacaoReferenciaMensal,totalReferenciaMensal,CUBOS,CATALOGOS};
