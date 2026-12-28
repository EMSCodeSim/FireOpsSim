import {writeFileSync} from 'node:fs';
// This key is intentionally PUBLIC in the browser, restricted to Maps Embed API
// and the FireOpsSim website. No other API keys or secrets are read.
const key=(process.env.DISTRICT_MAPS_EMBED_PUBLIC_KEY||'').trim();
if(key&&!/^AIza[A-Za-z0-9_-]{35}$/.test(key))throw Error('DISTRICT_MAPS_EMBED_PUBLIC_KEY must be a dedicated Maps Embed browser key.');
writeFileSync(new URL('../js/district-mapping-imagery-config.js',import.meta.url),'// Public website-restricted Maps Embed key; generated at build.\nexport const embedKey = '+JSON.stringify(key)+';\n');
console.log('District imagery: '+(key?'optional free Embed API configured':'free keyless Maps links enabled'));
