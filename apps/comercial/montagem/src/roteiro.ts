// Textos aprovados no storyboard. `*palavra*` marca o destaque em coral.
export type Scene = { title: string; hold?: number; topo?: number; caps: string[]; note?: string };

export const SCENES: Scene[] = [
  { title: 'Você sabe o que está acontecendo com seu carro?', caps: ['Seu carro pode estar', 'tentando te *avisar*', 'de alguma coisa.'] },
  { title: 'Conheça o RaioX Motor.', caps: ['Com o RaioX Motor,', 'você finalmente *entende*', 'o que ele tem a dizer.'], note: 'Modelo conceitual' },
  { title: 'Conecte. Abra. Descubra.', caps: ['Conecte o dispositivo ao carro', 'e tenha informações', 'diretamente no seu *celular.*'], note: 'Modelo conceitual. Dados demonstrativos.' },
  { title: 'Entenda as falhas do seu veículo.', topo: 168, hold: 1.3, caps: ['Identifique *falhas*', 'e entenda o que elas significam,', 'sem *complicação.*'], note: 'Dados demonstrativos' },
  { title: 'Seu carro em tempo real.', hold: 1.75, caps: ['Acompanhe informações importantes', 'do seu veículo', 'em *tempo real.*'], note: 'Dados demonstrativos. Carro parado.' },
  { title: 'Veja o carro por dentro.', caps: ['E veja, no *Raio-X em 3D,*', 'a região do carro', 'ligada à *falha.*'], note: 'Desenho ilustrativo. Dados demonstrativos.' },
  { title: 'Mais informação. Mais controle.', caps: ['Mais conhecimento', 'para cuidar do seu carro', 'e tomar melhores *decisões.*'], note: 'Dados demonstrativos' },
  { title: 'Seu carro fala. Agora você entende.', caps: [], note: 'Modelo conceitual' },
];
