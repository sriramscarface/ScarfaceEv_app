const http=require('node:http'),os=require('node:os'),fs=require('node:fs'),path=require('node:path')
const types={'/vendor/leaflet.js':'text/javascript','/vendor/leaflet.css':'text/css','/vendor/LICENSE':'text/plain','/index.html':'text/html','/app.js':'text/javascript','/style.css':'text/css','/brand-mark.png':'image/png','/ev-login-illustration.png':'image/png'};
const port=Number(process.env.PORT)||5180;
http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 const file=pathname==='/'?'/index.html':pathname;
 if(!Object.hasOwn(types,file)){res.writeHead(404);return res.end()}
 res.writeHead(200,{'Content-Type':types[file]+'; charset=utf-8','Cache-Control':'no-store'})
 const content=fs.readFileSync(path.join(__dirname,'www',file))
 res.end(file==='/index.html'
  ?content.toString('utf8').replace('</head>','<script>window.SCARFACE_PREVIEW=true</script></head>')
  :content)
}).listen(port,'0.0.0.0',()=>{
 console.log('Scarface EV | On this PC open http://localhost:'+port)
 console.log('Phone map preview on trusted Wi-Fi only. Use HTTPS hosting for GPS and accounts.')
 try{for(const n of Object.values(os.networkInterfaces()).flat())if(n.family==='IPv4'&&!n.internal)console.log('http://'+n.address+':'+port)}catch{console.log('Use ipconfig to find your Wi-Fi IPv4 address.')}
 console.log('Press Ctrl+C to stop.')
})
