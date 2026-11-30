import {createServer} from 'node:http';
import {readFileSync, writeFileSync, renameSync} from 'node:fs';
import {createHash,timingSafeEqual} from 'node:crypto';
import {resolve} from 'node:path';

const path = resolve(process.env.PUBLOVE_STATE || 'seating-state.json');
const config = JSON.parse(readFileSync(process.env.PUBLOVE_VENUES || 'venues.local.json','utf8'));
const venues = new Map();
for (const {staffCode, ...pub} of config) {
  if (!/^[a-z0-9-]+$/.test(pub.id) || venues.has(pub.id) || typeof staffCode !== 'string' || staffCode.length < 24 ||
      typeof pub.name !== 'string' || typeof pub.area !== 'string' || typeof pub.garden !== 'boolean' ||
      !Array.isArray(pub.beer) || !pub.beer.every(beer => typeof beer === 'string') ||
      !Number.isFinite(pub.lat) || Math.abs(pub.lat) > 90 || !Number.isFinite(pub.lng) || Math.abs(pub.lng) > 180) {
    throw new Error('Invalid venue configuration');
  }
  venues.set(pub.id,{pub,secret:hash(staffCode)});
}
let stored = {};
try {stored = JSON.parse(readFileSync(path,'utf8'));}
catch(error) {if (error.code !== 'ENOENT') throw error;}
const updates = new Map(Array.from(venues.keys(),id => [id,Object.hasOwn(stored,id) ? stored[id] : {}]));
const assets = new Map([['/',readFileSync(new URL('./index.html',import.meta.url))]]);
const levels = new Set(['plenty','standing','full']);
const hour = 3600000;

function hash(value) {return createHash('sha256').update(value).digest();}
function send(response,status,data,mime = 'application/json; charset=utf-8') {
  response.writeHead(status,{'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  response.end(mime.startsWith('application/json') ? JSON.stringify(data) : data);
}

async function handle(request,response) {
  const route = new URL(request.url,'http://localhost').pathname;
  if (request.method === 'GET' && assets.has(route)) return send(response,200,assets.get(route),'text/html; charset=utf-8');
  if (request.method === 'GET' && route === '/pubs/london.json') {
    try {return send(response,200,JSON.parse(readFileSync(new URL('./pubs/london.json',import.meta.url),'utf8')));}
    catch (error) {if (error.code !== 'ENOENT') throw error;return send(response,404,{error:'Catalogue unavailable'});}
  }
  if (request.method === 'GET' && route === '/api/state') {
    const current = Array.from(updates,([id,areas]) => [id,Object.fromEntries(
      Object.entries(areas).filter(([,status]) => Date.now() - status.at < hour)
    )]);
    return send(response,200,{pubs:Array.from(venues.values(),entry => entry.pub),updates:Object.fromEntries(current)});
  }
  if (request.method !== 'POST' || route !== '/api/status') return send(response,404,{error:'Not found'});
  if (request.headers['content-type'] !== 'application/json') return send(response,415,{error:'Expected JSON'});
  let body = '';
  request.setEncoding('utf8');
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 4096) {
      send(response,413,{error:'Update is too large'});
      return;
    }
  }
  let report;
  try {report = JSON.parse(body);} catch {return send(response,400,{error:'Invalid JSON'});}
  const {venue,area,level,key} = report ?? {};
  const entry = venues.get(venue);
  if (!entry || typeof key !== 'string' || !timingSafeEqual(hash(key),entry.secret)) return send(response,403,{error:'Invalid staff code'});
  if (!levels.has(level) || (area !== 'indoors' && !(area === 'garden' && entry.pub.garden))) {
    return send(response,400,{error:'Invalid seating update'});
  }

  const next = {...updates.get(venue),[area]:{level,at:Date.now()}};
  const snapshot = Object.fromEntries(updates);
  snapshot[venue] = next;
  writeFileSync(path + '.tmp',JSON.stringify(snapshot),{mode:0o600});
  renameSync(path + '.tmp',path);
  updates.set(venue,next);
  return send(response,200,{ok:true});
}

createServer((request,response) => {
  handle(request,response).catch(error => {
    console.error(error);
    if (!response.headersSent) send(response,500,{error:'Update service unavailable'});
    else response.end();
  });
}).listen(Number(process.env.PORT || 8080),process.env.PUBLOVE_HOST || '127.0.0.1');
