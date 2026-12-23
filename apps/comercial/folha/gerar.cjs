// Monta a folha de direção de arte (PDF + PNG). Uso: node gerar.cjs <pasta das imagens> <pasta de saída>
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const [IMG, OUT] = process.argv.slice(2), A = path.join(__dirname, '../assets');
const T = { '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf' };
const u = (f) => `data:${T[path.extname(f)]};base64,${fs.readFileSync(f).toString('base64')}`;
const r = (n) => u(path.join(IMG, n + '.jpg')), t = (n) => u(path.join(A, 'telas', n + '.png')), m = (n) => u(path.join(A, 'marca', n + '.png'));
const css = `
@font-face{font-family:Exo2;font-weight:400;src:url(${u(A + '/fontes/Exo2_400Regular.ttf')})}
@font-face{font-family:Exo2;font-weight:600;src:url(${u(A + '/fontes/Exo2_600SemiBold.ttf')})}
@font-face{font-family:Exo2;font-weight:700;src:url(${u(A + '/fontes/Exo2_700Bold.ttf')})}
@font-face{font-family:Michroma;src:url(${u(A + '/fontes/Michroma_400Regular.ttf')})}
@page{size:1080px 1350px;margin:0}*{box-sizing:border-box;margin:0}
body{font:400 31px/1.38 Exo2;color:#F3F4FF;background:#0A0C1C}
section{width:1080px;height:1350px;position:relative;overflow:hidden;break-after:page;background:radial-gradient(900px 700px at 70% 0%,#1B2160,#0E1235 60%,#0A0C24);padding:72px}
h1{font:400 58px/1.2 Michroma}h2{font:400 42px/1.25 Michroma;margin-bottom:14px}h3{font:700 33px/1.25 Exo2;margin-bottom:8px}
.s{color:#AEB5EA}.c{color:#FF7A7C}.full{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.g{display:grid;gap:18px}img{display:block}.p{border-radius:22px;overflow:hidden;position:relative;background:#0b0e28}.p img{width:100%;height:100%;object-fit:cover}
.t{position:absolute;left:18px;bottom:14px;font:600 26px Exo2;text-shadow:0 2px 10px #000,0 0 4px #000}
.k{background:#20266B;border:2px solid #2F3685;border-radius:24px;padding:28px 32px}
li{margin:9px 0}ul{padding-left:30px}.n{position:absolute;right:72px;top:80px;color:#6D78C8;font:400 24px Michroma}
.sh{position:absolute;inset:auto 0 0 0;padding:300px 72px 72px;background:linear-gradient(#0A0C1C00,#0A0C1Ce8 58%)}`;
const P = [];
const page = (h, st = '') => P.push(`<section style="${st}">${h}</section>`);
const num = () => `<div class=n>${P.length + 1}</div>`;
page(`<img class=full src="${r('heroi')}"><div class=sh><h1>CARCHECK</h1><h2 style="margin-top:10px">Comercial de lançamento</h2><p>Direção de arte para aprovação. Reels 9:16, 35 segundos.</p><p class=s>Imagens novas, em 3D com luz realista. O scanner é um modelo conceitual.</p></div>`);
page(`${num()}<h2>O que o vídeo<br>pode mostrar</h2><p class=s style="margin-bottom:26px">Conferi no código da versão mais nova do app.</p>
<div class="g"><div class=k><h3 style="color:#4BE3A4">Pronto no app</h3><ul><li>Código da falha explicado em português, com causas e próximos passos</li><li>Rotação, temperatura e tensão em tempo real</li><li>Histórico, notificações e lembretes de manutenção</li><li>Raio-X do carro em 3D</li><li>Consumo: só como estimativa, medido em viagem</li></ul></div>
<div class=k><h3 style="color:#FFB52E">Fica fora ou precisa de aviso</h3><ul><li>Conversa com IA: a tela existe, mas o serviço está desligado</li><li>Consumo no painel ao vivo: não aparece nessa tela do app</li><li>Venda do scanner e link da Play Store: ainda não abriram</li><li>Nada de nota de saúde, “todos os carros” ou “substitui o mecânico”</li></ul></div></div>`);
page(`${num()}<h2>Scanner</h2><p class=s style="margin-bottom:22px;width:850px">Modelo conceitual, a partir do desenho que você mandou no começo do projeto, com a marca de hoje.</p>
<div class=g style="grid-template-columns:1fr 1fr;grid-auto-rows:425px">${[['v-34', 'Três quartos'], ['v-frente', 'Frente'], ['v-lado', 'Lado'], ['v-costas', 'Costas']].map(([i, l]) => `<div class=p><img src="${r(i)}"><div class=t>${l}</div></div>`).join('')}</div>
<p style="margin-top:26px">Corpo de 5,2 cm, cantos redondos, junta entre as metades, frisos para segurar e duas luzes: coral e índigo.</p>`);
page(`${num()}<h2>Conector OBD2</h2><p class=s style="margin-bottom:22px">16 contatos no formato padrão, para o close e o encaixe.</p>
<div class=p style="height:500px"><img src="${r('macro')}"></div><div class=p style="height:500px;margin-top:18px"><img src="${r('v-conector')}"></div>`);
page(`<img class=full src="${r('celular')}">${num()}<div class=sh><h2>Smartphone</h2><p>Android atual, sem marca de ninguém. A tela é o app de verdade, não um desenho.</p></div>`);
page(`${num()}<h2>Telas reais</h2><p class=s style="margin-bottom:24px">Capturadas do app, com dados de exemplo. No vídeo entra o aviso “Dados demonstrativos”.</p>
<div class=g style="grid-template-columns:repeat(4,1fr);gap:14px 24px;padding:0 10px">${[['conexao1', 'Conexão'], ['falha', 'Falha'], ['falha2', 'Próximos passos'], ['aovivo', 'Ao vivo'], ['inicio', 'Início'], ['historico', 'Histórico'], ['alertas', 'Notificações'], ['manutencao', 'Manutenção']].map(([i, l]) => `<div><div class=p style="border:2px solid #2F3685;border-radius:20px"><img style="height:auto" src="${t(i)}"></div><div style="text-align:center;font-size:24px;margin-top:4px">${l}</div></div>`).join('')}</div>`, 'padding-bottom:0');
const sw = [['#0E1235', 'Fundo'], ['#232A7A', 'Brilho'], ['#20266B', 'Cartão'], ['#F2475C', 'Coral'], ['#FF8A5B', 'Laranja'], ['#5B6CFF', 'Índigo'], ['#4BE3A4', 'Normal'], ['#FFB52E', 'Atenção']];
page(`${num()}<h2>Marca, cores<br>e letras</h2>
<div class="g" style="grid-template-columns:300px 1fr;margin-top:22px;align-items:center"><img src="${m('icon')}" style="width:280px;border-radius:62px"><div><div style="font:400 66px Michroma">CARCHECK</div><p class=s>Ícone e nome iguais aos do app. Nada redesenhado.</p></div></div>
<div class=g style="grid-template-columns:repeat(4,1fr);margin-top:36px">${sw.map(([c, n]) => `<div><div style="height:130px;border-radius:20px;background:${c};border:2px solid #ffffff22"></div><b style="font-size:28px">${n}</b><div class=s style="font-size:24px">${c}</div></div>`).join('')}</div>
<div class=k style="margin-top:34px"><div style="font:400 40px Michroma">Michroma</div><p class=s>Nome da marca e títulos curtos</p><div style="font:700 52px Exo2;margin-top:18px">Seu carro fala. <span class=c>Agora você entende.</span></div><p class=s>Exo 2: legendas, com destaque coral em uma palavra por vez</p></div>`);
page(`${num()}<h2>Materiais e luz</h2>
<div class=g style="grid-template-columns:1fr 1fr 1fr;margin-top:20px">${[['m-plastico', 'Plástico fosco'], ['m-contato', 'Contatos dourados'], ['m-metal', 'Vidro e metal']].map(([i, l]) => `<div class=p style="height:300px"><img src="${r(i)}"><div class=t>${l}</div></div>`).join('')}</div>
<div class=k style="margin-top:26px"><ul><li><b>Luz principal</b> branca e macia, no alto, à esquerda</li><li><b class=c>Contraluz coral</b> à direita e <b style="color:#8FA0FF">índigo</b> à esquerda, desenhando o contorno</li><li><b>Fundo marinho</b> com brilho baixo e piso que reflete pouco</li><li><b>Câmera</b> de produto (70 a 100 mm), fundo desfocado e desfoque de movimento natural</li><li><b>Poeira de luz</b> discreta, só quando a luz do painel vira o scanner</li></ul></div>
<div class=k style="margin-top:22px"><h3>Emoção</h3><p>Começa escuro, com a luz âmbar da injeção. Termina claro e calmo, com coral e verde. O vídeo sai da dúvida e chega na tranquilidade.</p></div>`);
page(`${num()}<h2>Composição</h2><p class=s style="margin-bottom:22px">Referências de enquadramento. O storyboard vem na próxima etapa.</p>
<div class=g style="grid-template-columns:1fr 1fr;grid-auto-rows:500px">${[['painel', 'Cena 1: a luz acende'], ['encaixe', 'Cena 3: o encaixe'], ['carro', 'Carro só no contorno'], ['dupla', 'Cena 8: fechamento']].map(([i, l]) => `<div class=p><img src="${r(i)}"><div class=t>${l}</div></div>`).join('')}</div>`);
page(`${num()}<h2>Para aprovar</h2><div class=g style="margin-top:26px"><div class=k><h3>1. Scanner conceitual</h3><p>Uso este modelo no comercial, com o aviso “Modelo conceitual” na tela, até você escolher o aparelho final.</p></div>
<div class=k><h3>2. Cena da IA</h3><p>Minha recomendação é trocar pelo Raio-X 3D, que já funciona e chama mais atenção. Se quiser manter a IA, ela entra com o aviso “Demonstração conceitual”.</p></div>
<div class=k><h3>3. Visual geral</h3><p>Cores, letras, luz e materiais destas páginas.</p></div>
<div class=k><h3>Depois do seu ok</h3><p>Monto o storyboard com um quadro por cena, tempos, textos e narração. O vídeo final só começa depois que você aprovar o storyboard.</p></div></div>`);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 1350 } });
  await p.setContent(`<style>${css}</style>${P.join('')}`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(800);
  const over = await p.$$eval('section', (s) => s.map((e, i) => [i + 1, e.scrollHeight]).filter((x) => x[1] > 1350)); console.log('estouro', over);
  await p.pdf({ path: OUT + '/direcao-de-arte.pdf', width: '1080px', height: '1350px', printBackground: true });
  const s = await p.$$('section'); for (let i = 0; i < s.length; i++) await s[i].screenshot({ path: `${OUT}/pagina-${String(i + 1).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 90 });
  await b.close();
})();
