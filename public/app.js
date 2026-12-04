const el=id=>document.getElementById(id),make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const modules=['Administration des bases de données','Apprentissage automatique avancé','Intelligence artificielle par réseaux profonds','Initiatives citoyennes et durabilité universitaire','Statistique et analyse de données','Python for DataScience','Anglais'];
let docs=[],active='';
const fold=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const palette=[['#dfebd0','#588651'],['#f1dfcd','#b47148'],['#e1def1','#8172a7'],['#d7e9ec','#568d99']];
function paint(canvas,hero=false,index=0){
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const d=Math.min(devicePixelRatio,2);canvas.width=w*d;canvas.height=h*d;
 const c=canvas.getContext('2d');c.scale(d,d);
 const [bg,ink]=palette[index%4];c.fillStyle=hero?'#123c34':bg;c.fillRect(0,0,w,h);c.strokeStyle=hero?'#b8de8b':ink;c.lineWidth=hero?.85:1;
 const line=points=>{c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke()};
 const project=(u,v)=>{const z=hero?Math.sin(u*3+v*1.8)*.45+Math.cos(v*3.2-u)*.27:index%4===0?Math.sin(3*u+2*v)*.45:index%4===1?Math.max(-.5,.72-1.2*Math.max(Math.abs(u),Math.abs(v))):index%4===2?Math.sin(3*(u*u+v*v))*.3:(u*u-v*v)*.45;
 return [w*(.5+.32*u+.17*v),h*(.53+.12*u-.17*v-.43*z)]};
 for(let j=0;j<=32;j++){const a=j/16-1;line(Array.from({length:65},(_,k)=>project(a,k/32-1)));if(j%2===0)line(Array.from({length:65},(_,k)=>project(k/32-1,a)))}
}
function render(){
 const q=fold(el('query').value.trim()),available=[...new Set([...modules,...docs.map(x=>x.module)])];
 el('cards').replaceChildren();let hits=0;
 available.forEach((m,i)=>{const rows=docs.filter(x=>x.module===m);
 if(q&&!fold(m).includes(q)&&!rows.some(x=>fold(x.title).includes(q)))return;
 hits++;const btn=make('button',''),art=make('div',''),cv=make('canvas','');btn.className='card';btn.setAttribute('aria-pressed',String(m===active));art.className='art';art.append(cv);btn.append(art,make('strong',m),make('small',rows.length+' support'+(rows.length>1?'s':'')));el('cards').append(btn);paint(cv,false,i);btn.onclick=()=>{active=m;render();el('supports').scrollIntoView()}});
 if(!hits)el('cards').append(make('p','Aucun module correspondant.'));
 el('heading').textContent=active||'Tous les supports';el('reset').hidden=!active;el('list').replaceChildren();
 const filtered=docs.filter(x=>(!active||active===x.module)&&fold(x.title+' '+x.module).includes(q));
 for(const x of filtered){const row=make('div',''),icon=make('span','PDF'),desc=make('div',''),link=make('a','Ouvrir le PDF');row.className='row';icon.className='fileicon';desc.append(make('strong',x.title),make('small',x.module+' · '+x.kind));Object.assign(link,{href:x.url,target:'_blank',rel:'noopener noreferrer'});link.setAttribute('aria-label','Ouvrir '+x.title);row.append(icon,desc,link);el('list').append(row)}
 if(!filtered.length)el('list').append(make('p',q?'Aucun support pour cette recherche.':'Aucun PDF déposé pour le moment.'));
}
el('reset').onclick=()=>{active='';render()};el('query').oninput=()=>{active='';render()};el('admin').onclick=()=>{el('mod').value=active||modules[0];el('dialog').showModal()};el('close').onclick=()=>el('dialog').close();
render();paint(el('wave'),true);window.addEventListener('resize',()=>{render();paint(el('wave'),true)});

