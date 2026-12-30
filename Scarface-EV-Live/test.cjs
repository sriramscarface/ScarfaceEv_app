const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs')
const src=fs.readFileSync(__dirname+'/Mobile/www/app.js','utf8');
const authHtml=fs.readFileSync(__dirname+'/Mobile/www/index.html','utf8');
const styleCss=fs.readFileSync(__dirname+'/Mobile/www/style.css','utf8');
const compactStyleCss=styleCss.replace(/\s+/g,'');
const previewServer=fs.readFileSync(__dirname+'/Mobile/preview.cjs','utf8');
for(const [name,content] of [['app.js',src],['index.html',authHtml],['style.css',styleCss]])assert.doesNotMatch(content,/^(?:<<<<<<<|=======|>>>>>>>|fontsize|main)$/m,`${name} contains unresolved merge text`);
const exploreStart=authHtml.indexOf('<section id="explore">');
const mapStart=authHtml.indexOf('id="map"',exploreStart);
const afterMap=authHtml.slice(authHtml.indexOf('</div>',mapStart)+6,authHtml.indexOf('</section>',mapStart));
assert.ok(authHtml.indexOf('id="dashboard-search"')>authHtml.indexOf('</header>'),'customer search should sit below the header');
assert.ok(authHtml.indexOf('id="dashboard-search"')<mapStart,'customer search should sit above the map');
assert.doesNotMatch(afterMap,/nearby-results|charger-type|id="count"|id="result"|id="stations"/,'the results section below the map should be removed');
assert.match(styleCss,/body\.customer-search-view #dashboard-search\{display:flex;box-sizing:border-box;flex:1;min-width:0;width:auto/,'the search holder should align with the map width');
for(const mapType of ['Standard','Satellite','Hybrid','Dark','Minimal','Terrain'])assert.match(src,new RegExp(`'${mapType}':`),`the map should offer ${mapType} view`);
assert.doesNotMatch(src,/google-maps-control/,'the separate Google Maps button should be removed');
assert.match(styleCss,/leaflet-control-layers-toggle\{width:30px!important;height:30px!important/,'the map layer button should be compact');
assert.match(authHtml,/id="customer-filter-toggle"/);
assert.match(authHtml,/id="search-clear"[^>]*aria-label="Clear search"/);
assert.doesNotMatch(authHtml,/id="search-filter"/);
assert.match(authHtml,/id="customer-search-results"[^>]*role="region"/);
assert.match(authHtml,/aria-label="Search areas or charging stations"/);
assert.match(authHtml,/id="charger-type"/);
assert.match(authHtml,/id="radius"/);
assert.doesNotMatch(src,/notice'\)\.textContent='Local demo preview only\. Database changes are disabled\./);
assert.doesNotMatch(authHtml,/phone-auth|phone-login|otp-login|Login with mobile number/);
assert.match(styleCss,/#auth-screen\{[^}]*ev-login-illustration\.png/);
assert.doesNotMatch(authHtml,/auth-visual-copy|Charge confidently\./);
assert.match(styleCss,/\.auth-shell\{[^}]*justify-content:center/);
assert.match(styleCss,/#auth-screen \.auth-card\{[^}]*background:rgba\(7,18,11,\.30\);[^}]*backdrop-filter:blur\(8px\)/);
assert.match(styleCss,/body\.admin-mode,\s*body\.admin-mode button,\s*body\.admin-mode input,\s*body\.admin-mode select,\s*body\.admin-mode textarea\{font-family:"Times New Roman",Times,serif\}/);
assert.match(styleCss,/body\.admin-mode h1,[\s\S]*?font-size:clamp\(27px,2\.4vw,34px\);font-weight:700/);
assert.match(styleCss,/body\.admin-mode h2,[\s\S]*?font-size:22px;font-weight:700/);
assert.match(styleCss,/body\.admin-mode h3,[\s\S]*?font-size:18px;font-weight:700/);
assert.match(authHtml,/id="charger-details" class="admin-dashboard-stations"/);
assert.doesNotMatch(authHtml,/Browse chargers/);
assert.match(styleCss,/\.admin-settings-list\{max-width:760px;margin:0 0 20px;/);
assert.match(authHtml,/id="charger-count"/);
assert.doesNotMatch(authHtml,/admin-station-search|Search chargers by type/);
assert.match(authHtml,/id="admin-profile-image"/);
assert.match(styleCss,/body\.admin-mode \.profile-photo-wrap\{display:flex;flex-direction:column;align-items:center;gap:8px;width:max-content;margin-bottom:4px\}/);
assert.match(styleCss,/body\.admin-mode \.profile-photo-button\{[^}]*padding:6px 10px;[^}]*font-size:13px/);
assert.match(authHtml,/id="admin-invite-form"/);
assert.doesNotMatch(authHtml,/data-admin-page="accounts"/);
assert.match(authHtml,/id="admin-profile-section"[\s\S]*?id="admin-accounts-section"[\s\S]*?id="admin-account-list"/);
assert.doesNotMatch(src,/accounts:'admin-accounts-section'|pageName==='accounts'/);
assert.match(src,/if\(pageName==='profile'\)\{[\s\S]*?loadAdminAccounts\(\)\.catch\(report\)/);
assert.match(authHtml,/class="admin-summary-card" data-admin-page="stations"/);
assert.match(authHtml,/id="admin-back-button"/);
assert.match(authHtml,/id="admin-back-button"[^>]*aria-label="Go back"[^>]*><\/button>/);
assert.match(authHtml,/id="admin-station-detail-back"[^>]*aria-label="Back to stations"[^>]*><\/button>/);
assert.match(authHtml,/id="admin-station-detail-back"/);
assert.match(authHtml,/id="admin-station-pending-requests"/);
assert.match(authHtml,/id="admin-station-active-requests"/);
assert.match(authHtml,/id="admin-station-previous-requests"/);
assert.match(authHtml,/id="admin-request-filters"/);
assert.match(authHtml,/id="customer-bottom-nav"/);
assert.doesNotMatch(authHtml,/mailto:.*scarfaceev\.com|tel:\+91/);
for(const filter of ['all','upcoming','active','completed','cancelled','pending'])assert.match(authHtml,new RegExp(`data-booking-filter="${filter}"`));
for(const setting of ['privacy','about','logout'])assert.match(authHtml,new RegExp(`data-setting-action="${setting}"`));
assert.match(src,/window\.SCARFACE_PREVIEW===true/,'the local demo should be explicitly marked by its preview server');
assert.match(previewServer,/new URL\(req\.url,'http:\/\/localhost'\)\.pathname/,'the preview should serve paths with query strings');
assert.match(previewServer,/window\.SCARFACE_PREVIEW=true/,'the preview should explicitly mark its demo mode');
assert.match(src,/else if\(apiConfigurationError\)throw Error/,'an invalid API URL should produce a configuration error');
assert.match(src,/apiRequest\('\/api\/users\/me',\{method:'DELETE'\}\)/,'account deletion should call the backend endpoint');
assert.doesNotMatch(authHtml,/data-setting-action="(?:account|notifications|language)"/);
assert.doesNotMatch(authHtml,/Map preferences|admin-map-preferences|admin-settings-form|admin-default-city|admin-default-radius/);
assert.doesNotMatch(src,/applyAdminPreferences|scarfaceDefaultSearchCity|scarfaceDefaultSearchRadius|admin-settings-form|admin-default-city|admin-default-radius|admin-settings-status/);
assert.doesNotMatch(authHtml,/data-setting-action="(?:account|notifications|language)"/);
const adminSettingsSection=authHtml.slice(authHtml.indexOf('id="admin-settings-section"'));
assert.doesNotMatch(adminSettingsSection,/Account Settings|>Notifications<|Appearance/);
assert.doesNotMatch(adminSettingsSection,/>PREFERENCES</);
assert.doesNotMatch(authHtml,/WORKSPACE/);
const customerSettingsSection=authHtml.slice(authHtml.indexOf('<section id="settings-page"'),authHtml.indexOf('<section id="host"'));
assert.doesNotMatch(customerSettingsSection,/Account Settings|>Notifications<|settings-email-alerts|settings-push-alerts|settings-booking-alerts/);
for(const setting of ['Appearance','Privacy &amp; Security','About','Logout'])assert.ok(customerSettingsSection.includes(setting));
assert.doesNotMatch(customerSettingsSection,/Language|biometric/i,'settings should not advertise unsupported translations or biometric login');
assert.doesNotMatch(customerSettingsSection,/class="settings-icon">[^<]/);
assert.doesNotMatch(src,/settings-email-alerts|settings-push-alerts|settings-booking-alerts|settings-email|settings-phone/);
assert.match(src,/if\(savedSettings\.theme\)\$\('settings-theme'\)\.value/,'saved theme selection is restored');
assert.match(src,/savedSettings=\{\.\.\.savedSettings,theme:\$\('settings-theme'\)\.value\}/,'theme selection is saved');
assert.match(src,/applySavedSettings\(\)/,'saved theme is applied to the page');
assert.match(styleCss,/body\{min-height:100vh;min-height:100dvh\}/,'dashboard pages fill the viewport');
assert.ok(styleCss.includes('body.dashboard-mode #app-header #account{grid-column:-2 / -1;justify-self:end}'),'the profile control stays in the final header column');
assert.ok(compactStyleCss.includes('body.admin-mode.dashboard-mode#app-header,body.customer-mode.dashboard-mode#app-header{padding-left:clamp(16px,2.7vw,48px);padding-right:clamp(16px,2.7vw,48px)}'),'admin and customer headers share desktop gutters');
assert.ok(compactStyleCss.includes('body.admin-mode.dashboard-modemain,body.customer-mode.dashboard-modemain{padding-left:clamp(16px,2.7vw,48px);padding-right:clamp(16px,2.7vw,48px)}'),'admin and customer pages share desktop gutters');
assert.ok(compactStyleCss.includes('body.admin-mode.dashboard-mode#app-header,body.customer-mode.dashboard-mode#app-header{padding-left:12px;padding-right:12px}'),'admin and customer headers share mobile gutters');
assert.ok(compactStyleCss.includes('body.admin-mode.dashboard-modemain,body.customer-mode.dashboard-modemain{padding-left:13px;padding-right:13px}'),'admin and customer pages share mobile gutters');
assert.match(styleCss,/body\.dashboard-mode #settings-page\{width:100%;max-width:760px;margin:0 auto\}/,'settings content uses a centered readable width');
assert.match(styleCss,/body\.customer-mode #trips,body\.customer-mode #previous\{max-width:960px;margin:0 auto;padding:0\}/,'booking pages stay centered at a readable width');
assert.match(styleCss,/body\.customer-search-view #dashboard-search input\{width:auto;margin:0\}/,'the search input does not inherit global form margins');
assert.match(styleCss,/\.settings-icon svg\{[^}]*stroke:currentColor/);
assert.match(styleCss,/body\.light-theme/);
assert.match(styleCss,/#080D12/);
assert.match(styleCss,/#F0F4F5/);
assert.match(src,/Estimated cost unavailable/);
assert.match(src,/booking-stepper/);
assert.match(src,/booking-step-two/);
assert.doesNotMatch(src,/₹500|booking-payment|₹0\.00|wallet top-up/i);
assert.match(authHtml,/id="request-page-title"/);
assert.match(authHtml,/data-request-filter="pending"/);
assert.match(styleCss,/body\.dashboard-mode #admin-sidebar \.side-link,[\s\S]*?\.side-logout\{background:transparent!important\}/);
assert.match(styleCss,/body\.dashboard-mode #admin-sidebar \.side-link:hover,[\s\S]*?\.side-logout:hover\{[\s\S]*?background:var\(--app-green-soft\)!important/);
assert.match(src,/id="booking-date"/);
assert.match(src,/id="booking-time" type="time" step="60" required/);
assert.match(src,/id="duration" type="number" min="1" step="1" value="1" required/);
assert.match(src,/id="duration-unit"/);
assert.doesNotMatch(src,/09:00 - 10:00|10:00 - 11:00|14:00 - 15:00|18:00 - 19:00|Charging duration<select/);
assert.doesNotMatch(authHtml,/admin-account-count-summary|Administrator profile/);
assert.doesNotMatch(authHtml,/admin-overview-(avatar|name|email)/);
assert.doesNotMatch(authHtml,/data-(?:admin|customer)-page="profile"/);
assert.match(authHtml,/class="sidebar-account-actions"[\s\S]*?id="admin-logout"[\s\S]*?id="sidebar-profile-button"/);
assert.match(src,/\$\('sidebar-profile-button'\)\.onclick=account/);
assert.match(styleCss,/\.sidebar-profile-button\{[^}]*border-radius:50%/);
assert.match(src,/querySelectorAll\('\.role-nav button'\)/);
assert.doesNotMatch(src,/querySelectorAll\('nav button'\)/);
const requestSection=authHtml.slice(authHtml.indexOf('id="service-requests-section"'),authHtml.indexOf('id="admin-stations-section"'));
assert.match(requestSection,/id="incoming"/);
assert.doesNotMatch(requestSection,/admin-account|profile-summary|charger-details/);
for(const [page,label] of [
 ['dashboard','Dashboard'],['requests','Booking Request'],['stations','Nearby Stations'],
 ['previous','Previous bookings'],['about','About Us'],['support','Support'],
 ['settings','Settings']
]){
 assert.match(authHtml,new RegExp(`data-customer-page="${page}"[^>]*>[\\s\\S]*?${label}`));
}
assert.ok(authHtml.indexOf('class="customer-search"')<authHtml.indexOf('id="map"'),'customer search should appear before the station map');
const missingElements=new Set(['customer-explore','customer-bookings']);
const nodes={},get=id=>missingElements.has(id)?null:(nodes[id]??={value:id==='radius'?'5':'',hidden:id==='customer-filters',attributes:{},setAttribute(name,value){this.attributes[name]=value},children:[],add(){},append(...items){this.children.push(...items)},replaceChildren(){this.children=[]},querySelector(){return get('booking-row')}});
const testState={fetchCount:0,otpRequests:0,reloadCount:0};
const storedValues=new Map([['scarfaceApiBaseURL','https://stale.example/api']]);
const bodyClasses=new Set();
const context={document:{body:{classList:{contains:name=>bodyClasses.has(name),toggle(name,enabled){if(enabled)bodyClasses.add(name);else bodyClasses.delete(name)}}},querySelector:get,getElementById:get,querySelectorAll:()=>[],createElement:get},window:{SCARFACE_PREVIEW:true,isSecureContext:true,scrollTo(){},location:{origin:'http://localhost:5180',pathname:'/',hostname:'localhost',protocol:'http:',reload(){testState.reloadCount++}},localStorage:{
 setItem:(key,value)=>storedValues.set(key,value),getItem:key=>storedValues.get(key)||null,removeItem:key=>storedValues.delete(key)
}},L:null,storedValues,bodyClasses,navigator:{geolocation:{
 watchPosition(success){testState.locationSuccess=success;return 17},clearWatch(id){testState.clearedWatch=id}
}},confirm:()=>true,Option:class{},AbortController,URL,URLSearchParams,setTimeout,clearTimeout,assert,testState,fetch:async(url,opt)=>{
 if(String(url).startsWith('https://photon.komoot.io/api/'))return {ok:true,json:async()=>({features:[{geometry:{coordinates:[78.4867,17.385]},properties:{name:'Banjara Hills',city:'Hyderabad',state:'Telangana',country:'India'}}]})};
 if(String(url).endsWith('/api/missing'))return {ok:false,status:404,json:async()=>({error:'API route not found.'})};
 if(String(url).includes('/api/auth/request-otp')){
  testState.otpRequests++;
  assert.deepEqual(JSON.parse(opt.body),{email:'driver@example.com',name:'Test Driver'});
  return {ok:true,json:async()=>({message:'Code sent'})};
 }
 testState.fetchCount++;
 assert.match(opt.body.get('data'),/around:5000,17.3850,78.4867/)
 return {ok:true,json:async()=>({elements:[{lat:17.385,lon:78.4867,tags:{name:'A'}}]})}
}};
vm.runInNewContext(src+'\n'+`(async()=>{
 assert.equal(bookingDurationMinutes('90','minutes'),90);
 assert.equal(bookingDurationMinutes('2','hours'),120);
 assert.equal(bookingDurationMinutes('1.5','hours'),null);
 assert.equal(bookingDurationMinutes('1','days'),null);
 assert.equal(formatBookingDuration(90),'1 hour 30 min');
 assert.equal(formatBookingDuration(120),'2 hours');
 assert.equal(apiBase,'http://localhost:5180','browser API resolution ignores stale per-device overrides');
 assert.equal(normalizeApiBase('https://api.example.com/api/','https:'),'https://api.example.com','API base URLs may include a trailing /api');
 await assert.rejects(apiRequest('/api/missing'),error=>error.message.includes('http://localhost:5180/api/missing'));
 assert.equal(bodyClasses.has('light-theme'),true,'the new default appearance is light');
 assert.equal(bodyClasses.has('dark-theme'),false);
 assert.equal($('auth-description').hidden,true,'local demo should hide its explanation text');
 assert.equal(geocodedSearchResults({features:[{geometry:{coordinates:[78.4867,17.385]},properties:{name:'Banjara Hills',city:'Hyderabad'}}]})[0].kind,'place','area results retain their map coordinates');
 assert.equal(geocodedSearchResults({features:[{geometry:{coordinates:[78.4867,17.385]},properties:{name:'Central EV',osm_key:'amenity',osm_value:'charging_station'}}]})[0].kind,'charger','charging station results are identified');
 await nearby();
 await fetchPlaceSuggestions('Banjara Hills');
 assert.equal(searchResults[0].title,'Banjara Hills','place suggestions are shown in the search results');
 assert.equal($('customer-search-results').hidden,false);
 const selectedPlace=searchResults[0];
 const previousNearby=nearby;
 let selectedMapView;
 nearby=async()=>{};
 map={fitBounds(){},setView(coords,zoom){selectedMapView={coords,zoom}}};
 selectSearchResult(selectedPlace);
 assert.equal(centre[0],17.385,'selecting an area recenters the map latitude');
 assert.equal(centre[1],78.4867,'selecting an area recenters the map longitude');
 assert.equal(selectedMapView.zoom,13,'selecting an area displays it on the map');
 nearby=previousNearby;map=undefined;centre=cities.Hyderabad;
 const foundStation=directory[0];
 const stationSuggestion=localChargerSearchResults(foundStation.name)[0];
 assert.equal(stationSuggestion.title,foundStation.name,'matching chargers appear as search suggestions');
 let selectedStationView;
 map={setView(coords,zoom){selectedStationView={coords,zoom}}};
 selectSearchResult(stationSuggestion);
 assert.equal(centre[0],foundStation.lat,'selecting a charger recenters the map');
 assert.equal(selectedStationView.zoom,16,'selecting a charger zooms in to its location');
 map=undefined;centre=cities.Hyderabad;
 $('email-address').validity={valid:true};$('email-address').value='sriram@scarfaceev.com';$('email-address').oninput();
 assert.equal($('auth-title').textContent,'Welcome to admin dashboard');
 $('email-address').value='driver@example.com';$('email-address').oninput();
 assert.equal($('auth-title').textContent,'Welcome to customer dashboard');
 $('full-name').value='Test Driver';await requestOtp();
 assert.equal(testState.otpRequests,1);
 assert.equal(otpRequested,true);
 assert.equal($('otp-label').hidden,false);
 assert.match($('auth-status').textContent,/six-digit code/i);
 $('email-address').value='sriram@scarfaceev.com';startLocalDashboardPreview();
 assert.equal(demoMode,true);
 assert.equal(page,'host');
 assert.equal($('admin-back-button').hidden,true,'back control is hidden on the admin dashboard');
 assert.equal($('add').hidden,true,'local demo should not allow publishing');
 $('email-address').value='driver@example.com';startLocalDashboardPreview();
 assert.equal(page,'customer');
 assert.equal($('customer').hidden,false);
 assert.equal($('explore').hidden,false);
 navigate('trips');assert.equal($('trips').hidden,false);
 navigate('previous');assert.equal($('previous').hidden,false);
 navigate('customer');assert.equal($('customer').hidden,false);
 assert.equal($('register').hidden,true,'local demo should not allow publishing');
 assert.equal($('notice').textContent,'','local demo database banner should be hidden');
 addStation();
 assert.match($('notice').textContent,/Local demo preview only/);
 const demoRequest={id:'demo-request-1',station:'demo-station-1',state:'pending'};
 await change(demoRequest,'accepted');
 assert.equal(hosts[0].lock,demoRequest.id);
 await change(demoRequest,'completed');
 assert.equal(hosts[0].lock,'');
 demoMode=false;user=null;
 assert.equal(isHostUser({roles:['host']}),true);
 assert.equal(isHostUser({roles:['admin']}),true);
 assert.equal(isHostUser({roles:['driver']}),false);
 assert.equal(foundStation.name,'A');
 assert.equal(km(foundStation),0);
 assert.equal(openForBooking(foundStation),false);
 const route=new URLSearchParams(directionsUrl([17.12345,78.54321],{lat:17.45678,lon:78.98765}).split('?')[1]);
 assert.equal(route.get('origin'),'17.12345,78.54321');
 assert.equal(route.get('destination'),'17.45678,78.98765');
 assert.equal(route.get('travelmode'),'driving');
 const decoded=decode([{center:{lat:10,lon:11},tags:{'socket:type2':'2'}},{lat:2,lon:3,tags:{access:'private'}}]);
 assert.equal(decoded.length,1);assert.equal(decoded[0].connector,'type2');
 assert.equal(actions('pending',false).includes('accepted'),false);
 assert.equal(actions('pending',true).join(','),'accepted,cancelled');
 assert.equal(actions('accepted',true).includes('active'),false);
 const customerBookings=[
  {state:'pending'},
  {status:'accepted'},
  {state:'active'},
  {state:'completed'},
  {state:'declined'}
 ];
 assert.equal(bookingsForFilter(customerBookings,'upcoming').length,2,'upcoming includes pending and accepted bookings');
 assert.equal(bookingsForFilter(customerBookings,'active').length,1);
 assert.equal(bookingsForFilter(customerBookings,'completed').length,1);
 assert.equal(bookingsForFilter(customerBookings,'cancelled').length,1,'declined requests appear under cancelled');
 user={uid:'D',emailVerified:false};
 navigate('explore');
 $('filter').value='CCS2';
 $('search-clear').onclick();
 assert.equal($('filter').value,'','the clear-search button clears the station query');
 $('customer-filter-toggle').onclick();
 assert.equal($('customer-filters').hidden,false,'the filter button opens charger filters');
 assert.equal($('customer-filter-toggle').attributes['aria-expanded'],'true');
 $('customer-filter-toggle').onclick();
 assert.equal($('customer-filters').hidden,true,'the filter button closes charger filters');
 const mapLayers={items:[],clearLayers(){this.items=[]}};
 L={circleMarker:(coords,options)=>({coords,options,addTo(target){if(target.items)target.items.push(this);return this},bindTooltip(){return this},on(){return this},remove(){}}),latLngBounds:points=>points};
 markers=mapLayers;map={setView(){},getZoom(){return 12},fitBounds(bounds){this.bounds=bounds}};
 hosts=[
  {id:'station000000000001',name:'Far A',address:'',connector:'DC Fast CCS2',lat:18,lon:78,owner:'X',enabled:true,lock:''},
  {id:'station000000000002',name:'Far B',address:'',connector:'CCS2',lat:19,lon:79,owner:'Y',enabled:false,lock:''}
 ];
 directory=[];$('filter').value='';$('charger-type').value='';$('radius').value='1000';hasLocationFix=false;showStations();
 assert.equal(mapLayers.items[0].options.fillColor,'#22C55E','available stations use the Nordic green semantic color');
 assert.equal(mapLayers.items[0].options.color,'#885CF6','DC fast stations use the Nordic violet charger-type accent');
 assert.equal(mapLayers.items[1].options.fillColor,'#EF4444','paused stations use the Nordic red semantic color');
 assert.equal(statusClass(stationStatus(hosts[0])),'status-available');
 assert.equal(statusClass(stationStatus(hosts[1])),'status-out-of-order');
 $('filter').value='far a';showStations();
 assert.equal(mapLayers.items.length,1,'customer search should filter charger markers on the map');
 $('filter').value='';$('charger-type').value='dc';showStations();
 assert.equal(mapLayers.items.length,1,'charger type filters should filter map markers');
 $('charger-type').value='';showStations();
$('radius').value='100';showStations();
 assert.equal(mapLayers.items.length,1,'the distance filter should limit chargers to the selected radius');
$('radius').value='5';showStations();
 assert.equal(mapLayers.items.length,0,'chargers outside the selected radius should not appear on the map');
 fitAllStations();assert.equal(map.bounds.length,2,'map bounds should include every registered charger');
 assert.equal($('gps').textContent,'Stop location tracking');
 testState.locationSuccess({coords:{latitude:17.4,longitude:78.5,accuracy:4}});
 assert.match($('position').textContent,/±4 m/);
 const afterFirstLocation=testState.fetchCount;
 testState.locationSuccess({coords:{latitude:17.4001,longitude:78.5001,accuracy:5}});
 assert.equal(testState.fetchCount,afterFirstLocation,'location updates should not repeat public directory searches');
 const fixedLocation=currentLocation.slice(),locationLabel=$('position').textContent;
 moveSearchCentre(18,78,'Selected point',false,false);
 assert.equal(currentLocation[0],fixedLocation[0],'moving the search centre must not change GPS latitude');
 assert.equal(currentLocation[1],fixedLocation[1],'moving the search centre must not change GPS longitude');
 assert.equal($('position').textContent,locationLabel,'moving the search centre must not change GPS status');
 assert.match($('search-position').textContent,/18\.00000, 78\.00000/);
 $('gps').onclick();assert.equal(testState.clearedWatch,17);assert.equal($('gps').textContent,'◎ My location');
 user={uid:'admin',roles:['admin']};demoMode=false;
 hosts=[
  {id:'east',chargerId:'charger-east-1',owner:'owner-a',name:'East Hub',location:'East district',address:'East district',connector:'CCS2',powerKw:60,enabled:true},
  {id:'east-2',chargerId:'charger-east-2',owner:'owner-a',name:'East Hub',location:'East district',address:'East district',connector:'Type 2',enabled:true},
  {id:'west',owner:'owner-b',name:'West Point',location:'West district',address:'West district',connector:'Type 2',enabled:true}
 ];
 renderAdminStations();
 assert.equal($('admin-station-list').children.length,2,'all charger groups remain visible without the search field');
 showAdminPage('stations');
 assert.equal($('admin-stations-section').hidden,false);
 assert.equal($('admin-dashboard-section').hidden,true);
 showAdminPage('requests');
 assert.equal($('service-requests-section').hidden,false);
 assert.equal($('admin-stations-section').hidden,true);
 showAdminPage('settings');
 assert.equal($('admin-settings-section').hidden,false,'admin settings should open without appearance controls');
 adminPageHistory=[];currentAdminPage='dashboard';selectedAdminStationId=null;
 showAdminPage('requests');
 assert.equal($('admin-back-button').hidden,false);
 goBackAdminPage();
 assert.equal(currentAdminPage,'dashboard');
 received=[
  {id:'pending-1',station:'east',state:'pending',minutes:30,created:'2026-01-01T10:00:00Z',scheduledStartTime:'2026-01-05T13:00:00Z',customerName:'Ava EV',customerEmail:'ava@example.com'},
  {id:'previous-1',station:'east',state:'completed',minutes:60,created:'2026-01-02T10:00:00Z'},
  {id:'active-2',chargerId:'charger-east-2',state:'active',minutes:30,created:'2026-01-02T11:00:00Z'},
  {id:'other-1',station:'west',state:'pending',minutes:30,created:'2026-01-03T10:00:00Z'}
 ];
 setAdminRequestFilter('pending');
 assert.equal($('request-count-badge').textContent,'2 requests');
 assert.equal($('request-page-title').textContent,'Pending requests');
 setAdminRequestFilter('active');
 assert.equal($('request-count-badge').textContent,'1 request');
 assert.equal($('request-page-title').textContent,'Active sessions');
 assert.equal(bookingsForFilter(received,'active')[0].id,'active-2');
 setAdminRequestFilter('all');
 assert.equal($('request-count-badge').textContent,'4 requests');
 assert.equal($('request-page-title').textContent,'Customer Service Requests');
 const dashboardStations=groupDashboardStations(hosts);
 assert.equal(dashboardStations.length,2,'chargers at one site are grouped beneath one station');
 assert.equal(dashboardStations[0].chargers.length,2,'a station group retains each charger');
 const singleStationGroups=groupDashboardStations(hosts.map(charger=>({
  ...charger,stationGroupId:'one-station',name:'Single Station',location:'Same location'
 })));
 assert.equal(singleStationGroups.length,1,'one physical station is rendered as one group');
 assert.equal(singleStationGroups[0].chargers.length,3,'the station group shows all its distinct chargers');
 assert.equal(normalizeChargerSearch('DC Fast 60 KW'),'dc fast 60kw');
 assert.equal(chargerPowerLabel({connector:'DC Fast Charger 60 kW CCS 2'}),'60 kW');
 assert.equal(chargerPowerLabel({powerKw:120,connector:'CCS2'}),'120 kW');
 assert.equal(chargerTypeSummary({connector:'CCS2',powerKw:60}),'CCS2 · 60 kW');
 assert.match(stationRequestSummary({state:'active',updated:'2026-01-03T10:00:00Z',minutes:30}),/Active since:/);
 const stationRequests=stationRequestsFor(hosts[0]);
 assert.equal(stationRequests.pending.length,1);
 assert.equal(stationRequests.active.length,0);
 assert.equal(stationRequests.previous.length,1);
 const secondChargerRequests=stationRequestsFor(hosts[1]);
 assert.equal(secondChargerRequests.active.length,1,'active sessions are counted against their charger');
 assert.equal(secondChargerRequests.previous.length,0,'active sessions are not mislabeled as previous requests');
 openAdminStationDetails(hosts[0]);
 assert.equal($('admin-station-detail').hidden,false);
 assert.equal($('admin-station-detail-name').textContent,'East Hub');
 assert.equal($('admin-station-pending-count').textContent,'1');
 assert.equal($('admin-station-active-count').textContent,'0');
 assert.equal($('admin-station-previous-count').textContent,'1');
 assert.match(stationRequestSummary(received[0]),/Customer: Ava EV · ava@example\.com · 30 min · Customer-selected slot:/);
 renderAdminStationDetails(hosts[1]);
 assert.equal($('admin-station-active-count').textContent,'1');
 showAdminStationList();
 assert.equal($('admin-station-detail').hidden,true);
 currentAdminPage='dashboard';adminPageHistory=[];
 openDashboardChargerDetails(hosts[1],'active');
 assert.equal(currentAdminPage,'stations');
 assert.equal($('admin-station-detail').hidden,false);
 assert.equal($('admin-station-detail-name').textContent,'East Hub');
 hosts=[{id:'east',chargerId:'charger-east-1',owner:'owner-a',name:'East Hub',location:'East district',address:'East district',connector:'CCS2',enabled:true}];
 received=[{id:'pending-charger-1',station:'east',state:'pending',minutes:30,created:'2026-01-03T10:00:00Z',scheduledStartTime:'2026-01-05T13:00:00Z',customerName:'Ava EV',customerEmail:'ava@example.com'}];
 user={uid:'outsider',roles:['driver']};$('incoming').children=[];setAdminRequestFilter('pending');
 assert.match($('incoming').children[0].innerHTML,/charger-east-1 · CCS2 · East district/,'pending request cards identify the charger, connector, and location');
 assert.match($('incoming').children[0].innerHTML,/Customer:.*Ava EV.*ava@example\.com/,'admin request cards identify the customer');
 assert.match($('incoming').children[0].innerHTML,/Customer-selected slot:/,'admin request cards show the time selected by the customer');
 assert.doesNotMatch($('incoming').children[0].innerHTML,/Reference:/,'customer service request cards omit reference IDs');
 applySavedSettings();
 assert.equal(bodyClasses.has('light-theme'),true);
 user={uid:'admin',roles:['admin']};
 currentAdminPage='stations';adminPageHistory=['dashboard'];selectedAdminStationId=null;
 goBackAdminPage();
 assert.equal(currentAdminPage,'dashboard','admin back returns to the previous page');
 page='trips';pageHistory=['previous'];
 goBack();
 assert.equal(page,'previous','customer back returns to the previous page');
 currentAdminPage='dashboard';adminPageHistory=[];demoMode=true;
 goBackAdminPage();
 assert.equal(testState.reloadCount,1,'back from the dashboard root returns to login');
 demoMode=false;
})()`,context).then(()=>console.log('Frontend fixtures and admin navigation tests passed.')).catch(e=>{console.error(e);process.exitCode=1})
