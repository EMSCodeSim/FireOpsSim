// Same-origin, bounded search. No generic proxy, credentials, storage, or address logging.
import {searchPlaces,searchAddress} from '../../js/district-mapping-location.js';
export const config={path:'/district-location',rateLimit:{windowLimit:20,windowSize:60,aggregateBy:['ip','domain']}};
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function handle(req,fetcher=fetch){
  if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'Expected a JSON POST.'},405);
  if(req.headers.get('origin')&&req.headers.get('origin')!==new URL(req.url).origin)return reply({error:'Invalid origin.'},403);
  try{
    const raw=await req.text();if(raw.length>700)return reply({error:'Request too large.'},413);
    const input=JSON.parse(raw),{kind,query,state=''}=input||{};
    if(!['city','address'].includes(kind)||typeof query!=='string'||typeof state!=='string'||query.length>180||state.length>2)return reply({error:'Invalid search.'},400);
    const entries=await (kind==='city'?searchPlaces(query,state,fetcher):searchAddress(query,fetcher));
    return reply({entries});
  }catch{return reply({error:'Search unavailable or invalid. Verify the location and retry.'},503);}
}
export default function handler(req){return handle(req);}
