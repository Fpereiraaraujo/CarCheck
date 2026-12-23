// Monta o storyboard (PDF + PNG). Uso: node storyboard.cjs <pasta dos quadros c1..c8.jpg> <saída>
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const [IMG, OUT] = process.argv.slice(2);
const FONTS = path.join(__dirname, '../assets/fontes');
const uri = (f, t) => `data:${t};base64,${fs.readFileSync(f).toString('base64')}`;
const face = (n, w, f) =>
  `@font-face{font-family:${n};font-weight:${w};src:url(${uri(path.join(FONTS, f), 'font/ttf')})}`;

const SCENES = [
  {
    time: '0 a 4 s',
    name: 'O carro avisa',
    title: 'Você sabe o que está acontecendo com seu carro?',
    cap: ['tentando te ', 'avisar'],
    voice: 'Seu carro pode estar tentando te avisar de alguma coisa.',
    move: 'A luz da injeção acende no primeiro meio segundo. A câmera chega perto, devagar.',
    sound: 'Alerta curto do painel e um grave contido.',
  },
  {
    time: '4 a 8 s',
    name: 'O scanner aparece',
    title: 'Conheça o CarCheck.',
    cap: ['você finalmente ', 'entende'],
    voice: 'Com o CarCheck, você finalmente entende o que ele tem a dizer.',
    move: 'A luz âmbar vira faíscas, que giram e formam o scanner. Ele dá uma volta e para de frente.',
    sound: 'As faíscas sobem de tom e a trilha entra.',
    note: 'Modelo conceitual',
  },
  {
    time: '8 a 12 s',
    name: 'Encaixe e conexão',
    title: 'Conecte. Abra. Descubra.',
    cap: ['diretamente no seu ', 'celular'],
    voice: 'Conecte o dispositivo ao carro e tenha informações diretamente no seu celular.',
    move: 'O scanner encaixa com um tranco leve. As luzes acendem e a câmera desce até o celular.',
    sound: 'Clique do encaixe e pulso de conexão.',
    note: 'Modelo conceitual. Dados demonstrativos.',
  },
  {
    time: '12 a 17 s',
    name: 'A falha explicada',
    title: 'Entenda as falhas do seu veículo.',
    cap: ['sem ', 'complicação'],
    voice: 'Identifique falhas e entenda o que elas significam, sem complicação.',
    move: 'O celular gira e a tela rola: código, o que significa, causas e o que fazer.',
    sound: 'Toques leves a cada bloco.',
    note: 'Dados demonstrativos',
  },
  {
    time: '17 a 22 s',
    name: 'Tempo real',
    title: 'Seu carro em tempo real.',
    cap: ['em ', 'tempo real'],
    voice: 'Acompanhe informações importantes do seu veículo em tempo real.',
    move: 'Rotação, temperatura e tensão mudam na tela. Velocidade em zero, com o carro parado.',
    sound: 'Motor real em marcha lenta, baixo.',
    note: 'Dados demonstrativos. Carro parado.',
  },
  {
    time: '22 a 27 s',
    name: 'Raio-X em 3D',
    title: 'Veja o carro por dentro.',
    cap: ['a região ligada à ', 'falha'],
    voice: 'E veja, no Raio-X em 3D, a região do carro ligada à falha.',
    move: 'O carro transparente sobe da tela e gira. O cilindro 1 acende em âmbar.',
    sound: 'Varredura digital e subida da trilha.',
    note: 'Desenho ilustrativo. Dados demonstrativos.',
    fault: [771, 868],
  },
  {
    time: '27 a 31 s',
    name: 'Controle',
    title: 'Mais informação. Mais controle.',
    cap: ['melhores ', 'decisões'],
    voice: 'Mais conhecimento para cuidar do seu carro e tomar melhores decisões.',
    move: 'Três celulares abrem em leque: histórico, notificações e manutenção.',
    sound: 'Trilha aberta e positiva.',
    note: 'Dados demonstrativos',
  },
  {
    time: '31 a 35 s',
    name: 'Assinatura',
    title: 'Seu carro fala. Agora você entende.',
    voice: 'CarCheck. Seu carro fala. Agora você entende.',
    move: 'Scanner e celular lado a lado. A câmera para e entram o nome e a chamada.',
    sound: 'Assinatura sonora curta, de duas notas.',
    note: 'Modelo conceitual',
    end: true,
  },
];

const marker = ([x, y]) =>
  `<svg viewBox="0 0 1080 1920"><path d="M${x} ${y + 34} L${x + 50} ${y + 240}" stroke="#FFB52E" stroke-width="4"/><circle cx="${x}" cy="${y}" r="34" fill="none" stroke="#FFB52E" stroke-width="5"/><rect x="${x - 85}" y="${y + 240}" width="270" height="74" rx="37" fill="#11154A" stroke="#FFB52E" stroke-width="3"/><text x="${x + 50}" y="${y + 290}" text-anchor="middle" font-family="Exo2" font-weight="700" font-size="38" fill="#F3F4FF">Cilindro 1</text></svg>`;

const frame = (s, i) =>
  [
    `<div class=f><img src="${uri(`${IMG}/c${i + 1}.jpg`, 'image/jpeg')}"><div class=g1></div><div class=g2></div>`,
    `<div class=ti>${s.title}</div>`,
    s.fault ? marker(s.fault) : '',
    s.cap ? `<div class=ca>${s.cap[0]}<b>${s.cap[1]}</b></div>` : '',
    s.end
      ? '<div class=en><div class=lo>CARCHECK</div><div class=ct>Conheça o CarCheck.</div></div>'
      : '',
    s.note ? `<div class=no style="${s.end ? 'top:1610px' : ''}">${s.note}</div>` : '',
    '</div>',
  ].join('');

