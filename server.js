const {WebSocketServer}=require('ws'),crypto=require('crypto');
const KEY=process.env.BL_SECRET;if(!KEY)throw new Error('Falta la variable BL_SECRET');
const wss=new WebSocketServer({port:process.env.PORT||3000,maxPayload:2048});
const users=new Map();let queue=null;
const mac=s=>crypto.createHmac('sha256',KEY).update(s).digest('hex');
const sign=o=>{const b=Buffer.from(JSON.stringify(o)).toString('base64');return b+'.'+mac(b)};
function read(t){const[b,h]=String(t).split('.');if(!h||h.length!==64||!crypto.timingSafeEqual(Buffer.from(h.padEnd(64)),Buffer.from(mac(b))))return null;const o=JSON.parse(Buffer.from(b,'base64'));return o.exp>Date.now()/1000?o:null}
const send=(w,o)=>w.readyState===1&&w.send(JSON.stringify(o));
function presence(){const l=[...users.values()].map(w=>({u:w.u,jugando:!!w.m}));for(const w of wss.clients)send(w,{tipo:'conectados',total:l.length,lista:l})}
function score(m){m.p.forEach((w,i)=>send(w,{tipo:'marcador',yo:m.s[i],rival:m.s[1-i],fuera:m.out[i],rivalFuera:m.out[1-i]}))}
function end(m,quit){
  if(m.done)return;m.done=true;clearTimeout(m.timer);
  const [a,b]=m.p,[sa,sb]=m.s;
  const win=quit?(quit===a?b:a):sa>sb?a:sb>sa?b:null;
  const res=sign({m:m.id,a:a.uid,b:b.uid,sa,sb,w:win?win.uid:0,exp:Math.floor(Date.now()/1000)+600});
  m.p.forEach((w,i)=>{w.m=null;send(w,{tipo:'fin',yo:m.s[i],rival:m.s[1-i],gana:win?win===w:null,abandono:!!quit,res})});
  presence();
}
function leave(w){if(queue===w)queue=null;if(w.m)end(w.m,w)}
function start(a,b){
  const m={id:crypto.randomBytes(16).toString('hex'),p:[a,b],s:[0,0],out:[false,false],last:[0,0],go:Date.now()+3000};
  a.m=b.m=m;send(a,{tipo:'partida',rival:b.u});send(b,{tipo:'partida',rival:a.u});
  m.timer=setTimeout(()=>end(m),63500);presence();
}
wss.on('connection',w=>{
  w.alive=true;w.on('pong',()=>w.alive=true);w.on('error',()=>{});
  send(w,{tipo:'conectados',total:users.size,lista:[...users.values()].map(x=>({u:x.u,jugando:!!x.m}))});
  w.on('message',raw=>{
    let d;try{d=JSON.parse(raw)}catch{return}
    if(!d)return;
    if(d.tipo==='auth'){
      let t;try{t=read(d.ticket)}catch{return}
      if(!t||w.uid)return;
      const old=users.get(t.id);
      if(old){leave(old);old.close(4001,'otra sesion')}
      w.uid=t.id;w.u=t.u;users.set(t.id,w);send(w,{tipo:'listo'});return presence();
    }
    if(!w.uid||users.get(w.uid)!==w)return;
    if(d.tipo==='buscar'&&!w.m){
      if(queue&&queue!==w&&queue.readyState===1){const r=queue;queue=null;start(r,w)}else queue=w;
    }else if(d.tipo==='cancelar'&&queue===w)queue=null;
    const m=w.m;if(!m)return;
    const i=m.p.indexOf(w),now=Date.now();
    if(now<m.go||m.out[i])return;
    if(d.tipo==='toque'&&now-m.last[i]>=130){m.last[i]=now;m.s[i]++;score(m)}
    else if(d.tipo==='caida'){m.out[i]=true;score(m);if(m.out[1-i])end(m)}
  });
  w.on('close',()=>{leave(w);if(users.get(w.uid)===w){users.delete(w.uid);presence()}});
});
setInterval(()=>{for(const w of wss.clients){if(!w.alive){w.terminate();continue}w.alive=false;w.ping()}},15000);
