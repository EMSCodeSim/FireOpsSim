// One-shot browser location. No reverse-geocoding or continuous tracking.
import {boundsFor} from './district-mapping-core.js';
export function gpsArea(coords,km){
  if(!coords||!Number.isFinite(coords.latitude)||!Number.isFinite(coords.longitude))throw Error('The device did not return a valid location.');
  if(!Number.isFinite(coords.accuracy)||coords.accuracy<0||coords.accuracy>1000)throw Error('The reported location is too approximate. Enable precise location or enter a city or coordinates.');
  const area={name:'Current location — training area',lat:Number(coords.latitude.toFixed(4)),lon:Number(coords.longitude.toFixed(4)),km};
  boundsFor(area);
  return {area,accuracy:Math.round(coords.accuracy)};
}
export function deviceLocation(geolocation,km,timeoutMs=20000){
  if(!geolocation||typeof geolocation.getCurrentPosition!=='function')return Promise.reject(Error('Device location is unavailable. Use HTTPS and a compatible browser.'));
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Location request timed out. Check location permission and try again.')),timeoutMs);
    const fail=err=>{
      clearTimeout(timer);
      reject(Error(err?.code===1?'Location permission denied. Enable location access in your browser to try again.':err?.code===3?'Location request timed out. Try again outdoors or enter a location.':'Device location is unavailable. Check your connection and location settings.'));
    };
    try{
      geolocation.getCurrentPosition(position=>{
        clearTimeout(timer);
        try{resolve(gpsArea(position?.coords,km));}catch(e){reject(e);}
      },fail,{enableHighAccuracy:true,maximumAge:0,timeout:Math.min(15000,timeoutMs)});
    }catch(e){fail(e);}
  });
}
