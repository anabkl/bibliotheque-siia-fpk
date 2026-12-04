import {list,put} from '@vercel/blob';
import {createHash} from 'node:crypto';
import {authorized} from '../lib/admin.js';
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  try{
    if(req.method==='GET'){
      const rows=[];let cursor;
      do {
        const page=await list({prefix:'supports/',cursor});
        for(const blob of page.blobs){
          const [,mod,,name]=blob.pathname.split('/');
          if(name)rows.push({module:decodeURIComponent(mod),title:decodeURIComponent(name).replace(/\.pdf$/i,''),url:blob.url,kind:'Cours PDF'});
        }
        cursor=page.hasMore?page.cursor:undefined;
      }while(cursor);
      return res.json(rows.reverse());
    }
    if(req.method!=='POST')return res.status(405).end();
    if(!authorized(req))return res.status(403).json({error:'Clé administrateur incorrecte.'});
    const {module:mod,title,data}=req.body||{};
    if(![mod,title].every(v=>typeof v==='string'&&v.trim()&&v.length<=100&&!/[\/\\\x00-\x1f]/.test(v))||typeof data!=='string'||data.length>4300000)return res.status(400).json({error:'Vérifiez le titre, le module et la taille du fichier.'});
    const pdf=Buffer.from(data,'base64');
    if(pdf.length>3*1024*1024||pdf.subarray(0,5).toString()!=='%PDF-')return res.status(400).json({error:'Choisissez un PDF de 3 Mo maximum.'});
    const blob=await put(['supports',encodeURIComponent(mod.trim()),createHash('sha256').update(pdf).digest('hex'),encodeURIComponent(title.trim())+'.pdf'].join('/'),pdf,{access:'public',contentType:'application/pdf',allowOverwrite:true,addRandomSuffix:false});
    return res.status(201).json({module:mod.trim(),title:title.trim(),url:blob.url,kind:'Cours PDF'});
  }catch{return res.status(503).json({error:'Le stockage est indisponible. Réessayez dans un instant.'});}
}
