import { cartao, el } from './dom';

const DICAS: [string, string[]][] = [
  ['Ligando o cabo', [
    'Desligue os amplificadores antes de plugar ou desplugar.',
    'Prefira cabo a Bluetooth: menos atraso e mais qualidade. Celular sem saída P2 precisa de adaptador.',
    'Ative o "Não perturbe" para notificação não estourar no paredão.',
    'Desligue equalizadores do próprio celular para não somar dois ajustes.',
  ]],
  ['Regulando o ganho sem distorcer', [
    '1. Ganho dos amplificadores no mínimo, EQ em "Plano".',
    '2. Volume do celular alto (perto do máximo), Master da mesa em 70%.',
    '3. Toque uma música e suba o ganho de cada amplificador até o som começar a sujar; volte um pouco.',
    '4. Só então ajuste o EQ. Prefira cortar o que sobra a aumentar o que falta.',
  ]],
  ['Faixas de cada via (ponto de partida)', [
    'Grave (subwoofer): até 80–150 Hz. Médio grave: 100–500 Hz.',
    'Corneta média (driver): de 1 kHz para cima. Tweeter: de 5 a 8 kHz para cima.',
    'Os limites corretos estão no manual de cada falante. Driver e tweeter precisam do corte no processador ou no crossover: este app, sozinho, não os protege.',
    'Ajuste o subsônico um pouco abaixo da sintonia da caixa.',
  ]],
  ['Energia e segurança', [
    'Use fusível perto da bateria e cabos da bitola certa.',
    'Voltagem caindo causa distorção e queima módulo: acompanhe com um voltímetro.',
    'Som muito alto machuca o ouvido em minutos. Use protetor auricular perto do paredão.',
    'Respeite as leis de som da sua cidade.',
  ]],
  ['No celular', [
    'Instale: Android (Chrome) menu ⋮ > "Instalar app". iPhone (Safari) Compartilhar > "Adicionar à Tela de Início".',
    'Mantenha o app aberto e a tela ligada durante a festa, com o carregador.',
    'Guarde também uma cópia das músicas: o sistema pode apagar dados de apps web se faltar espaço.',
  ]],
  ['Ideias para as próximas versões', [
    'Controle remoto: um segundo celular comandando a mesa.',
    'Modo automático (DJ) com passagem suave entre as músicas.',
    'Efeitos e vinhetas (sirene, locução pronta) em botões.',
    'Ligação com processador digital ou fita de LED real via Bluetooth, conforme o modelo.',
    'Versão para notebook com separação real das 3 vias em interface multicanal.',
  ]],
];

export const telaDicas = () => el('div', {}, ...DICAS.map(([t, linhas]) => cartao(t, el('ul', {}, ...linhas.map((l) => el('li', {}, l))))));
