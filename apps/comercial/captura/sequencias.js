// Sequências reais para a animação: conexão, ao vivo e a página inteira da falha.
const { open, go, nav } = require('./lib.js');
const D = (process.env.SAIDA || '/home/user/carcheck/apps/comercial/assets/telas/seq') + '/';
const hide = (p) => p.evaluate(() => document.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) e.style.setProperty('display', 'none', 'important'); }));
const what = process.argv[2];
(async () => {
  const tall = what === 'falha';
  const { b, p } = await open({ w: 450, h: tall ? 1900 : 975, dpr: 2, scen: what === 'aovivo' ? 'sensores-variaveis' : undefined });
  p.setDefaultTimeout(9000);
  const log = [];
  const seq = async (name, n, gap) => { const t0 = Date.now(); for (let i = 0; i < n; i++) { log.push((Date.now() - t0) / 1000); await p.screenshot({ path: `${D}${name}-${String(i).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 92 }); await p.waitForTimeout(gap); } console.log(name, log.map((x) => x.toFixed(2)).join(' ')); };
  await go(p, '/conexao', 2500); await hide(p);
  await p.getByText('Já encaixei').click(); await p.waitForTimeout(1500);
  const q = p.getByText('Permitir Bluetooth'); if (await q.count()) await q.first().click();
  const dev = p.getByText(/^OBDII/).first(); await dev.waitFor(); await hide(p);
  if (what === 'conexao') { await dev.click(); await seq('conexao', 26, 20); }
  else { await dev.click(); await p.waitForTimeout(3500);
    if (what === 'aovivo') { await p.getByText('Ver dados ao vivo').click(); await p.waitForTimeout(5000); await hide(p); await seq('aovivo', 40, 0); }
    if (tall) { await p.getByText('Começar a verificação').click(); await p.waitForTimeout(6000); await p.mouse.click(393, 64); await p.waitForTimeout(700); await nav(p, '/falha/P0301', 2000); await hide(p); /* a conversa com IA ainda não está no ar: o botão não aparece no comercial */ await p.getByText('Entender com a RaioX AI').first().evaluate((e) => { let b = e; while (b.parentElement && b.getAttribute('role') !== 'button') b = b.parentElement; b.style.display = 'none'; }); await p.waitForTimeout(300); await p.screenshot({ path: D + 'falha.jpg', type: 'jpeg', quality: 94 }); }
  }
  await b.close();
})();
