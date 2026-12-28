const ROOT='https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Places_CouSub_ConCity_SubMCD/MapServer';
// State ANSI codes, used only to label results and filter a user-selected state.
const STATES='01 AL,02 AK,04 AZ,05 AR,06 CA,08 CO,09 CT,10 DE,11 DC,12 FL,13 GA,15 HI,16 ID,17 IL,18 IN,19 IA,20 KS,21 KY,22 LA,23 ME,24 MD,25 MA,26 MI,27 MN,28 MS,29 MO,30 MT,31 NE,32 NV,33 NH,34 NJ,35 NM,36 NY,37 NC,38 ND,39 OH,40 OK,41 OR,42 PA,44 RI,45 SC,46 SD,47 TN,48 TX,49 UT,50 VT,51 VA,53 WA,54 WV,55 WI,56 WY,72 PR'.split(',').map(s=>s.split(' '));
export const STATE_OPTIONS=STATES.map(([code,label])=>({code,label})).sort((a,b)=>a.label.localeCompare(b.label));
async function get(url,fetcher){
  const response=await fetcher(url,{signal:AbortSignal.timeout(12000),credentials:'omit'});
  if(!response.ok)throw Error('Search service unavailable.');
  const result=await response.json();if(result.error)throw Error('Search service unavailable.');return result;
}
export async function searchPlaces(name,state='',fetcher=fetch){
  name=name.trim();if(name.length<2||name.length>90)throw Error('Enter a city or town name.');
  if(state&&!STATES.some(([code])=>code===state))throw Error('Select a valid state.');
  const where="UPPER(BASENAME) = '"+name.toUpperCase().replaceAll("'","''")+"'"+(state?" AND STATE = '"+state+"'":"");
  const params=new URLSearchParams({where,outFields:'BASENAME,NAME,STATE,INTPTLAT,INTPTLON',returnGeometry:'false',resultRecordCount:'20',f:'json'});
  const layers=await Promise.all([4,5].map(i=>get(ROOT+'/'+i+'/query?'+params,fetcher)));
  return layers.flatMap(l=>l.features||[]).map(f=>{
    const a=f.attributes||{},abbr=STATES.find(([code])=>code===a.STATE)?.[1]||a.STATE;
    return {name:(a.BASENAME||a.NAME)+', '+abbr,lat:a.INTPTLAT==null?NaN:Number(a.INTPTLAT),lon:a.INTPTLON==null?NaN:Number(a.INTPTLON)};
  }).filter(p=>p.name&&!p.name.includes('undefined')&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<80&&Math.abs(p.lon)<179).slice(0,20);
}
export async function searchAddress(address,fetcher=fetch){
  address=address.trim();if(address.length<8||address.length>180)throw Error('Enter a complete U.S. station street address, city and state.');
  const params=new URLSearchParams({address,benchmark:'Public_AR_Current',format:'json'});
  const result=await get('https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?'+params,fetcher);
  return (result.result?.addressMatches||[]).map(m=>({name:m.matchedAddress,lat:m.coordinates?.y,lon:m.coordinates?.x})).filter(p=>typeof p.name==='string'&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)).slice(0,10);
}
export async function requestLocation(kind,query,state='',fetcher=fetch){
  const response=await fetcher('/district-location',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,query,state}),signal:AbortSignal.timeout(16000)});
  if(!response.ok)throw Error('Location search unavailable or invalid.');
  const result=await response.json();
  if(!Array.isArray(result.entries))throw Error('Location search unavailable.');
  return result.entries;
}