for(const name of modules)el('mod').append(make('option',name));
let pending=[];
el('file').onchange=()=>{
  pending=Array.from(el('file').files,file=>({file,id:crypto.randomUUID(),done:false,title:file.name.replace(/\.pdf$/i,'').slice(0,100)}));
  el('queue').replaceChildren();el('msg').textContent='';
  for(const item of pending){
    const label=make('label','Titre · '+item.file.name),input=document.createElement('input');
    input.value=item.title;input.required=true;input.maxLength=100;
    input.oninput=()=>{item.title=input.value.trim()};label.append(input);el('queue').append(label);
  }
};
async function post(path,body,key){
  const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(body)});
  const result=await res.json();
  if(!res.ok)throw Error(result.error||'Enregistrement impossible.');
  return result;
}
el('publish').onsubmit=async e=>{
  e.preventDefault();
  const oversized=pending.find(item=>item.file.size>100*1024*1024);
  if(oversized){el('msg').textContent=oversized.file.name+' dépasse 100 Mo.';return}
  const mod=el('mod').value,key=el('secret').value;
  const controls=[...el('publish').elements];controls.forEach(x=>x.disabled=true);
  try{
    for(const [i,item] of pending.entries()){
      if(item.done)continue;
      el('msg').textContent='Publication '+(i+1)+' / '+pending.length+' · '+item.file.name;
      if(await item.file.slice(0,5).text()!=='%PDF-')throw Error(item.file.name+' ne contient pas un PDF valide.');
      const {pathname,token}=await post('/api/upload-token',{module:mod,title:item.title,size:item.file.size,id:item.id},key);
      const {put}=await import('/blob-client.js');
      const blob=await put(pathname,item.file,{access:'public',token,contentType:'application/pdf',multipart:item.file.size>8*1024*1024,
        onUploadProgress:({percentage})=>{el('msg').textContent=(i+1)+' / '+pending.length+' · '+item.file.name+' · '+Math.round(percentage)+' %'}
      });
      const row={module:mod,title:item.title,url:blob.url,kind:'Cours PDF'};
      item.done=true;docs=[row,...docs.filter(x=>x.url!==row.url)];
    }
    active=mod;el('query').value='';el('info').textContent=pending.length+' PDF publié(s).';pending=[];el('queue').replaceChildren();
    el('publish').reset();el('dialog').close();el('msg').textContent='';el('supports').scrollIntoView();
  }catch(err){el('msg').textContent=pending.filter(x=>x.done).length+' / '+pending.length+' publié(s). '+(err.message||'Erreur de lecture.')+' Vous pouvez reprendre l’envoi.'}
  finally{controls.forEach(x=>x.disabled=false);render()}
};
const initialEvents=[
  {date:'2026-12-16',title:'Date limite de remise des TP de statistique'},
  {date:'2026-12-23',title:'Examen de statistique'}
];
let events=[...initialEvents];
function showEvents(){
  const unique=new Map(events.map(x=>[x.date+'|'+x.title,x]));
  el('events').replaceChildren();
  for(const x of [...unique.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title))){
    const row=make('li',''),time=make('time',new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(x.date+'T12:00:00Z')));
    time.dateTime=x.date;row.append(time,make('strong',x.title));el('events').append(row);
  }
}
el('agenda').onclick=async()=>{
  showEvents();el('dates').showModal();
  try{const res=await fetch('/api/dates');if(!res.ok)throw Error();events=[...initialEvents,...await res.json()];showEvents();el('dates-status').textContent=''}
  catch{el('dates-status').textContent='Chargement des dates ajoutées impossible.'}
};
el('close-dates').onclick=()=>el('dates').close();
el('new-event').onsubmit=async e=>{
  e.preventDefault();const submit=el('new-event').querySelector('button');submit.disabled=true;
  try{const row=await post('/api/dates',{date:el('day').value,title:el('event-title').value},el('event-key').value);events.push(row);showEvents();el('new-event').reset();el('event-status').textContent='Date enregistrée.'}
  catch(err){el('event-status').textContent=err.message}finally{submit.disabled=false}
};

try{const r=await fetch('/api/supports');if(!r.ok)throw Error();docs=[...await r.json(),...docs];render()}catch{el('info').textContent='Les cours déposés sont temporairement indisponibles.'}
