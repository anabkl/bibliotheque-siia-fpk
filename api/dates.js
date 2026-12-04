import {list,put} from '@vercel/blob';
import {authorized} from '../lib/admin.js';
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  try {
    if(req.method==='GET'){
      const rows=[];
      let cursor;
      do {
        const page=await list({prefix:'dates/',cursor});
        for(const blob of page.blobs){
          const [,date,encoded]=blob.pathname.split('/');
          rows.push({date,title:Buffer.from(encoded,'base64url').toString('utf8')});
        }
        cursor=page.hasMore?page.cursor:undefined;
      }while(cursor);
      return res.json(rows);
    }
    if(req.method!=='POST')return res.status(405).end();
    if(!authorized(req))return res.status(403).json({error:'Clé administrateur incorrecte.'});
    const {date,title}=req.body||{};
    const stamp=Date.parse(date+'T00:00:00Z');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(stamp)||new Date(stamp).toISOString().slice(0,10)!==date||typeof title!=='string'||!title.trim()||title.length>100)
      return res.status(400).json({error:'Vérifiez la date et le titre.'});
    const entry={date,title:title.trim()};
    const path='dates/'+date+'/'+Buffer.from(entry.title).toString('base64url');
    await put(path,JSON.stringify(entry),{access:'public',addRandomSuffix:false,allowOverwrite:true,contentType:'application/json'});
    return res.status(201).json(entry);
  }catch{return res.status(503).json({error:'Calendrier temporairement indisponible.'});}
}
