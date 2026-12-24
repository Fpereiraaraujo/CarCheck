const {open,go,nav}=require('/home/user/carcheck/apps/comercial/captura/lib.js');
const hide=(p)=>p.evaluate(()=>document.querySelectorAll('*').forEach((e)=>{if(e.shadowRoot)e.style.setProperty('display','none','important')}));
(async()=>{const {b,p}=await open({w:450,h:975,dpr:2.7});p.setDefaultTimeout(9000);
await go(p,'/conexao',2500);await hide(p);await p.getByText('Já encaixei').click();await p.waitForTimeout(1500);const q=p.getByText('Permitir Bluetooth');if(await q.count())await q.first().click();
await p.getByText(/^OBDII/).first().click();await p.waitForTimeout(3500);await hide(p);await p.getByText('Começar a verificação').click();await p.waitForTimeout(7000);
await nav(p,'/',1200);await hide(p);await p.mouse.click(393,54);await p.waitForTimeout(900);
for(let i=0;i<6;i++){await p.screenshot({path:`/tmp/ini-${i}.png`});await p.waitForTimeout(700)}
await b.close()})();
