import { mkdir, writeFile } from 'node:fs/promises';
const query = "[out:json][timeout:85];\nrel(65606);\nmap_to_area -> .london;\nnwr[\"amenity\"=\"pub\"](area.london);\nout center;\n";
let result;
for (const endpoint of ['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter','https://overpass.osm.ch/api/interpreter']) {
  try {
    const response = await fetch(endpoint + '?' + new URLSearchParams({data:query}),{signal:AbortSignal.timeout(100000)});
    if (!response.ok) throw Error('HTTP ' + response.status);
    const payload = await response.json();
    if (payload.remark || payload.elements?.length < 1500 || !Array.isArray(payload.elements)) throw Error(payload.remark || 'Incomplete result');
    result = payload;
    break;
  } catch (error) { console.error(endpoint,error.message); }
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
