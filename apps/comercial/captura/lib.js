const {chromium}=require('/opt/node-tools/node_modules/playwright');
exports.open=async(opts={})=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const c=await b.newContext({viewport:{width:opts.w??400,height:opts.h??740},deviceScaleFactor:opts.dpr??2.2,locale:'pt-BR',timezoneId:'America/Sao_Paulo'});const p=await c.newPage();
p.on('pageerror',e=>console.log('ERR',e.message.slice(0,160)));
await p.addInitScript((o)=>{
 const css=`@font-face{font-family:Exo2;font-weight:400;src:url(/f/Exo2_400Regular.ttf)}@font-face{font-family:Exo2;font-weight:600;src:url(/f/Exo2_600SemiBold.ttf)}@font-face{font-family:Exo2;font-weight:700;src:url(/f/Exo2_700Bold.ttf)}@font-face{font-family:Michroma;src:url(/f/Michroma_400Regular.ttf)}*{scrollbar-width:none}`;
 document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent=css;document.head.append(s)});
 if(window.top!==window||localStorage.getItem('carcheck.garage'))return;const D=864e5,n=Date.now();const S=(k,v)=>localStorage.setItem('carcheck.'+k,typeof v==='string'?v:JSON.stringify(v));
 S('garage',{cars:[{id:'c1',make:'Sedã',model:'1.6',year:2015,engine:'1.6',transmission:'AUTOMATIC',fuel:'GASOLINE',odometerKm:84200,odometerAt:n-D}],activeId:'c1'});S('onboarding.done','1');S('appearance','dark');localStorage.setItem('scen',o.scen??'falha-combustao');
 S('maintenance',{cars:{c1:{intervals:{},last:{OIL:{at:n-150*D,km:o.oil??79000},AIR_FILTER:{at:n-300*D,km:75100},CABIN_FILTER:{at:n-300*D,km:75100},SPARK_PLUGS:{at:n-700*D,km:60000},BRAKE_FLUID:{at:n-400*D,km:70000},COOLANT:{at:n-300*D,km:70000},TIMING_BELT:{at:n-500*D,km:60500},TIRE_ROTATION:{at:n-60*D,km:81000},BATTERY:{at:n-100*D,km:79000}}}},logs:[]});
 const e=(i,d,cat,c,km,l)=>({id:'e'+i,carId:'c1',at:n-d*D,category:cat,amountCents:c,km,liters:l??null,fullTank:!!l,note:'',...(l?{fuelType:'GASOLINE'}:{})});
 const st={hardBrakes:1,hardAccels:0,highRpmMs:0,longIdles:0,idleMs:6e4};const dr=(i,d,km,min,mx,k)=>({id:'d'+i,carId:'c1',startedAt:n-d*D-min*6e4,endedAt:n-d*D,km,movingMs:min*5e4,idleMs:min*1e4,maxSpeed:mx,liters:km/k,idleLiters:.1,kmPerL:k,fuel:'GASOLINE',fuelAssumed:false,style:window.__st??st,route:null,origin:'REAL',end:'ENGINE_OFF'});S('drives',[dr(1,.2,18.4,34,82,11.8),dr(2,.6,12.1,27,74,10.9),dr(3,1.3,46.7,41,108,14.2),dr(4,2.2,9.8,24,63,10.1),dr(5,3.1,18.2,36,80,11.5)]);
 S('expenses',[e(1,2,'FUEL',24800,84100,40.2),e(2,9,'FUEL',25100,83620,40.9),e(4,16,'FUEL',23900,83150,38.7),e(3,20,'MAINTENANCE',32000,83080),e(5,21,'WASH',6000,83070)]);
},opts);return{b,p}};
exports.go=async(p,u,ms=1500)=>{await p.goto('http://127.0.0.1:'+(process.env.PORTA||8099)+''+u);await p.waitForTimeout(ms)};
exports.nav=async(p,u,ms=2000)=>{await p.evaluate(u=>{history.pushState(null,'',u);dispatchEvent(new PopStateEvent('popstate',{state:null}))},u);await p.waitForTimeout(ms)};
exports.connect=async(p)=>{await exports.go(p,'/conexao');await p.getByText('Já encaixei').click();await p.waitForTimeout(1500);const q=p.getByText('Permitir Bluetooth');if(await q.count())await q.first().click();await p.getByText(/^OBDII/).first().click({timeout:9000});await p.waitForTimeout(3500)};
