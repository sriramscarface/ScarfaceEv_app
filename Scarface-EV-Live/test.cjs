const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs')
const src=fs.readFileSync(__dirname+'/Mobile/www/app.js','utf8');
const authHtml=fs.readFileSync(__dirname+'/Mobile/www/index.html','utf8');
assert.doesNotMatch(authHtml,/phone-auth|phone-login|otp-login|Login with mobile number/);
for(const [page,label] of [
 ['dashboard','Dashboard'],['requests','Booking Request'],['stations','Nearby Stations'],
 ['previous','Previous bookings'],['about','About Us'],['support','Support'],
 ['settings','Settings'],['profile','Profile']
]){
 assert.match(authHtml,new RegExp(`data-customer-page="${page}"[^>]*>[\\s\\S]*?${label}`));
}
assert.ok(authHtml.indexOf('class="customer-search"')<authHtml.indexOf('id="map"'),'customer search should appear before the station map');
const nodes={},get=id=>nodes[id]??={value:id==='radius'?'5':'',add(){},append(){},replaceChildren(){},querySelector(){return get('booking-row')}};
const testState={fetchCount:0,otpRequests:0};
const storedValues=new Map();
const context={document:{querySelector:get,getElementById:get,querySelectorAll:()=>[],createElement:get},window:{isSecureContext:true,scrollTo(){},location:{origin:'http://localhost:5180',pathname:'/',hostname:'localhost'},localStorage:{
 setItem:(key,value)=>storedValues.set(key,value),getItem:key=>storedValues.get(key)||null,removeItem:key=>storedValues.delete(key)
}},L:null,storedValues,navigator:{geolocation:{
 watchPosition(success){testState.locationSuccess=success;return 17},clearWatch(id){testState.clearedWatch=id}
}},confirm:()=>true,Option:class{},AbortController,URLSearchParams,setTimeout,clearTimeout,assert,testState,fetch:async(url,opt)=>{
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
 await nearby();
 const foundStation=directory[0];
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
 assert.equal($('add').hidden,true,'local demo should not allow publishing');
 $('email-address').value='driver@example.com';startLocalDashboardPreview();
 assert.equal(page,'customer');
 assert.equal($('customer').hidden,false);
 assert.equal($('explore').hidden,false);
 navigate('trips');assert.equal($('trips').hidden,false);
 navigate('previous');assert.equal($('previous').hidden,false);
 navigate('customer');assert.equal($('customer').hidden,false);
 assert.equal($('register').hidden,true,'local demo should not allow publishing');
 assert.match($('notice').textContent,/demo preview only/i);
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
 assert.equal(actions('accepted',true).includes('active'),false);
 user={uid:'D',emailVerified:false};
 navigate('explore');
 const mapLayers={items:[],clearLayers(){this.items=[]}};
 L={circleMarker:(coords,options)=>({coords,options,addTo(target){if(target.items)target.items.push(this);return this},bindTooltip(){return this},on(){return this},remove(){}}),latLngBounds:points=>points};
 markers=mapLayers;map={setView(){},getZoom(){return 12},fitBounds(bounds){this.bounds=bounds}};
 hosts=[
  {id:'station000000000001',name:'Far A',address:'',connector:'CCS2',lat:18,lon:78,owner:'X',enabled:true,lock:''},
  {id:'station000000000002',name:'Far B',address:'',connector:'CCS2',lat:19,lon:79,owner:'Y',enabled:true,lock:''}
 ];
 directory=[];$('radius').value='5';hasLocationFix=false;showStations();
 assert.equal(mapLayers.items.length,2,'registered chargers should be marked regardless of radius');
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
})()`,context).then(()=>console.log('Map fixture and simulated booking tests passed.')).catch(e=>{console.error(e);process.exitCode=1})
