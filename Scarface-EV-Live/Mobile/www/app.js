'use strict';
const $=id=>document.getElementById(id), dialog=document.querySelector('dialog');
const cities={Hyderabad:[17.385,78.4867],Bengaluru:[12.9716,77.5946],Chennai:[13.0827,80.2707],Mumbai:[19.076,72.8777],Delhi:[28.6139,77.209],Pune:[18.5204,73.8567],Vijayawada:[16.5062,80.648],Visakhapatnam:[17.6868,83.2185],Ahmedabad:[23.0225,72.5714],Kolkata:[22.5726,88.3639],Kochi:[9.9312,76.2673]};
let centre=cities.Hyderabad, directory=[],hosts=[],requests=[],received=[],markers,map,locationMarker,currentLocation,controller;
let locationWatchId=null,hasLocationFix=false,hostSnapshotLoaded=false,hostIds=new Set();
let manualSearchCentre=false;
let auth,db,api,user,authAPI,subscriptions=[],page='explore';
const config=window.SCARFACE_FIREBASE;
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const report=e=>{(dialog.open?$('error'):$('notice')).textContent=e.message||String(e)};
const run=fn=>async e=>{if(e)e.preventDefault();try{await fn(e)}catch(err){report(err)}};
function modal(title,content){
 $('heading').textContent=title;$('body').innerHTML=content;$('error').textContent='';
 if(!dialog.open)dialog.showModal();
}
$('close').onclick=()=>dialog.close();
function navigate(p){
 page=p;
 for(const id of ['explore','host','trips'])$(id).hidden=p!==id;
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.page===p));
 if(p==='explore'){map?.invalidateSize();if(!hasLocationFix)fitAllStations()}else if(!user)account();
 window.scrollTo(0,0);
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.page));
function km(c){
 const r=Math.PI/180,[a,b]=centre;
 const h=Math.sin((a-c.lat)*r/2)**2+Math.cos(a*r)*Math.cos(c.lat*r)*Math.sin((b-c.lon)*r/2)**2;
 return 12742*Math.asin(Math.sqrt(Math.min(1,h)));
}
function decode(elements){
 return elements.flatMap(e=>{
  const t=e.tags||{},p=e.center||e;
  if(!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||['private','no'].includes(t.access)||t.motorcar==='no')return [];
  const connectors=Object.keys(t).filter(k=>/^socket:[^:]+$/.test(k)&&!['0','no'].includes(t[k])).map(k=>k.slice(7).replaceAll('_',' '));
  return [{lat:p.lat,lon:p.lon,name:t.name||t.operator||t.network||'EV charging station',
   address:['addr:street','addr:suburb','addr:city'].map(k=>t[k]).filter(Boolean).join(', '),
   connector:connectors.join(', ')||'Connector unknown',info:[t.operator,t.opening_hours,t.access].filter(Boolean).join(' · ')}];
 });
}
function openForBooking(c){return Boolean(c.id&&c.enabled&&!c.lock&&c.owner!==user?.uid)}
function stationStatus(c){return !c.id?'Directory only':!c.enabled?'Paused':c.lock?'Reserved':c.owner===user?.uid?'Your charger':'Bookable'}
function showStations(){
 markers?.clearLayers();
 const term=$('filter').value.toLowerCase().trim();
 const radius=+$('radius').value;
 const list=[...hosts,...directory].filter(c=>km(c)<=radius&&(!$('only').checked||openForBooking(c))&&[c.name,c.address,c.connector].join(' ').toLowerCase().includes(term)).sort((a,b)=>km(a)-km(b));
 $('count').textContent=list.length+' nearby';$('stations').replaceChildren();
 for(const c of list){
  const btn=document.createElement('button');btn.className='station';
  btn.innerHTML=`<div class="row"><span class="pill ${c.id?'':'directory'}">${stationStatus(c)}</span><small>${km(c).toFixed(1)} km</small></div><b>${esc(c.name)}</b><small>${esc(c.connector)}<br>${esc(c.address)}</small>`;
  btn.onclick=()=>details(c);$('stations').append(btn);
 }
 for(const c of [...hosts,...directory.filter(x=>km(x)<=radius)]){
  if(markers)L.circleMarker([c.lat,c.lon],{radius:9,color:'white',weight:2,fillColor:c.id?(openForBooking(c)?'#008357':'#86552c'):'#344b75',fillOpacity:1,bubblingMouseEvents:false}).addTo(markers).bindTooltip(esc(c.name)).on('click',()=>details(c));
 }
}
function fitAllStations(){
 if(!map)return;
 const points=hosts.filter(c=>Number.isFinite(c.lat)&&Number.isFinite(c.lon)).map(c=>[c.lat,c.lon]);
 if(hasLocationFix&&currentLocation)points.push(currentLocation);
 if(!points.length)return;
 if(points.length===1){map.setView(points[0],14);return}
 map.fitBounds(L.latLngBounds(points),{padding:[36,36],maxZoom:13});
}
function stopLocationTracking(){
 if(locationWatchId===null)return;
 navigator.geolocation.clearWatch(locationWatchId);
 locationWatchId=null;
 $('gps').textContent='◎ My location';
}
function updateCurrentLocation(coords,follow=true){
 currentLocation=[coords.latitude,coords.longitude];hasLocationFix=true;
 $('position').textContent=`Your location · ${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)} · ±${Math.round(coords.accuracy)} m`;
 if(map){
  locationMarker?.remove();
  locationMarker=L.circleMarker(currentLocation,{radius:9,color:'white',weight:3,fillColor:'#1573f0',fillOpacity:1,interactive:false}).addTo(map).bindTooltip('Your location');
 }
 if(follow&&!manualSearchCentre){
  centre=currentLocation;
  $('search-position').textContent=`Search centre · ${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`;
  if(map)map.setView(centre,Math.max(map.getZoom(),15));
 }
 locationMarker?.bringToFront?.();
 showStations();
}
function directionsUrl(origin,destination){
 const params=new URLSearchParams({
  api:'1',
  origin:`${origin[0]},${origin[1]}`,
  destination:`${destination.lat},${destination.lon}`,
  travelmode:'driving'
 });
 return `https://www.google.com/maps/dir/?${params}`;
}
function startLocationTracking(){
 if(locationWatchId!==null)return;
 if(!window.isSecureContext||!navigator.geolocation){
  report('Current location requires HTTPS or localhost. Choose a city or tap the map instead.');
  if(!hasLocationFix)nearby();
  return;
 }
 manualSearchCentre=false;
 $('gps').textContent='Stop location tracking';
 $('position').textContent='Requesting your current location…';
 let firstFix=true,fallbackSearched=false;
 locationWatchId=navigator.geolocation.watchPosition(({coords:c})=>{
  const wasFirstFix=firstFix;
  firstFix=false;
  updateCurrentLocation(c);
  if(wasFirstFix)nearby();
 },error=>{
  if(error.code===1)stopLocationTracking();
  if(!hasLocationFix&&!fallbackSearched){
   fallbackSearched=true;
   $('position').textContent='Location unavailable · Hyderabad default';
   nearby();
  }
  report(error.code===1?'Location access denied. Allow it in browser site settings or choose a city.':'Waiting for a device location fix. Check location settings.');
 },{timeout:20000,enableHighAccuracy:true,maximumAge:0});
}
async function nearby(){
 controller?.abort();const req=controller=new AbortController();
 let timeout;
 directory=[];showStations();$('result').textContent='Looking up charging stations…';
 const [lat,lon]=centre.map(x=>x.toFixed(4));
 const q=`[out:json][timeout:15];nwr["amenity"="charging_station"](around:${+$('radius').value*1000},${lat},${lon});out center 250;`;
 try{
  let data;
  for(const domain of ['overpass-api.de','overpass.private.coffee']){
   const attempt=new AbortController();
   req.signal.addEventListener('abort',()=>attempt.abort(),{once:true});
   timeout=setTimeout(()=>attempt.abort(),18000);
   try{
    const response=await fetch('https://'+domain+'/api/interpreter',{method:'POST',body:new URLSearchParams({data:q}),signal:attempt.signal});
    if(response.ok){
     const json=await response.json();
     if(!json.remark&&Array.isArray(json.elements)){data=json;break}
    }
   }catch{if(req!==controller)return}finally{clearTimeout(timeout)}
   if(req!==controller)return;
   $('result').textContent='Trying another public station server…';
  }
  if(req!==controller)return;
  if(!data)throw Error();
  directory=decode(data.elements);
  $('result').textContent=directory.length?'OpenStreetMap results · Availability unverified':'No public stations found. Try a wider radius.';
 }catch{if(req===controller)$('result').textContent='Public lookup unavailable. Wait a moment and select Search this area to retry.'}
 finally{clearTimeout(timeout);if(req===controller)showStations()}
}
function moveSearchCentre(lat,lon,label,search=true,fit=true){
 centre=[lat,lon];$('search-position').textContent=`Search centre · ${label} · ${lat.toFixed(5)}, ${lon.toFixed(5)}`;
 if(map){
  if(fit){
   const r=+$('radius').value/111;
   map.fitBounds([[lat-r,lon-r],[lat+r,lon+r]],{padding:[8,8]});
  }
  locationMarker?.bringToFront?.();
 }
 if(search)nearby();else showStations();
}
function setupMap(){
 if(window.L){
  map=L.map('map').setView(centre,12);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(map);
  markers=L.layerGroup().addTo(map);
  map.on('dragstart',()=>{manualSearchCentre=true});
  map.on('click',e=>{manualSearchCentre=true;moveSearchCentre(e.latlng.lat,e.latlng.wrap().lng,'Selected point')});
 }else $('map').textContent='Map failed to load. Check your internet connection. City and GPS searches still work when online.';
 for(const name of Object.keys(cities))$('city').add(new Option(name,name));
 $('city').onchange=e=>{if(e.target.value){manualSearchCentre=true;moveSearchCentre(...cities[e.target.value],e.target.value)}e.target.value=''};
 $('radius').onchange=()=>moveSearchCentre(...centre,'Current search area');
 $('search').onclick=()=>{manualSearchCentre=true;const p=map?.getCenter().wrap();moveSearchCentre(...(p?[p.lat,p.lng]:centre),'Selected on map')};
 $('gps').onclick=()=>locationWatchId!==null?stopLocationTracking():startLocationTracking();
 $('filter').oninput=$('only').onchange=showStations;
 moveSearchCentre(...centre,'Hyderabad default',false,false);
 startLocationTracking();
}
function details(c){
 const directions=currentLocation
  ?`<a class="link" target="_blank" rel="noopener" href="${esc(directionsUrl(currentLocation,c))}">Directions from your current location ↗</a><p>Google Maps opens with your latest GPS position as the start and this charger’s saved map pin as the destination.</p>`
  :'<p>Waiting for your current location. Allow location access, then reopen this charger to get directions.</p>';
 modal(c.name,`<span class="pill">${stationStatus(c)}</span><p>${esc(c.address)}<br>${c.lat.toFixed(5)}, ${c.lon.toFixed(5)}</p><b>${esc(c.connector)}</b><p>${esc(c.info)}</p>${directions}
 ${!c.id?'<p>This is a public directory listing. Verify compatibility, access and operating hours before travelling.</p>':openForBooking(c)?'<label>Requested time now <select id="duration"><option value="30">30 min</option><option value="60" selected>1 hour</option><option value="120">2 hours</option></select></label><p>Host approval required. No payment is taken.</p><button id="request" class="primary">Request charge</button>':''}`);
 if($('request'))$('request').onclick=run(async()=>{
  if(!user)return account();
  const minutes=+$('duration').value;
  $('request').disabled=true;
  try{
   await api.addDoc(api.collection(db,'evBookings'),{station:c.id,host:c.owner,driver:user.uid,minutes,state:'pending',created:api.serverTimestamp(),updated:api.serverTimestamp()});
   dialog.close();navigate('trips');
  }finally{if($('request'))$('request').disabled=false}
 });
}
function account(){
 if(!config)return modal('Connect Firebase','<p>Map search is ready. For accounts and live bookings follow START-HERE.txt and fill in Mobile/www/firebase-config.js.</p>');
 if(!auth)return modal('Connection unavailable','<p>Check Firebase configuration and internet access. Reload the page to retry.</p>');
 if(user){
  modal('Your account',`<p>${esc(user.email)}</p><button id="logout">Sign out</button>`);
  $('logout').onclick=run(async()=>{await authAPI.signOut(auth);dialog.close();navigate('explore')});return;
 }
 modal('Driver & host access',`<form id="login"><label>Email<input type="email" name="email" required autocomplete="email"></label><label>Password<input type="password" minlength="6" name="password" required autocomplete="current-password"></label><div class="row"><button class="primary">Sign in</button><button value="create">Create account</button></div></form>`);
 $('login').onsubmit=run(async e=>{
  const data=new FormData(e.target),method=e.submitter?.value==='create'?'createUserWithEmailAndPassword':'signInWithEmailAndPassword';
  await authAPI[method](auth,data.get('email'),data.get('password'));dialog.close();
 });
}
$('account').onclick=account;
function addStation(){
 if(!user)return account();
 modal('List your charger',`<p>First select the exact site on Explore. The coordinates and details below will be visible to signed-in users. Only list a charger you control.</p><form id="listing">
 <label>Station name<input name="name" maxlength="70" required></label>
 <label>Public address<input name="address" maxlength="160" required></label>
 <label>Connector and power<input name="connector" placeholder="CCS2 · 50 kW" maxlength="65" required></label>
 <label>Latitude<input name="lat" type="number" min="-85" max="85" value="${centre[0].toFixed(6)}" step="any" required></label>
 <label>Longitude<input name="lon" type="number" min="-180" max="180" value="${centre[1].toFixed(6)}" step="any" required></label>
 <button class="primary">Publish listing</button></form>`);
 $('listing').onsubmit=run(async e=>{
  const d=Object.fromEntries(new FormData(e.target));d.lat=+d.lat;d.lon=+d.lon;
  await api.addDoc(api.collection(db,'evStations'),{...d,owner:user.uid,enabled:true,lock:''});dialog.close();navigate('host');
 });
}
$('add').onclick=$('register').onclick=addStation;
function actions(state,hosting){
 if(state==='pending')return hosting?['accepted','cancelled']:['cancelled'];
 if(state==='accepted')return hosting?['cancelled']:['active','cancelled'];
 return state==='active'?['completed']:[];
}
async function change(b,next){
 const ref=api.doc(db,'evBookings',b.id),site=api.doc(db,'evStations',b.station);
 await api.runTransaction(db,async tx=>{
  const booking=(await tx.get(ref)).data(),station=(await tx.get(site)).data();
  if(booking.state!==b.state||!actions(booking.state,user.uid===booking.host).includes(next))throw Error('Booking changed. Refresh and try again.');
  if(next==='accepted'){
   if(!station.enabled||station.lock)throw Error('This charger is paused or reserved.');
   tx.update(site,{lock:b.id});
  }else if(['completed','cancelled'].includes(next)&&booking.state!=='pending'){
   if(station.lock!==b.id)throw Error('This reservation changed.');
   tx.update(site,{lock:''});
  }
  tx.update(ref,{state:next,updated:api.serverTimestamp()});
 });
}
function button(parent,label,fn){
 const btn=document.createElement('button');btn.textContent=label;
 btn.onclick=run(async()=>{btn.disabled=true;try{await fn()}finally{btn.disabled=false}});parent.append(btn);
}
function panels(){
 for(const [id,items] of [['jobs',requests],['incoming',received],['mine',hosts.filter(c=>c.owner===user?.uid)]]){
  const target=$(id);target.textContent=!user?'Sign in to continue.':!items.length?'Nothing here yet.':'';
  for(const b of items){
   const card=document.createElement('article');target.append(card);
   if(id==='mine'){
    card.innerHTML=`<h3>${esc(b.name)}</h3><p>${esc(b.address)} · ${esc(b.connector)} · ${b.lock?'Reserved':b.enabled?'Open':'Paused'}</p>`;
    if(!b.lock)button(card,b.enabled?'Pause':'Reopen',()=>api.updateDoc(api.doc(db,'evStations',b.id),{enabled:!b.enabled}));
   }else{
    const c=hosts.find(s=>s.id===b.station);
    card.innerHTML=`<h3>${esc(c?.name||'Charging request')}</h3><span class="pill">${esc(b.state)}</span><p>${b.minutes} min · ${esc(b.created?.toDate().toLocaleString()||'Sending…')} · Ref ${esc(b.id.slice(0,6))}</p><div class="row"></div>`;
    for(const next of actions(b.state,id==='incoming')){
     const label={accepted:'Accept',cancelled:id==='incoming'&&b.state==='pending'?'Decline':'Cancel',active:'Start session',completed:'Complete session'}[next];
     button(card.lastElementChild,label,()=>change(b,next));
    }
   }
  }
 }
 const n=received.filter(x=>x.state==='pending').length;
 document.querySelector('[data-page="host"]').textContent=n?'Host ('+n+')':'Host';
}
async function connect(){
 panels();
 if(!config){$('notice').textContent='Map mode · Connect Firebase to publish chargers or request a booking.';return}
 if(!window.isSecureContext){$('notice').textContent='Use HTTPS or localhost to access accounts and bookings.';return}
 const [core,a,f]=await Promise.all(['app','auth','firestore'].map(name=>import(`https://www.gstatic.com/firebasejs/11.10.0/firebase-${name}.js`)));
 const app=core.initializeApp(config);api=f;authAPI=a;auth=a.getAuth(app);db=f.getFirestore(app);
 a.onAuthStateChanged(auth,u=>{
  subscriptions.forEach(stop=>stop());subscriptions=[];hosts=[];requests=[];received=[];user=u;
  $('account').textContent=u?u.email:'Sign in';$('notice').textContent=u?'':'Sign in to see host listings and book.';
  panels();showStations();
  if(!u)return;
  const watch=(q,set,after)=>subscriptions.push(f.onSnapshot(q,snap=>{
   if(user!==u)return;
   const items=snap.docs.map(d=>({...d.data(),id:d.id})).sort((x,y)=>(y.created?.seconds||0)-(x.created?.seconds||0));
   set(items);panels();showStations();after?.(items);
  },report));
  hostSnapshotLoaded=false;hostIds=new Set();
  watch(f.collection(db,'evStations'),x=>hosts=x,items=>{
   const added=items.some(c=>!hostIds.has(c.id));
   hostIds=new Set(items.map(c=>c.id));
   if((!hostSnapshotLoaded||added)&&!hasLocationFix)fitAllStations();
   hostSnapshotLoaded=true;
  });
  for(const field of ['driver','host'])watch(f.query(f.collection(db,'evBookings'),f.where(field,'==',u.uid)),x=>{if(field==='driver')requests=x;else received=x});
 });
}
setupMap();connect().catch(report);
