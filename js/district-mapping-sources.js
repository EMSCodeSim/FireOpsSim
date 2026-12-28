// US Census TIGERweb road layers: https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation_LargeScale/MapServer
import {FRANKTOWN,boundsFor,queryFor,normalize} from './district-mapping-core.js';
export const TIGER_ROOT='https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation_LargeScale/MapServer';
export function isFranktownPreset(area){
  return ['lat','lon','km'].every(k=>Math.abs(area[k]-FRANKTOWN[k])<1e-7);
}
export function tigerUrl(layer,b){
  const geometry=[b.west,b.south,b.east,b.north].map(n=>n.toFixed(6)).join(',');
  const params={where:'1=1',geometry,geometryType:'esriGeometryEnvelope',inSR:'4326',outSR:'4326',spatialRel:'esriSpatialRelIntersects',outFields:'NAME,MTFCC',returnGeometry:'true',f:'json'};
  return TIGER_ROOT+'/'+layer+'/query?'+new URLSearchParams(params);
}
export function tigerRoadData(layers,sourceDate=null){
  if(!Array.isArray(layers)||layers.length!==3)throw Error('Census road data is incomplete.');
  const elements=[];
  layers.forEach((layer,index)=>{
    if(layer.error||layer.exceededTransferLimit||!Array.isArray(layer.features))throw Error('Census road data is incomplete. Try a smaller training area.');
    for(const f of layer.features){
      const name=typeof f.attributes?.NAME==='string'?f.attributes.NAME.trim():'';
      const highway=index===0?'primary':index===1?'secondary':'residential';
      if(!Array.isArray(f.geometry?.paths))throw Error('Census road geometry is incomplete.');
      for(const path of f.geometry.paths){
        if(!Array.isArray(path)||path.length<2)continue;
        if(path.some(p=>!Array.isArray(p)||!Number.isFinite(p[0])||!Number.isFinite(p[1])||Math.abs(p[0])>180||Math.abs(p[1])>90))throw Error('Census road geometry was invalid.');
        elements.push({type:'way',tags:{name,highway},geometry:path.map(p=>({lon:p[0],lat:p[1]}))});
      }
    }
  });
  return {elements,source:'tiger',sourceDate};
}
export async function loadRoadData(area,fetcher=fetch,onProgress=()=>{}){
  const bounds=boundsFor(area);
  async function get(url,timeout=18000){
    const response=await fetcher(url,{signal:AbortSignal.timeout(timeout),credentials:'omit'});
    if(!response.ok)throw Error('Map service returned HTTP '+response.status+'.');
    return response.json();
  }
  // A real, dated, same-origin snapshot guarantees the first training area
  // can load even when public mapping services are inaccessible.
  if(isFranktownPreset(area)){
    try{
      const snapshot=await get('/data/franktown-tiger-roads.json',6000);
      if(snapshot.source!=='tiger'||!isFranktownPreset(snapshot.area))throw Error('Unexpected map snapshot.');
      const raw=tigerRoadData(snapshot.layers,snapshot.sourceDate);normalize(raw,bounds);
      return raw;
    }catch{onProgress('Saved preset unavailable; checking live road sources…');}
  }
  try{
    const raw=await get('https://overpass-api.de/api/interpreter?data='+encodeURIComponent(queryFor(bounds)));
    normalize(raw,bounds);return {...raw,source:'osm'};
  }catch{
    onProgress('OpenStreetMap did not respond. Checking U.S. Census road data…');
    const layers=await Promise.all([0,1,2].map(layer=>get(tigerUrl(layer,bounds))));
    const raw=tigerRoadData(layers);normalize(raw,bounds);return raw;
  }
}
