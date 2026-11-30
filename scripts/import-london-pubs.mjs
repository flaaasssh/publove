import { mkdir, writeFile } from 'node:fs/promises';
const query = "[out:json][timeout:85];\nrel(65606);\nmap_to_area -> .london;\nnwr[\"amenity\"=\"pub\"](area.london);\nout center;\n";
import { readFile } from 'node:fs/promises';
let result;
if (process.argv[2]) {
  const data = JSON.parse(await readFile(process.argv[2],'utf8'));
  const elements = data.features.map(({id,geometry,properties}) => {
    const type = properties.osm_type;
    const osmId = properties.osm_id;
    const points = geometry?.coordinates?.flat(Infinity) || [];
    let west=Infinity,east=-Infinity,south=Infinity,north=-Infinity;
    for (let i=0;i<points.length;i+=2) {
      west=Math.min(west,points[i]);east=Math.max(east,points[i]);
      south=Math.min(south,points[i+1]);north=Math.max(north,points[i+1]);
    }
    return {type,id:osmId,tags:properties,lon:(west+east)/2,lat:(south+north)/2};
  }).filter(item => item.tags.amenity === 'pub' && /^(node|way|relation)$/.test(item.type) && /^\d+$/.test(item.id));
  result = {elements};
}
if (!result) {
  const endpoints = ['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter','https://overpass.private.coffee/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
  try {
    result = await Promise.any(endpoints.map(async endpoint => {
      try {
        const response = await fetch(endpoint,{method:'POST',body:new URLSearchParams({data:query}),signal:AbortSignal.timeout(110000)});
        if (!response.ok) throw Error('HTTP ' + response.status);
        const payload = await response.json();
        if (payload.remark || !Array.isArray(payload.elements) || payload.elements.length < 1500) throw Error(payload.remark || 'Incomplete result');
        console.log('Using ' + endpoint);
        return payload;
      } catch (error) {
        console.error(endpoint,error.message);
        throw error;
      }
    }));
  } catch { /* The caller can provide a regional OSM extract. */ }
}
if (!result) throw Error('No complete Greater London snapshot received');
const records = new Map();
for (const item of result.elements) {
  const tags = item.tags || {};
  const name = tags.name?.trim();
  const {lat,lon} = item.center || item;
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
  const id = 'osm-' + item.type + '-' + item.id;
  records.set(id,{id,name,area:tags['addr:suburb'] || tags['addr:district'] || tags['addr:city'] || '',postcode:tags['addr:postcode'] || '',lat,lng:lon,beer:[],garden:tags.outdoor_seating === 'yes' ? true : tags.outdoor_seating === 'no' ? false : null});
}
const pubs = [...records.values()].sort((a,b) => a.name.localeCompare(b.name,'en-GB') || a.id.localeCompare(b.id));
if (pubs.length < 1500) throw Error('Too few named pubs in result');
await mkdir('pubs',{recursive:true});
await writeFile('pubs/london.json',JSON.stringify({source:'OpenStreetMap contributors',license:'ODbL-1.0',snapshot:result.osm3s?.timestamp_osm_base,pubs}) + '\n');
console.log('Imported ' + pubs.length + ' named London pubs');
