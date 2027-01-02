/**
 * Política de privacidade, única fonte para o app e para a página do site
 * (`node scripts/store/privacy.mjs`). Descreve a versão da loja: mudou o que o app guarda, pede
 * ou envia, mude aqui, na ficha de segurança dos dados e na data. Sem import do React Native: o
 * script do site lê este arquivo direto.
 */
export const privacyFor = (phone: 'android' | 'iphone') =>
  ({
    title: 'Privacidade',
    updated: 'Atualizada em 27 de dezembro de 2026',
    summary:
      'O RaioX Motor não tem cadastro, não mostra anúncios e não envia os dados do seu carro sem você pedir. As leituras e os registros ficam no seu celular.',
    sections: [
      {
        title: 'O que fica guardado no celular',
        items: [
          'Os carros que você cadastra: marca, modelo, ano, motor, combustível e quilometragem. O cadastro não pede placa, chassi nem o nome do dono.',
          'As verificações, as leituras do carro, as viagens, os alertas e os registros de quando a luz foi apagada.',
          'O que você anota: manutenção, vencimentos (só a data), gastos, abastecimentos e a avaliação de um carro usado. Nessa avaliação a placa é opcional.',
          'O nome e o endereço Bluetooth do último scanner usado, para conectar de novo.',
          'Suas preferências, como a aparência e os limites de alerta.',
        ],
      },
      {
        title: 'O que sai do celular',
        items: [
          'Nada sai sozinho. O RaioX Motor não usa serviço de estatística, de anúncio ou de rastreamento.',
          'Quando você pergunta à RaioX AI, a pergunta, as últimas mensagens e o resumo dos dados do carro passam pelo nosso servidor e vão para a OpenAI. Placa, chassi e localização não entram nesse resumo.',
          'Quando você busca a FIPE pela placa, ela passa pelo nosso servidor e vai para o Consulta de Placa, só para achar a versão do carro. Nosso servidor não guarda a placa. O fornecedor informa que guarda o resultado por 30 dias.',
          'Quando você avalia ou denuncia uma resposta da RaioX AI, isso vai para o nosso servidor. Na denúncia, vai também o texto da resposta, apagado depois de 90 dias.',
          'Para limitar o uso, o servidor guarda um código sorteado para esta instalação, a contagem de consultas e, por cerca de um dia, um resumo embaralhado do endereço de rede. Não guarda nome, telefone ou e-mail.',
          'Quando você compartilha um relatório, uma planilha, o teste do scanner ou uma cópia de segurança, o arquivo vai para o aplicativo que você escolher.',
          'Quando você toca em um link, como o da tabela FIPE ou o do gov.br, ele abre fora do app e vale a política daquele site.',
        ],
      },
      {
        title: 'Permissões',
        items: [
          'Bluetooth: para encontrar o scanner e conversar com ele.',
          phone === 'android'
            ? 'Notificações: para alertas do carro, lembretes e o aviso de que o monitoramento está ligado.'
            : 'Notificações: para alertas do carro e lembretes.',
          ...(phone === 'android'
            ? [
                'Serviço em primeiro plano: mantém a leitura do scanner com o app minimizado, enquanto o scanner que você conectou estiver ligado. Você pode parar pela notificação ou desligar em Configurar alertas.',
              ]
            : []),
          phone === 'android'
            ? 'Localização: só no Android 11 ou mais antigo, porque nele o sistema exige essa permissão para procurar aparelhos Bluetooth. O app não lê nem guarda onde você está.'
            : 'Localização: só se você ligar o traçado das viagens. Fica no celular e nunca é enviada.',
        ],
      },
      {
        title: 'Por quanto tempo e como apagar',
        items: [
          phone === 'android'
            ? 'Os dados ficam até você apagar os registros no app, limpar os dados do RaioX Motor nas configurações do Android ou desinstalar o app.'
            : 'Os dados ficam até você apagar os registros no app ou apagar o app do iPhone.',
          phone === 'android'
            ? 'O app fica fora do backup automático do Google. Ao desinstalar, os registros se perdem, a não ser que você tenha guardado uma cópia de segurança. A cópia é um arquivo sem senha, que fica onde você escolher.'
            : 'O backup do iPhone (iCloud ou computador), se você usar, também guarda os registros do app. Sem ele, ao apagar o app os registros se perdem, a não ser que você tenha guardado uma cópia de segurança. A cópia é um arquivo sem senha, que fica onde você escolher.',
          phone === 'android'
            ? 'Os dados ficam na área do Android reservada ao RaioX Motor, que outros aplicativos não acessam.'
            : 'Os dados ficam na área do iPhone reservada ao RaioX Motor, que outros aplicativos não acessam.',
        ],
      },
      {
        title: 'Seus direitos',
        items: [
          'Não temos como ver, corrigir ou apagar os registros que ficam no seu celular. Esse controle é seu.',
          'Para dúvidas ou pedidos sobre a Lei Geral de Proteção de Dados (LGPD), fale com a gente pelo contato abaixo. Se escrever, usamos seu contato só para responder.',
        ],
      },
      {
        title: 'Idade e mudanças',
        items: [
          'O RaioX Motor é feito para motoristas, maiores de 18 anos.',
          'Se uma versão nova passar a enviar algum dado, esta política muda antes, e o app pede sua autorização quando for o caso.',
          'A compra do scanner é feita no site, que tem as próprias regras para os dados do pedido.',
        ],
      },
    ],
    contactTitle: 'Quem publica o RaioX Motor',
    openOnline: 'Ver no site',
  }) as const;

/** Versão do Android, a publicada no site. */
export const privacy = privacyFor('android');
