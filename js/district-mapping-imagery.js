// Official Google Maps URLs work without an API key. Embeds are optional
// and must use a dedicated website-restricted Maps Embed API key.
export function imageryPoint(area, roads=[], selected=null) {
  if(selected){
    let longest=null, length=-1;
    for(const road of roads){
      if(road.key!==selected)continue;
      for(const [a,b] of road.segments){
        const dx=(b.lon-a.lon)*Math.cos((a.lat+b.lat)*Math.PI/360),dy=b.lat-a.lat;
        const l=dx*dx+dy*dy;
        if(l>length){longest=[a,b];length=l;}
      }
    }
    if(longest){const [a,b]=longest;return {lat:(a.lat+b.lat)/2,lon:(a.lon+b.lon)/2,zoom:17};}
  }
  return {lat:area.lat,lon:area.lon,zoom:Math.max(11,Math.min(16,Math.round(16-Math.log2(area.km))))};
}
export function imageryUrls(point,embedKey='') {
  if(!Number.isFinite(point.lat)||!Number.isFinite(point.lon)||!Number.isInteger(point.zoom)||Math.abs(point.lat)>90||Math.abs(point.lon)>180||point.zoom<0||point.zoom>21)throw Error('Invalid imagery location.');
  const center=point.lat.toFixed(6)+','+point.lon.toFixed(6);
  const make=(base,params)=>base+'?'+new URLSearchParams(params).toString();
  const base='https://www.google.com/maps/@';
  const result={
    satellite:make(base,{api:'1',map_action:'map',center,zoom:String(point.zoom),basemap:'satellite'}),
    street:make(base,{api:'1',map_action:'pano',viewpoint:center}),
    embedSatellite:null,embedStreet:null
  };
  if(embedKey){
    const root='https://www.google.com/maps/embed/v1/';
    result.embedSatellite=make(root+'view',{key:embedKey,center,zoom:String(point.zoom),maptype:'satellite'});
    result.embedStreet=make(root+'streetview',{key:embedKey,location:center});
  }
  return result;
}