const css = `
${face('Exo2', 400, 'Exo2_400Regular.ttf')}
${face('Exo2', 600, 'Exo2_600SemiBold.ttf')}
${face('Exo2', 700, 'Exo2_700Bold.ttf')}
${face('Michroma', 400, 'Michroma_400Regular.ttf')}
@page{size:1080px 1350px;margin:0}
*{box-sizing:border-box;margin:0}
body{font:400 29px/1.36 Exo2;color:#F3F4FF;background:#0A0C1C}
section{width:1080px;height:1350px;position:relative;overflow:hidden;break-after:page;background:radial-gradient(900px 700px at 70% 0%,#1B2160,#0E1235 60%,#0A0C24);padding:60px 56px}
h2{font:400 38px/1.25 Michroma}
.s{color:#AEB5EA}
.tm{font:700 30px Exo2;color:#FF7A7C;margin-bottom:6px}
.f{width:1080px;height:1920px;position:relative;overflow:hidden;border-radius:48px}
.f img,.f svg{position:absolute;inset:0;width:100%;height:100%}
.g1{position:absolute;left:0;right:0;top:0;height:640px;background:linear-gradient(#070920d0,#07092000)}
.g2{position:absolute;left:0;right:0;bottom:0;height:760px;background:linear-gradient(#07092000,#070920b8 60%)}
.ti{position:absolute;left:80px;right:80px;top:215px;font:700 74px/1.12 Exo2;text-align:center;text-wrap:balance;text-shadow:0 4px 24px #04051a}
.ca{position:absolute;left:60px;right:60px;top:1420px;text-align:center;font:700 66px/1.15 Exo2;text-shadow:0 4px 24px #04051a,0 0 8px #04051a}
.ca b{color:#FF8A72}
.no{position:absolute;left:0;right:0;top:1540px;text-align:center;font:600 28px Exo2;color:#C4CAF5}
.en{position:absolute;left:0;right:0;top:1330px;text-align:center}
.lo{font:400 84px Michroma;text-shadow:0 4px 30px #04051a}
.ct{display:inline-block;margin-top:22px;font:700 44px Exo2;padding:18px 44px;border-radius:60px;background:linear-gradient(90deg,#FF4E63,#FF8A5B)}
.w{position:absolute;left:56px;top:190px;width:594px;height:1056px}
.r{position:absolute;left:684px;top:190px;width:342px}
.r h3{font:700 27px Exo2;color:#8FA0FF;margin:26px 0 4px}
.r h3:first-child{margin-top:0}
.k{background:#20266B;border:2px solid #2F3685;border-radius:24px;padding:26px 30px;margin-top:20px}
.k h3{font:700 31px Exo2;margin-bottom:6px}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:20px 16px}
.mini{width:230px;height:409px;overflow:hidden}`;

const overview = SCENES.map(
  (s, i) =>
    `<div><div class=mini><div style="zoom:.21296">${frame(s, i)}</div></div><div style="font:700 25px Exo2;margin-top:8px">${i + 1}. ${s.name}</div><div class=s style="font-size:24px">${s.time}</div></div>`,
).join('');

const card = (h, t) => `<div class=k><h3>${h}</h3>${t}</div>`;
const pages = [
  `<section><h2>Storyboard</h2><p class=s style="margin:8px 0 22px">Comercial de lançamento, 35 segundos, 8 cenas.</p><div class=grid>${overview}</div><p class=s style="margin-top:22px">São quadros parados. O texto grande fica no alto e a legenda acompanha a voz, embaixo.</p></section>`,
  ...SCENES.map(
    (s, i) =>
      `<section><div class=tm>Cena ${i + 1}, de ${s.time}</div><h2>${s.name}</h2><div class=w><div style="zoom:.55">${frame(s, i)}</div></div><div class=r><h3>Texto na tela</h3>${s.title}<h3>Narração</h3>“${s.voice}”<h3>Movimento</h3>${s.move}<h3>Som</h3>${s.sound}</div></section>`,
  ),
  `<section><h2>Para aprovar</h2>${[
    card(
      'Seu roteiro foi mantido',
      'As frases são as do seu texto. Só a cena 6 mudou, do assistente de IA para o Raio-X, com texto e narração novos.',
    ),
    card(
      'Consumo saiu da cena 5',
      'O painel ao vivo do app não mostra consumo. Ficaram rotação, temperatura, tensão e velocidade.',
    ),
    card(
      'Mostrador da cena 5',
      'O arco de rotação é o da tela real do app. Não tem ponteiro.',
    ),
    card(
      'Voz',
      'A mesma dos vídeos anteriores, gravada cena por cena. Pela minha estimativa, no ritmo do último vídeo, todas as falas cabem no tempo da cena.',
    ),
    card(
      'Depois do seu ok',
      'Faço a prévia animada em baixa resolução com a voz, para você sentir o ritmo. Em seguida vem a renderização final.',
    ),
  ].join('')}</section>`,
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
  await page.setContent(`<style>${css}</style>${pages.join('')}`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  const over = await page.$$eval('section', (list) =>
    list.map((e, i) => [i + 1, e.scrollHeight]).filter((x) => x[1] > 1350),
  );
  console.log('estouro', over);
  await page.pdf({
    path: `${OUT}/storyboard.pdf`,
    width: '1080px',
    height: '1350px',
    printBackground: true,
  });
  const list = await page.$$('section');
  for (let i = 0; i < list.length; i++) {
    const n = String(i + 1).padStart(2, '0');
    await list[i].screenshot({ path: `${OUT}/pagina-${n}.jpg`, type: 'jpeg', quality: 90 });
  }
  await browser.close();
})();
