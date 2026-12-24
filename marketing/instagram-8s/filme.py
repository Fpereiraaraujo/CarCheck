# Gera filme.html (8 s, 30 qps, 1080x1920). window.quadro(n) desenha o quadro n.
exec(open('vendas.py').read().split("serie('app'")[0])
html=f'''<!doctype html><meta charset=utf8><style>{css}body{{background:{N};width:1080px;height:1920px;overflow:hidden;position:relative;color:#fff}}div,img{{position:absolute}}#logo div{{position:static}}.t{{z-index:3}}.t{{left:80px;width:920px;top:330px;text-align:center;font:700 96px/1.12 Ex}}</style>
<div id=logo style="left:0;width:1080px;top:215px;display:flex;justify-content:center;align-items:center;gap:22px"><span>{mark(58,sw=16)}</span><span>{word(29)}</span></div>
<div class=t id=t1>Por fora,<br>tudo certo.</div><div class=t id=t2>Por dentro,<br>nem sempre.</div><div class=t id=t3>O RaioX Motor<br>mostra a falha</div>
<div id=car style="left:60px;top:690px;width:960px;height:614px;transform-origin:67% 66%"><img id=a src=car-solid.webp style="width:960px"><img id=b src=car-xray.webp style="width:960px"><div id=ln style="top:-40px;width:7px;height:690px;background:{C};border-radius:4px"></div><div id=pt style="left:618px;top:388px;width:60px;height:60px;border-radius:50%;border:7px solid #FFB347;box-sizing:border-box"></div></div>
<div id=ph style="left:240px;top:650px;width:600px;height:930px;border:6px solid #fff;border-radius:64px;background:{N};box-sizing:border-box;overflow:hidden"><img src=s-falha-longa.png style="left:12px;top:44px;width:564px"></div>
<div id=ex style="left:0;width:1080px;top:1600px;text-align:center;font:400 27px Ex;opacity:.7">Tela do aplicativo com dados de exemplo</div>
<div id=fim style="inset:0"><div style="left:320px;top:400px"><img src=scanner-novo.png style="width:440px"></div><div style="left:0;width:1080px;top:920px;text-align:center;font:700 130px/1 Ex">Em breve</div><div style="left:0;width:1080px;top:1095px;text-align:center;font:400 52px Ex">Quer saber quando lançar? Comente</div><div style="left:140px;width:800px;top:1190px;height:150px;border-radius:75px;background:{C};display:grid;place-items:center;font:700 74px/1 Ex;color:{N}">RAIOX MOTOR</div><div style="left:0;width:1080px;top:1390px;text-align:center;font:400 27px Ex;opacity:.7">{IL}</div></div>
<script>const $=i=>document.getElementById(i),c=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),e=x=>(x=c(x),x*x*(3-2*x)),r=(t,a,b)=>e((t-a)/(b-a));
window.quadro=n=>{{const t=n/30,o=(i,v)=>$(i).style.opacity=v;
o('t1',r(t,0,.25)*(1-r(t,1.2,1.4)));o('t2',r(t,1.45,1.7)*(1-r(t,4,4.2)));o('t3',r(t,4.2,4.45)*(1-r(t,6,6.2)));
const s=1-r(t,1.2,2.7),x=s*960;$('a').style.clipPath=`inset(0 ${{960-x}}px 0 0)`;$('b').style.clipPath=`inset(-20px 0 -20px ${{x}}px)`;$('ln').style.left=x-3+'px';o('ln',r(t,1.1,1.25)*(1-r(t,2.65,2.8)));
$('car').style.transform=`translate(${{-150*r(t,2.8,3.6)}}px,${{150*r(t,2.8,3.6)}}px) scale(${{1+.02*t+.4*r(t,2.8,3.6)}})`;o('car',r(t,0,.2)*(1-r(t,4,4.2)));
const p=(t*1.6)%1;o('pt',t>3.1&&t<4.2?1:0);$('pt').style.transform=`scale(${{1+.5*Math.sin(p*Math.PI)}})`;
$('ph').style.transform=`translateY(${{700*(1-r(t,4.05,4.6))}}px)`;o('ph',r(t,4.05,4.3)*(1-r(t,6,6.2)));o('ex',r(t,4.4,4.6)*(1-r(t,6,6.2)));
o('fim',r(t,6.2,6.45));$('fim').style.transform=`scale(${{.96+.04*r(t,6.2,6.6)}})`;o('logo',1)}};quadro(0)</script>'''
open('filme.html','w').write(html)
