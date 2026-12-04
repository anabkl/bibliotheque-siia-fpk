import {generateClientTokenFromReadWriteToken} from '@vercel/blob/client';
import {authorized} from '../lib/admin.js';

export const maxBytes = 100 * 1024 * 1024;

export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).end();
  if(!authorized(req))return res.status(403).json({error:'Clé administrateur incorrecte.'});
  const {module:moduleName,title,size,id}=req.body||{};
  const validName=value=>typeof value==='string' && value.trim() && value.length<=100 && !/[\/\\\x00-\x1f]/.test(value);
  if(!validName(moduleName)||!validName(title)||!Number.isSafeInteger(size)||size<5||size>maxBytes||!/^\w{8}-(\w{4}-){3}\w{12}$/.test(id)){
    return res.status(400).json({error:'Vérifiez le titre, le module et la taille du PDF (100 Mo maximum).'});
  }
  const pathname=['supports',encodeURIComponent(moduleName.trim()),id,encodeURIComponent(title.trim())+'.pdf'].join('/');
  try{
    const token=await generateClientTokenFromReadWriteToken({pathname,allowedContentTypes:['application/pdf'],maximumSizeInBytes:size,validUntil:Date.now()+60*60*1000,allowOverwrite:true,addRandomSuffix:false});
    return res.json({pathname,token});
  }catch{return res.status(503).json({error:'Autorisation de dépôt temporairement indisponible.'})}
}
