import {createHash,timingSafeEqual} from 'node:crypto';
const digest=s=>createHash('sha256').update(s).digest();
export function authorized(req){
  const key=process.env.LIBRARY_ADMIN_KEY;
  return Boolean(key && timingSafeEqual(digest(req.headers.authorization || ''),digest('Bearer '+key)));
}
