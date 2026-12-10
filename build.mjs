import { readFile, writeFile, mkdir, rename, rm, copyFile, mkdtemp } from 'node:fs/promises';
import { createDecipheriv } from 'node:crypto';
import { join } from 'node:path';
function decrypt(bytes, key, aad) {
  const decipher=createDecipheriv('aes-256-gcm',Buffer.from(key,'hex'),bytes.subarray(0,12));
  if(aad) decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(bytes.subarray(12,28));
  return Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]);
}
const lock='<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M5 7V5a3 3 0 0 1 6 0v2"/><rect x="3" y="7" width="10" height="7" rx="1.7"/></svg>';
const START='2026-11-29', END='2027-01-06';
const tz='America/Argentina/Buenos_Aires';
const fmt = new Intl.DateTimeFormat('es-AR',{weekday:'long', day:'numeric',month:'long',timeZone:'UTC'});
function argDate(time) {
  const p = new Intl.DateTimeFormat('en', {timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(time);
  return ['year','month','day'].map(k=>p.find(v=>v.type===k).value).join('-');
}
const preview=process.argv[2]==='--preview';
if(process.argv.length!== (preview?5:2)) throw Error('Uso: node build.mjs [--preview YYYY-MM-DD lecturas.json]');
const today=preview?process.argv[3]:argDate(new Date());
if(!/^\d{4}-\d{2}-\d{2}$/.test(today) || new Date(today+'T00:00:00Z').toISOString().slice(0,10)!==today) throw Error('Fecha inválida');
const days=Array.from({length:39},(_,i)=>new Date(Date.UTC(2026,10,29+i)).toISOString().slice(0,10));
const phases=[['I','Adviento empieza',days.slice(0,7)],['II','Segunda semana',days.slice(7,14)],['III','Tercera semana',days.slice(14,21)],['IV','Camino a Belén',days.slice(21,26)],['✶','Navidad y Epifanía',days.slice(26)]];
const dates=(d)=>fmt.format(new Date(d+'T12:00:00Z'));
const cap=s=>s[0].toUpperCase()+s.slice(1);
const e=s=>String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const phase=d=>d==='2026-12-24'?'Nochebuena': d==='2026-12-25'?'Navidad':d===END?'Epifanía':d==='2026-12-08'?'Inmaculada Concepción':d==='2026-12-13'?'Domingo de Gaudete':'';
const star='<svg aria-hidden="true" viewBox="0 0 100 100" class="flame"><path d="M50 4 Q55 44 96 50 Q55 56 50 96 Q44 56 4 50 Q44 44 50 4Z" fill="currentColor"/><circle cx="80" cy="19" r="3" fill="currentColor"/><circle cx="20" cy="83" r="2.5" fill="currentColor"/></svg>';
function shell(title, body, up='') {
return '<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="theme-color" content="#28202f"><meta name="description" content="Una nota por día, de Adviento a Epifanía."><title>'+e(title)+'</title><link rel="stylesheet" href="'+up+'style.css"></head><body>'+body+'<footer>De Adviento a Epifanía <span aria-hidden="true">·</span> 2026–27</footer></body></html>';
}
const staging=await mkdtemp('.dist-');
try {
await copyFile('style.css', join(staging,'style.css'));
await writeFile(join(staging,'robots.txt'),'User-agent: *\nDisallow: /\n');
if(today<START || today>END) {
  await writeFile(join(staging,'index.html'),shell('Un ratito de luz','<main class="wrap"><div class="hero">'+star+'<p class="eyebrow">Adviento &amp; Navidad</p><h1>Un ratito de luz</h1><p>'+ (today<START?'La primera ventana se abre el 29 de noviembre.':'El calendario terminó el 6 de enero. Gracias por haber pasado por acá.')+'</p></div></main>'));
} else {
  let records;
  const key=process.env.CALENDAR_KEY ?? '';
  if(preview) records=JSON.parse(await readFile(process.argv[4],'utf8'));
  else {
    if(!/^[0-9a-f]{64}$/i.test(key)) throw Error('Falta configurar el secreto CALENDAR_KEY de 64 caracteres hexadecimales');
    const b=Buffer.from((await readFile('lecturas.enc','utf8')).trim(),'base64');
    records=JSON.parse(decrypt(b,key));
  }
  if(records.length!==days.length || records.some((v,i)=>v.date!==days[i]||!v.title||!v.note||!v.source||!v.art?.alt||!Number.isInteger(v.art.width ?? v.art.w)||!Number.isInteger(v.art.height ?? v.art.h)||!/^https:\/\/(?:(?:www|press)\.vatican\.va|(?:www\.)?franciscanos\.org|www\.carmelitas\.es|www\.cervantesvirtual\.com)\//.test(v.url)))throw Error('Revisar las 39 lecturas y sus referencias');
  const r=Object.fromEntries(records.map(v=>[v.date,v]));
  const hero='<div class="hero">'+star+'<p class="eyebrow">Adviento &amp; Navidad</p><h1>Un ratito de luz</h1><p>Te dejé una nota y una imagen para cada día. Abrí la de hoy o volvé a las anteriores, a tu ritmo.</p></div>';
  const jump='<a class="today" href="dia/'+today+'.html"><div><span class="eyebrow">'+e(cap(dates(today)))+'</span><strong>Abrir la ventana de hoy</strong></div><span aria-hidden="true">→</span></a>';
  const grid=phases.map(([n,t,list], i)=>'<section class="phase" aria-labelledby="p'+i+'"><h2 id="p'+i+'"><span aria-hidden="true">'+n+'</span> '+e(t)+'</h2><div class="grid">'+list.map(d=>{
    const label=d.slice(-2).replace(/^0/,'')+' <small>'+({11:'NOV',12:'DIC',1:'ENE'}[+d.slice(5,7)])+'</small>';
    return d<=today?'<a class="door '+(d===today?' current':'')+'" href="dia/'+d+'.html" aria-label="'+e(cap(dates(d))+(d===today?', hoy':''))+'" '+(d===today?'aria-current="date"':'')+'>'+label+'</a>':'<span class="door locked" aria-label="'+e(cap(dates(d))+', todavía cerrada')+'">'+label+' <span class="lock" aria-hidden="true">'+lock+'</span></span>';
  }).join('')+'</div></section>').join('');
  await writeFile(join(staging,'index.html'),shell('Un ratito de luz','<main class="wrap">'+hero+jump+'<div class="calendar">'+grid+'</div></main>'));
  await mkdir(join(staging,'dia'));
  await mkdir(join(staging,'arte'));
  for(const d of days.filter(d=>d<=today)){
    const v=r[d], prev=days[days.indexOf(d)-1], next=days[days.indexOf(d)+1];
    const path=d+'.webp';
    const artBytes=preview ? await readFile(join('../art-plain',path)) : decrypt(await readFile(join('art',d+'.enc')),key,'adv-art-v1:'+d);
    if(artBytes.subarray(8,12).toString()!=='WEBP') throw Error('Imagen inválida para '+d);
    await writeFile(join(staging,'arte',path),artBytes);
    const asset='../arte/'+path;
    const illustration='<figure class="illustration"><div class="art-frame"><img src="'+asset+'" width="'+v.art.w+'" height="'+v.art.h+'" alt="'+e(v.art.alt)+'" fetchpriority="high" decoding="async"></div><figcaption><a class="download" href="'+asset+'" download="Un-ratito-de-luz-'+path+'">Guardar imagen <span aria-hidden="true">↓</span></a></figcaption></figure>';
    const quote=v.quote?'<figure class="quote"><blockquote>«'+e(v.quote)+'»</blockquote><figcaption>'+e(v.by)+'</figcaption></figure>':'';
    const nav='<nav aria-label="Otras ventanas">'+(prev?'<a href="'+prev+'.html">← Anterior</a>':'')+(next&&next<=today?'<a href="'+next+'.html">Siguiente →</a>':'')+'</nav>';
    await writeFile(join(staging,'dia',d+'.html'),shell(v.title+' · Un ratito de luz','<main class="wrap letterwrap"><a class="back" href="../">← Volver al calendario</a><article class="letter"><header><p class="eyebrow">'+e(cap(dates(d)))+(phase(d)?' · '+phase(d):'')+'</p><h1>'+e(v.title)+'</h1></header><div class="lettergrid">'+illustration+'<div class="reading">'+quote+'<p class="note">'+e(v.note)+'</p><aside><span>Para leer un poco más</span><a href="'+e(v.url)+'">'+e(v.source)+' ↗</a></aside></div></div></article>'+nav+'</main>','../'));
  }
}
await rm('dist',{recursive:true,force:true});
await rename(staging,'dist');
} catch(error) {await rm(staging,{recursive:true,force:true});throw error;}
console.log('Sitio generado para '+ today+' (Argentina)');
