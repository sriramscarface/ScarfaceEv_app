'use strict';
const $=id=>document.getElementById(id), dialog=document.querySelector('dialog');
const cities={Hyderabad:[17.385,78.4867],Bengaluru:[12.9716,77.5946],Chennai:[13.0827,80.2707],Mumbai:[19.076,72.8777],Delhi:[28.6139,77.209],Pune:[18.5204,73.8567],Vijayawada:[16.5062,80.648],Visakhapatnam:[17.6868,83.2185],Ahmedabad:[23.0225,72.5714],Kolkata:[22.5726,88.3639],Kochi:[9.9312,76.2673]};
const hostEmails=new Set(['sriram@scarfaceev.com','hasith@scarfaceev.com','vinaykumarpatel1126@gmail.com']);
let centre=cities.Hyderabad, directory=[],hosts=[],requests=[],received=[],markers,map,locationMarker,currentLocation,controller;
let locationWatchId=null,hasLocationFix=false,hostSnapshotLoaded=false,hostIds=new Set(),mapInitialized=false;
let manualSearchCentre=false;
let user,page='explore',pollTimer,otpRequested=false;
let demoMode=false;
let bookingFilter='all';
const vehicleStorageKey='scarfaceEvVehicles';
const settingsStorageKey='scarfaceEvSettings';
const favouritesStorageKey='scarfaceEvFavourites';
let vehicles=JSON.parse(window.localStorage.getItem(vehicleStorageKey)||'[]');
let favourites=JSON.parse(window.localStorage.getItem(favouritesStorageKey)||'[]');
let savedSettings=JSON.parse(window.localStorage.getItem(settingsStorageKey)||'{}');
const sessionKey='scarfaceApiSession';
let sessionToken=window.localStorage.getItem(sessionKey);
const apiBase=(window.SCARFACE_API_URL||window.localStorage.getItem('scarfaceApiBaseURL')||'').replace(/\/$/,'');
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function dateValue(value){
 if(value?.toDate)return value.toDate();
 const date=new Date(value);
 return Number.isNaN(date.getTime())?new Date():date;
}
async function apiRequest(path,options={}){
 const headers={...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})};
 if(sessionToken)headers.Authorization=`Bearer ${sessionToken}`;
 const response=await fetch(apiBase+path,{...options,headers});
 if(response.status===204)return null;
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(data.error||`Request failed (${response.status}).`);
 return data;
}
function localPreviewAvailable(){return ['localhost','127.0.0.1'].includes(window.location.hostname)}
function isHostEmail(email){return hostEmails.has(String(email||'').trim().toLowerCase())}
function isHostUser(u=user){return demoMode?isHostEmail(u?.email):Boolean(u?.roles?.includes('host')||u?.roles?.includes('admin'))}
function setProfileButton(){
 const label=isHostUser()?'Admin':user?.displayName||user?.email||'Account';
 if($('account')){
  $('account').setAttribute?.('aria-label',label);
  if(demoMode||document.body?.classList?.contains?.('admin-mode')){
   const initial=(label.trim().charAt(0)||'?').toUpperCase();
   $('account').innerHTML=`<span>${esc(initial)}</span><b>Admin</b><i>›</i>`;
  }else $('account').textContent=(label.trim().charAt(0)||'?').toUpperCase();
 }
}
function showRoleDashboard(u){
 const admin=isHostUser(u);
 const customerNav=document.querySelector('[data-page="customer"]');
 const hostNav=document.querySelector('[data-page="host"]');
 if(customerNav)customerNav.hidden=admin;
 if(hostNav)hostNav.hidden=!admin;
 if($('register'))$('register').hidden=!admin||demoMode;
 if($('add'))$('add').hidden=!admin||demoMode;
 if($('menu-toggle'))$('menu-toggle').hidden=!admin;
 if($('admin-sidebar'))$('admin-sidebar').hidden=!admin;
 document.body?.classList?.toggle?.('admin-mode',admin);
 closeAdminMenu();
 if(admin){
  document.querySelectorAll('[data-admin-page]').forEach(item=>item.classList.toggle('on',item.dataset.adminPage==='dashboard'));
 }else closeAdminMenu();
 navigate(admin?'host':'customer');
}
const report=e=>{
 const target=dialog.open?$('error'):(!$('auth-screen').hidden?$('auth-error'):$('notice'));
 if($('auth-status'))$('auth-status').textContent='';
 if(target)target.textContent=e.message||String(e);
};
const run=fn=>async e=>{if(e)e.preventDefault();try{await fn(e)}catch(err){report(err)}};
function modal(title,content){
 $('heading').textContent=title;$('body').innerHTML=content;$('error').textContent='';
 if(!dialog.open)dialog.showModal();
}
$('close').onclick=()=>dialog.close();
function openAdminMenu(){
 $('admin-sidebar').classList?.add?.('open');
 $('menu-overlay').hidden=false;
 $('menu-toggle').setAttribute?.('aria-expanded','true');
 document.body?.classList?.add?.('menu-open');
}
function closeAdminMenu(){
 $('admin-sidebar').classList?.remove?.('open');
 $('menu-overlay').hidden=true;
 $('menu-toggle').setAttribute?.('aria-expanded','false');
 document.body?.classList?.remove?.('menu-open');
}
$('menu-toggle').onclick=()=>$('admin-sidebar').classList.contains('open')?closeAdminMenu():openAdminMenu();
$('menu-overlay').onclick=closeAdminMenu;
document.querySelectorAll('[data-admin-page]').forEach(button=>{
 button.onclick=()=>{
  document.querySelectorAll('[data-admin-page]').forEach(item=>item.classList.toggle('on',item===button));
  const pageName=button.dataset.adminPage;
  closeAdminMenu();
  if(pageName==='dashboard')navigate('host');
  else if(pageName==='requests'){navigate('host');$('service-requests-section')?.scrollIntoView({behavior:'smooth'})}
  else if(pageName==='stations'){navigate('host');$('charger-details-section')?.scrollIntoView({behavior:'smooth'})}
  else if(pageName==='technicians')modal('Technicians','<p><strong>Technician Details</strong></p><div class="technician-table"><p><b>TECH-001</b><span>Rahul Varma</span></p><p><b>TECH-002</b><span>Kiran Kumar</span></p><p><b>TECH-003</b><span>Arjun Mehta</span></p><p><b>TECH-004</b><span>Sriram</span></p><p><b>TECH-005</b><span>Hasith</span></p></div>');
  else if(pageName==='accounts')modal('Admin Accounts','<p>Demo admin accounts</p><ul><li>sriram@scarfaceev.com</li><li>hasith@scarfaceev.com</li><li>vinaykumarpatel1126@gmail.com</li></ul>');
  else if(pageName==='profile')account();
  else if(pageName==='settings')modal('Settings','<p>Application settings will be available here.</p>');
 };
});
$('admin-logout').onclick=()=>{
 closeAdminMenu();
 if(demoMode){location.reload();return}
 window.localStorage.removeItem(sessionKey);sessionToken=null;
 apiRequest('/api/auth/logout',{method:'POST'}).catch(report).finally(()=>location.reload());
};
function navigate(p){
 if(!user){account();return}
 if(p==='host'&&!isHostUser())p='customer';
 if(p==='customer'&&isHostUser())p='host';
 page=p;
 for(const id of ['customer','explore','host','trips'])$(id).hidden=p!==id;
 document.querySelectorAll('.role-nav button').forEach(b=>b.classList.toggle('on',b.dataset.page===p));
 if(p==='customer'){
  $('customer')?.classList?.add?.('customer-dashboard');
  refreshCustomerDashboard();
 }
 if(p==='explore'){
  setupMap();map?.invalidateSize();
  nearby();
  if(locationWatchId===null)startLocationTracking();
  if(!hasLocationFix)fitAllStations();
 }
 window.scrollTo(0,0);
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>navigate(b.dataset.page));
if($('customer-explore'))$('customer-explore').onclick=()=>navigate('explore');
if($('customer-bookings'))$('customer-bookings').onclick=()=>navigate('trips');
function refreshCustomerDashboard(){
 const hour=new Date().getHours();
 if($('day-period'))$('day-period').textContent=hour<12?'morning':hour<18?'afternoon':'evening';
 const name=user?.displayName||user?.email||'Customer';
 if($('customer-avatar'))$('customer-avatar').textContent=name.trim().charAt(0).toUpperCase();
 if($('customer-location'))$('customer-location').textContent=hasLocationFix?'Live GPS location enabled':'Use live GPS to find chargers near you';
 const active=requests.find(b=>['active','accepted'].includes(b.state));
 if($('customer-active-status'))$('customer-active-status').textContent=active
  ?`${active.state==='active'?'Charging active':'Booking confirmed'} · Ref ${active.id.slice(0,6).toUpper}`:'No active booking';
 const target=$('customer-nearby');
 if(!target)return;
 const nearbyStations=[...hosts,...directory].filter(c=>km(c)<=+$('radius').value).sort((a,b)=>km(a)-km(b)).slice(0,4);
 target.replaceChildren();
 if(!nearbyStations.length){
  target.innerHTML='<p>No nearby stations found yet. Open the map or use live GPS.</p>';
  return;
 }
 nearbyStations.forEach(c=>{
  const card=document.createElement('article');card.className='nearby-card';
  card.innerHTML=`<div class="row"><b>${esc(c.name)}</b><small>${km(c).toFixed(1)} km</small></div><small>${esc(c.connector||'Connector details pending')}</small><span class="pill">${esc(stationStatus(c))}</span>`;
  const viewButton=document.createElement('button');viewButton.textContent='View station';viewButton.onclick=()=>details(c);card.append(viewButton);
  target.append(card);
 });
}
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
 const chargerType=$('charger-type')?.value||'';
 const availability=$('availability-filter')?.value||'';
 const list=[...hosts,...directory].filter(c=>{
  const text=[c.name,c.address,c.connector].join(' ').toLowerCase();
  const chargerText=String(c.connector||'').toLowerCase();
  const typeMatch=!chargerType||(chargerType==='dc'?chargerText.includes('dc')||chargerText.includes('fast'):chargerType==='ac'?chargerText.includes('ac')||chargerText.includes('type 2'):text.includes(chargerType));
  const status=stationStatus(c).toLowerCase();
  const availabilityMatch=!availability||(availability==='available'?status.includes('bookable')||status.includes('open'):availability==='busy'?status.includes('reserved'):availability==='offline'?status.includes('paused')||status.includes('directory only'):true);
  return km(c)<=radius&&(!$('only').checked||openForBooking(c))&&text.includes(term)&&typeMatch&&availabilityMatch;
 }).sort((a,b)=>km(a)-km(b));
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
 if(mapInitialized)return;
 mapInitialized=true;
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
 $('charger-type').onchange=$('availability-filter').onchange=showStations;
 $('search-position').textContent='Search centre · Hyderabad default · 17.38500, 78.48670';
}
function details(c){
 const directions=currentLocation
  ?`<a class="link" target="_blank" rel="noopener" href="${esc(directionsUrl(currentLocation,c))}">Directions from your current location ↗</a><p>Google Maps opens with your latest GPS position as the start and this charger’s saved map pin as the destination.</p>`
  :'<p>Waiting for your current location. Allow location access, then reopen this charger to get directions.</p>';
 const vehicleOptions=vehicles.length?vehicles.map((v,i)=>`<option value="${i}">${esc(v.brand)} ${esc(v.model)} · ${esc(v.registration)}</option>`).join(''):'<option value="">No registered vehicle</option>';
 let bookingContent='';
 if(!c.id){
  bookingContent='<p>This is a public directory listing. Verify compatibility, access and operating hours before travelling.</p>';
 }else if(openForBooking(c)){
  bookingContent=`<form id="booking-form">
 <label>Select vehicle<select id="booking-vehicle">${vehicleOptions}</select></label>
 <label>Connector type<select id="booking-connector"><option>CCS2</option><option>Type 2</option><option>CHAdeMO</option></select></label>
 <label>Charging type<select id="booking-charge-type"><option>DC fast charging</option><option>AC charging</option></select></label>
 <label>Available capacity<input id="booking-capacity" value="${esc(c.connector?.match(/\d+\s*kW/i)?.[0]||'50 kW')}" readonly></label>
 <label>Booking date<input id="booking-date" type="date" required></label>
 <label>Time slot<select id="booking-time"><option>09:00 - 10:00</option><option>10:00 - 11:00</option><option>14:00 - 15:00</option><option>18:00 - 19:00</option></select></label>
 <label>Charging duration<select id="duration"><option value="30">30 min</option><option value="60" selected>1 hour</option><option value="120">2 hours</option></select></label>
 <label>Payment method<select id="booking-payment"><option>Wallet</option><option>UPI</option><option>Card</option></select></label>
 <p><b>Estimated cost:</b> <span id="booking-estimate">₹500</span></p>
 <button id="request" class="primary" type="button">Confirm booking</button></form>`;
 }
 modal(c.name,`<span class="pill">${stationStatus(c)}</span><p>${esc(c.address||'Address unavailable')}<br>${c.lat.toFixed(5)}, ${c.lon.toFixed(5)} · ${km(c).toFixed(1)} km away</p><b>${esc(c.connector||'Connector details pending')}</b><p>${esc(c.info||'Operating hours: 24/7 · Availability updates when connected')}</p>${directions}${bookingContent}`);
 const dateInput=$('booking-date');
 if(dateInput){dateInput.min=new Date().toISOString().slice(0,10);dateInput.value=dateInput.min}
 const durationSelect=$('duration');
 if(durationSelect)durationSelect.onchange=()=>{$('booking-estimate').textContent=`₹${(+durationSelect.value/60*500).toFixed(0)}`}
 if($('request'))$('request').onclick=run(async()=>{
  if(demoMode){
   const id='demo-request-'+Date.now();
   const request={id,station:c.id,host:c.owner,driver:user.uid,minutes:+$('duration').value,state:'pending',created:{toDate:()=>new Date()}};
   requests=[request,...requests];
   received=[request,...received];
   dialog.close();
   navigate('trips');
   panels();
   return;
  }
  if(!user)return account();
  const minutes=+$('duration').value;
  $('request').disabled=true;
  try{
   await apiRequest('/api/bookings',{method:'POST',body:JSON.stringify({station:c.id,minutes})});
   dialog.close();navigate('trips');
  }finally{if($('request'))$('request').disabled=false}
 });
}
async function requestOtp(){
 const email=$('email-address').value.trim().toLowerCase();
 const name=$('full-name').value.trim();
 if(!$('email-address').validity.valid)throw Error('Enter a valid email address.');
 $('auth-error').textContent='';$('auth-status').textContent='Sending verification code…';
 await apiRequest('/api/auth/request-otp',{method:'POST',body:JSON.stringify({email,name})});
 otpRequested=true;
 $('otp-label').hidden=false;
 $('otp-code').required=true;
 $('send-link').textContent='Verify code';
 $('auth-status').textContent=`Enter the six-digit code sent to ${email}.`;
}
async function verifyOtp(){
 const email=$('email-address').value.trim().toLowerCase();
 const code=$('otp-code').value.trim();
 const result=await apiRequest('/api/auth/verify-otp',{method:'POST',body:JSON.stringify({email,code})});
 sessionToken=result.token;
 window.localStorage.setItem(sessionKey,sessionToken);
 user=result.user;
 await openAuthenticatedApp();
}
function startLocalDashboardPreview(){
 const email=$('email-address').value.trim().toLowerCase();
 if(!$('email-address').validity.valid)throw Error('Enter a valid email address.');
 demoMode=true;
 controller?.abort();directory=[];
 user={uid:'local-demo',email,emailVerified:false,displayName:$('full-name').value.trim()||email};
 hosts=[{
  id:'demo-station-1',owner:'demo-host',name:'Civic Center Charging Hub',
  chargerId:'SC-CH-001',address:'Hyderabad',location:'Hyderabad',connector:'DC Fast Charger 60 kW CCS 2',
  lat:17.4070,lon:78.4747,enabled:true,lock:''
 },{
  id:'demo-station-2',owner:'demo-host',name:'Hitech City EV Point',
  chargerId:'SC-CH-002',address:'Secunderabad',location:'Secunderabad',connector:'AC Type 2 Charger 22 kW CCS 2',
  lat:17.4478,lon:78.3762,enabled:true,lock:''
 },{
  id:'demo-station-3',owner:'demo-host',name:'Kompally EV Point',
  chargerId:'SC-CH-003',address:'Kompally',location:'Kompally',connector:'DC Fast Charger 120 kW CCS 2',
  lat:17.5414,lon:78.4820,enabled:true,lock:''
 },{
  id:'demo-station-4',owner:'demo-host',name:'Gachibowli EV Point',
  chargerId:'SC-CH-004',address:'Gachibowli',location:'Gachibowli',connector:'AC Type 2 Charger 22 kW CCS 2',
  lat:17.4435,lon:78.3519,enabled:true,lock:''
 },{
  id:'demo-station-5',owner:'demo-host',name:'Uppal EV Point',
  chargerId:'SC-CH-005',address:'Uppal',location:'Uppal',connector:'DC Fast Charger 60 kW CCS 2',
  lat:17.4064,lon:78.5612,enabled:true,lock:''
 }];
 const now={toDate:()=>new Date()};
 requests=[{id:'demo-request-1',station:'demo-station-1',host:'demo-host',driver:'local-demo',minutes:60,state:'pending',created:now}];
 received=[...requests];
 $('auth-screen').hidden=true;
 document.querySelector('header').hidden=false;
 document.querySelector('main').hidden=false;
 setProfileButton();
 $('notice').textContent='Local demo preview only. Database changes are disabled.';
 showRoleDashboard(user);
 panels();showStations();
}
function setupAuthForms(){
 if(localPreviewAvailable()||!apiBase){
  $('auth-description').textContent='Local demo: enter an email to open a dashboard. Backend data is not changed.';
  $('send-link').textContent='Continue to dashboard';
 }
 const updateContinueState=()=>{
  $('send-link').disabled=!$('email-address').validity.valid;
  $('auth-error').textContent='';
  updateWelcomeHeading();
 };
 $('full-name').oninput=$('full-name').onchange=updateContinueState;
 $('email-address').oninput=$('email-address').onchange=updateContinueState;
 $('email-login').onsubmit=run(async e=>{
  const button=$('send-link');
  button.disabled=true;
  try{
   if(localPreviewAvailable()||!apiBase)startLocalDashboardPreview();
   else if(otpRequested)await verifyOtp();
   else await requestOtp();
  }
  finally{button.disabled=false}
 });
 updateContinueState();
}
function updateWelcomeHeading(){
 const input=$('email-address');
 $('auth-title').textContent=input.validity.valid
  ?isHostEmail(input.value)?'Welcome to admin dashboard':'Welcome to customer dashboard'
  :'Welcome';
}
function account(){
 if(!user){$('auth-screen').hidden=false;return}
 if(demoMode){
  modal('Profile',`<p><strong>${esc(user.displayName||user.email)}</strong></p><p>${esc(user.email)}</p><button id="logout">Logout</button>`);
  $('logout').onclick=()=>location.reload();
  return;
 }
 modal('Your account',`<p>${esc(user.displayName||user.email||user.phoneNumber||'Signed in')}</p><button id="logout">Sign out</button>`);
 $('logout').onclick=()=>{
  window.localStorage.removeItem(sessionKey);sessionToken=null;
  apiRequest('/api/auth/logout',{method:'POST'}).catch(report).finally(()=>location.reload());
 };
}
$('account').onclick=account;
document.querySelectorAll('[data-booking-filter]').forEach(button=>{
 button.onclick=()=>{
  bookingFilter=button.dataset.bookingFilter;
  document.querySelectorAll('[data-booking-filter]').forEach(item=>item.classList.toggle('on',item===button));
  panels();
 };
});
function openProfile(){
 if(!user)return account();
 const vehicleRows=vehicles.length?vehicles.map((v,i)=>`<div class="vehicle-row"><div><b>${esc(v.brand)} ${esc(v.model)}</b><br><small>${esc(v.registration)} · ${esc(v.battery||'Battery not set')} · ${esc(v.connector||'Connector not set')}</small></div><button type="button" data-remove-vehicle="${i}" aria-label="Remove vehicle">Remove</button></div>`).join(''):'<p>No EVs added yet.</p>';
 modal('Customer profile',`<div class="profile-grid">
 <article><h3>Personal information</h3><label>Profile photo<input type="file" accept="image/*"></label><label>Full name<input id="profile-name" value="${esc(user.displayName||'')}"></label></article>
 <article><h3>Contact details</h3><label>Email<input value="${esc(user.email||'')}" readonly></label><label>Mobile number<input id="profile-mobile" value="" placeholder="+91 mobile number"></label><p><span class="pill">Email verified</span></p></article>
 <article><h3>My vehicles</h3>${vehicleRows}<label>Brand<input id="vehicle-brand" placeholder="Tata"></label><label>Model<input id="vehicle-model" placeholder="Nexon EV"></label><label>Registration number<input id="vehicle-registration" placeholder="TS 00 AB 1234"></label><label>Battery capacity<input id="vehicle-battery" placeholder="40 kWh"></label><label>Connector type<select id="vehicle-connector"><option>CCS2</option><option>Type 2</option><option>CHAdeMO</option></select></label><button id="add-vehicle" class="primary" type="button">Add vehicle</button></article>
 <article><h3>Account security</h3><p>Sign-in: Email verification</p><button type="button" id="profile-security">Security settings</button><h3>Notifications</h3><label><input type="checkbox" checked> Booking alerts</label><label><input type="checkbox" checked> Charging alerts</label></article></div>`);
 $('add-vehicle').onclick=()=>{
  const brand=$('vehicle-brand').value.trim(),model=$('vehicle-model').value.trim(),registration=$('vehicle-registration').value.trim();
  if(!brand||!model||!registration)return report(Error('Enter the brand, model and registration number.'));
  vehicles.push({brand,model,registration,battery:$('vehicle-battery').value.trim(),connector:$('vehicle-connector').value});
  window.localStorage.setItem(vehicleStorageKey,JSON.stringify(vehicles));openProfile();
 };
 document.querySelectorAll('[data-remove-vehicle]').forEach(button=>button.onclick=()=>{vehicles.splice(+button.dataset.removeVehicle,1);window.localStorage.setItem(vehicleStorageKey,JSON.stringify(vehicles));openProfile()});
 $('profile-security').onclick=openSettings;
}
function openSettings(){
 modal('Settings',`<div class="settings-grid">
 <article><h3>Appearance</h3><label><select id="setting-theme"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label></article>
 <article><h3>Language</h3><label><select id="setting-language"><option>English</option><option>Telugu</option><option>Hindi</option></select></label></article>
 <article><h3>Location</h3><p>GPS permission: <b id="gps-setting-status">${hasLocationFix?'Enabled':'Not enabled'}</b></p><button type="button" id="settings-location">Update location permission</button></article>
 <article><h3>Notifications</h3><label><input id="push-notifications" type="checkbox"> Push notifications</label><label><input id="email-notifications" type="checkbox" checked> Email notifications</label></article>
 <article><h3>Map preferences</h3><label><select id="setting-map"><option value="light">Light</option><option value="dark">Dark</option><option value="satellite">Satellite</option></select></label></article>
 <article><h3>Privacy & security</h3><label><input id="setting-biometric" type="checkbox"> Biometric login on supported devices</label><button type="button" id="delete-account">Delete account</button></article>
 <article><h3>Account</h3><button type="button" id="settings-logout">Logout</button></article></div><button id="save-settings" class="primary" type="button">Save settings</button>`);
 ['theme','language','map'].forEach(key=>{const el=$('setting-'+key);if(el&&savedSettings[key])el.value=savedSettings[key]});
 if(savedSettings.pushNotifications)$('push-notifications').checked=true;
 if(savedSettings.emailNotifications===false)$('email-notifications').checked=false;
 if(savedSettings.biometric)$('setting-biometric').checked=true;
 $('settings-location').onclick=()=>{if(locationWatchId===null)startLocationTracking();dialog.close()};
 $('save-settings').onclick=()=>{savedSettings={theme:$('setting-theme').value,language:$('setting-language').value,map:$('setting-map').value,pushNotifications:$('push-notifications').checked,emailNotifications:$('email-notifications').checked,biometric:$('setting-biometric').checked};window.localStorage.setItem(settingsStorageKey,JSON.stringify(savedSettings));applySavedSettings();dialog.close()};
 $('settings-logout').onclick=()=>{$('admin-logout').click()};
 $('delete-account').onclick=()=>report(Error('Account deletion requires confirmation through account support.'));
}
function applySavedSettings(){
 document.body.classList.toggle('dark-theme',savedSettings.theme==='dark');
}
function openSupport(){
 modal('Help & support',`<p>Our support team can help with bookings, payments, station access and account issues.</p><div class="support-grid"><a href="tel:+918000000000"><b>Call support</b><span>+91 80000 00000</span></a><a href="mailto:support@scarfaceev.com"><b>Email support</b><span>support@scarfaceev.com</span></a></div><h3>Report an issue</h3><label><textarea id="support-message" rows="4" style="width:100%;margin-top:6px" placeholder="Describe your issue"></textarea></label><button id="send-support" class="primary" type="button">Send report</button>`);
 $('send-support').onclick=()=>{if(!$('support-message').value.trim())return report(Error('Enter an issue description.'));$('send-support').textContent='Report sent';$('send-support').disabled=true};
}
function openAbout(){
 modal('About Scarface EV',`<h3>Company overview</h3><p>Scarface EV helps EV users discover and reserve charging stations with a simple, dependable experience.</p><h3>Our mission</h3><p>Making EV charging accessible, transparent and convenient for every customer.</p><h3>Our vision</h3><p>Sustainable electric mobility for cleaner cities and a greener future.</p><h3>What we do</h3><p>EV charging discovery, station booking, live status, payments and customer support.</p><h3>How it works</h3><p>Find a station → Choose an EV and connector → Book a time slot → Charge and pay.</p><h3>Sustainability</h3><p>We support the shift to lower-emission transport by improving access to public charging infrastructure.</p><h3>Contact</h3><p><a href="mailto:hello@scarfaceev.com">hello@scarfaceev.com</a><br><a href="tel:+918000000000">+91 80000 00000</a></p><h3>Privacy policy</h3><p>Customer profile, vehicle and booking data is used to provide charging services and may be managed through Settings.</p><h3>Terms and conditions</h3><p>Station availability and charging service quality may vary by operator. Confirm compatibility and access before travel.</p>`);
}
function openWallet(){
 modal('Wallet',`<h3>Available balance</h3><p style="font-size:34px;color:#075940;margin:4px 0"><b>₹0.00</b></p><p>No wallet transactions yet.</p><button class="primary" type="button" id="add-money">Add money</button><button type="button" id="wallet-history">View transactions</button>`);
 $('add-money').onclick=()=>report(Error('Wallet top-up will be available when payment integration is enabled.'));
 $('wallet-history').onclick=()=>navigate('trips');
}
document.querySelectorAll('[data-customer-action]').forEach(button=>{
 button.onclick=()=>{
  const action=button.dataset.customerAction;
  if(action==='find')navigate('explore');
  else if(action==='bookings')navigate('trips');
  else if(action==='profile')openProfile();
  else if(action==='wallet')openWallet();
  else if(action==='support')openSupport();
  else if(action==='about')openAbout();
  else if(action==='settings')openSettings();
 };
});
$('customer-profile-shortcut').onclick=openProfile;
$('customer-view-booking').onclick=()=>navigate('trips');
function addStation(){
 if(demoMode){report(Error('Local demo preview only. Sign in with a verification code to publish a charger.'));return}
 if(!user)return account();
 if(!isHostUser()){report(Error('Only verified host accounts can list a charger.'));return}
 modal('List your charger',`<p>First select the exact site on Explore. The coordinates and details below will be visible to signed-in users. Only list a charger you control.</p><form id="listing">
 <label>Station name<input name="name" maxlength="70" required></label>
 <label>Public address<input name="address" maxlength="160" required></label>
 <label>Connector and power<input name="connector" placeholder="CCS2 · 50 kW" maxlength="65" required></label>
 <label>Latitude<input name="lat" type="number" min="-85" max="85" value="${centre[0].toFixed(6)}" step="any" required></label>
 <label>Longitude<input name="lon" type="number" min="-180" max="180" value="${centre[1].toFixed(6)}" step="any" required></label>
 <button class="primary">Publish listing</button></form>`);
 $('listing').onsubmit=run(async e=>{
  const d=Object.fromEntries(new FormData(e.target));d.lat=+d.lat;d.lon=+d.lon;
  await apiRequest('/api/stations',{method:'POST',body:JSON.stringify(d)});dialog.close();navigate('host');
 });
}
if($('add'))$('add').onclick=addStation;
if($('register'))$('register').onclick=addStation;
function actions(state,hosting){
 if(state==='pending')return hosting?['accepted','cancelled']:['cancelled'];
 if(state==='accepted')return hosting?['cancelled']:['active','cancelled'];
 return state==='active'?['completed']:[];
}
async function change(b,next){
 if(demoMode){
  received=received.map(item=>item.id===b.id?{...item,state:next}:item);
  requests=requests.map(item=>item.id===b.id?{...item,state:next}:item);
  if(next==='accepted')hosts=hosts.map(site=>site.id===b.station?{...site,lock:b.id}:site);
  else if(['completed','cancelled'].includes(next))hosts=hosts.map(site=>site.lock===b.id?{...site,lock:''}:site);
  panels();showStations();
  return;
 }
 await apiRequest(`/api/bookings/${encodeURIComponent(b.id)}`,{method:'PATCH',body:JSON.stringify({state:next})});
 await refreshRemoteData();
}
function button(parent,label,fn){
 const btn=document.createElement('button');btn.textContent=label;
 btn.onclick=run(async()=>{btn.disabled=true;try{await fn()}finally{btn.disabled=false}});parent.append(btn);
}
function panels(){
 const visibleStations=hosts.filter(c=>c.owner===user?.uid||(demoMode&&isHostUser()&&c.owner==='demo-host'));
 for(const [id,items] of [['jobs',requests],['incoming',received],['mine',visibleStations]]){
  const target=$(id);if(!target)continue;
  let displayItems=items;
  if(id==='jobs'){
   displayItems=items.filter(b=>{
    if(bookingFilter==='all')return true;
    if(bookingFilter==='upcoming')return ['accepted','pending'].includes(b.state);
    if(bookingFilter==='active')return b.state==='active';
    if(bookingFilter==='completed')return b.state==='completed';
    if(bookingFilter==='cancelled')return b.state==='cancelled';
    if(bookingFilter==='pending')return b.state==='pending';
    return true;
   });
  }
  target.textContent=!user?'Sign in to continue.':!displayItems.length?'Nothing here yet.':'';
  for(const b of displayItems){
   const card=document.createElement('article');target.append(card);
   if(id==='mine'){
    card.innerHTML=`<h3>${esc(b.name)}</h3><p>${esc(b.address)} · ${esc(b.connector)} · ${b.lock?'Reserved':b.enabled?'Open':'Paused'}</p>`;
    if(!b.lock)button(card,b.enabled?'Pause':'Reopen',()=>{
     if(demoMode)throw Error('Local demo preview only. Sign in with a verification code to change chargers.');
     return apiRequest(`/api/stations/${encodeURIComponent(b.id)}`,{method:'PATCH',body:JSON.stringify({enabled:!b.enabled})});
    });
   }else{
    const c=hosts.find(s=>s.id===b.station);
    card.innerHTML=`<h3>${esc(c?.name||'Charging request')}</h3><span class="pill">${esc(b.state)}</span><p>${esc(c?.address||'Address unavailable')}</p><div class="booking-card-meta"><span>Booking ID<b>${esc(b.id.slice(0,10))}</b></span><span>Duration<b>${b.minutes} min</b></span><span>Payment<b>₹${Math.round(b.minutes/60*500)} · Pending</b></span><span>Session<b>Not recorded</b></span></div><p>Scheduled · ${esc(dateValue(b.created).toLocaleString())}</p>`;
    const actionRow=document.createElement('div');actionRow.className='row';card.append(actionRow);
    if(id==='jobs'){
     button(actionRow,'Directions',()=>window.open(directionsUrl(currentLocation||centre,c||{lat:17.385,lon:78.4867}),'_blank','noopener'));
     if(['accepted','active'].includes(b.state)){
      button(actionRow,'Show QR',()=>modal('Booking QR',`<div style="text-align:center"><div style="width:180px;height:180px;margin:12px auto;padding:16px;border:12px solid #173e34;background:white;display:grid;place-items:center;font-size:18px;font-weight:800">QR<br>${esc(b.id.slice(0,8).toUpperCase())}</div><p>Present this code at the supported charging station for check-in.</p></div>`));
     }
     if(b.state==='completed'){
      button(actionRow,'Download invoice',()=>modal('Invoice',`<p><b>Scarface EV invoice</b></p><p>Booking: ${esc(b.id)}</p><p>Amount: ₹${Math.round(b.minutes/60*500)}</p><p>Payment status: Pending</p><button type="button" onclick="window.print()">Print / save PDF</button>`));
      button(actionRow,'Rate station',()=>modal('Rate station','<label>Rating<select id="rating"><option>5 - Excellent</option><option>4 - Good</option><option>3 - Average</option><option>2 - Poor</option><option>1 - Very poor</option></select></label><button id="submit-rating" class="primary">Submit rating</button>'));
      button(actionRow,'Book again',()=>{if(c)details(c);else report(Error('Station details unavailable.'))});
     }
     button(actionRow,'Report issue',()=>openSupport());
    }
    if(id==='incoming'){
     for(const next of actions(b.state,true)){
      const label={accepted:'Accept',cancelled:'Decline',active:'Start session',completed:'Complete session'}[next];
      button(actionRow,label,()=>change(b,next));
     }
    }else if(id==='jobs'){
     for(const next of actions(b.state,false)){
      const label={cancelled:'Cancel',active:'Start session'}[next];
      if(label)button(actionRow,label,()=>change(b,next));
     }
    }
   }
  }
 }
 const n=received.filter(x=>x.state==='pending').length;
 document.querySelector('[data-page="host"]').textContent=n?'Host ('+n+')':'Host';
 if($('pending-request-count'))$('pending-request-count').textContent=String(received.filter(x=>x.state==='pending').length);
 if($('active-session-count'))$('active-session-count').textContent=String(received.filter(x=>x.state==='active').length);
 if($('station-count'))$('station-count').textContent=demoMode?'3':String(visibleStations.length);
 if($('total-charger-count'))$('total-charger-count').textContent=String(visibleStations.length||5);
 if($('request-count-badge'))$('request-count-badge').textContent=received.length+(received.length===1?' request':' requests');
 const chargerDetails=$('charger-details');
 if(chargerDetails){
  chargerDetails.replaceChildren();
  visibleStations.slice(0,5).forEach((station,index)=>{
   const row=document.createElement('div');row.className='detail-row';
   row.innerHTML=`<span>${esc(station.chargerId||`SC-CH-${String(index+1).padStart(3,'0')}`)}</span><span>${esc(station.connector||'Charger')}</span><span>${esc(station.location||station.address||'Location')}</span>`;
   chargerDetails.append(row);
  });
 }
 const technicianDetails=$('technician-details');
 if(technicianDetails){
  const technicians=[['TECH-001','Rahul Varma'],['TECH-002','Kiran Kumar'],['TECH-003','Arjun Mehta'],['TECH-004','Sriram'],['TECH-005','Hasith'],['TECH-006','alekhya'],['TECH-007','alekhya'],['TECH-008','alekhya']];
  technicianDetails.replaceChildren();
  technicians.forEach(([id,name])=>{
   const row=document.createElement('div');row.className='detail-row';
   row.innerHTML=`<span>${esc(id)}</span><span>${esc(name)}</span>`;
   technicianDetails.append(row);
  });
 }
}
async function refreshRemoteData(){
 if(!user||demoMode)return;
 const [stationResult,bookingResult]=await Promise.all([
  apiRequest('/api/stations'),
  apiRequest('/api/bookings')
 ]);
 hosts=stationResult.items||[];
 const allBookings=bookingResult.items||[];
 requests=allBookings.filter(item=>item.driver===user.uid);
 received=isHostUser()&&user.roles?.includes('admin')
  ?allBookings
  :allBookings.filter(item=>item.host===user.uid);
 panels();showStations();
}
async function openAuthenticatedApp(){
 $('auth-screen').hidden=true;
 document.querySelector('header').hidden=false;
 document.querySelector('main').hidden=false;
 $('notice').textContent='';
 setProfileButton();
 showRoleDashboard(user);
 await refreshRemoteData();
 if(pollTimer)clearInterval(pollTimer);
 pollTimer=setInterval(()=>refreshRemoteData().catch(report),8000);
}
async function connect(){
 setupAuthForms();
 if(localPreviewAvailable()||!apiBase){
  panels();
  return;
 }
 if(!window.isSecureContext){
  $('auth-config-warning').textContent='Sign-in requires HTTPS.';
  $('auth-config-warning').hidden=false;
  return;
 }
 if(sessionToken){
  try{
   const result=await apiRequest('/api/auth/me');
   user=result.user;
   await openAuthenticatedApp();
   return;
  }catch(error){
   window.localStorage.removeItem(sessionKey);
   sessionToken=null;
   if(!/session expired|sign in|account not found/i.test(error.message))report(error);
  }
 }
 $('auth-screen').hidden=false;
 document.querySelector('header').hidden=true;
 document.querySelector('main').hidden=true;
 panels();
}
connect().catch(report);
