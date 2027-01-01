# Mesa de Som Paredão

App web instalável para celular e tablet, para tocar e equalizar o som do paredão.

## Telas

| Tela | O que faz |
|---|---|
| Mesa | Mesa analógica de 6 canais (mic, decks A e B, sirene de polícia, buzina de carreta, plataformas online): ganho, 4 faixas de EQ, mute, LEDs, A ⟷ B, grave, fader principal, efeitos de DJ e dois decks |
| EQ | 31 bandas, presets, corte subsônico, passa-baixa, cortes e níveis das vias, modo dividido, limitador |
| Músicas | Importar, pastas, playlists, favoritas, busca, enviar para o deck A ou B |
| Online | YouTube, YouTube Music, Spotify, Deezer e SoundCloud, com links salvos |
| Microfone | Anti-microfonia: corta o grave, filtra o apito e baixa o microfone em silêncio |
| Testes | Ruído rosa, tom de teste, analisador pelo microfone, cálculo de ohms e bateria |
| Visual | Nome, logo, imagem de fundo, temas, cores, LEDs, strobo e backup |
| Dicas | Ligação, ajuste de ganho, faixas das vias, energia e segurança |

Em **Visual > Mesa de som** dá para escolher a mesa branca ou preta e a luz dos botões.

## Decks A e B

- **Abrir músicas:** escolha um ou vários arquivos.
- **Abrir pasta:** toca as músicas da pasta e das subpastas direto do aparelho, sem enviar nada.
  Arquivos ocultos (como os `._` que o Mac grava no pendrive) e formatos que o aparelho não toca ficam de fora.
- **Reabrir pasta:** carrega de novo a última pasta, sem passar pelo seletor. O navegador pode pedir
  uma confirmação; se oferecer "Permitir em todas as visitas", escolha essa.
- **Lista:** mostra o que foi carregado, destaca a música atual e toca a que você tocar com o dedo.

**Reabrir pasta** só aparece em navegadores com o seletor de pasta do sistema (endereço em HTTPS).
A lista dos decks não fica salva: depois de fechar o app, reabra a pasta.

## Efeitos e buzinas

| Botão | Som | Segundo toque |
|---|---|---|
| Polícia (conector) | gravação, em repetição | desliga |
| Carreta (conector) | gravação | para |
| Corneta | gravação | para |
| Contagem | gravação de contagem regressiva | para |
| Fogos | gravação de fogos de artifício | para |
| Explosão, Grave | gravação | toca de novo |
| Scratch, Laser, Subida | calculados pelo app | toca de novo |

O volume, o EQ e o mute dos efeitos ficam no canal 5 (**Carreta**). Comece com o volume baixo,
principalmente no **Grave**, que é forte e contínuo.

Os arquivos gravados ficam em `public/sons/` e funcionam sem internet. Para trocar um som, substitua
o arquivo mantendo o nome e gere o build de novo. Como o repositório e o app são públicos, use
apenas sons que você tenha direito de distribuir.

## Primeiro uso

1. Ligue o celular ao som com os amplificadores desligados. Depois ligue os amplificadores com o ganho baixo.
2. Em **EQ**, escolha o preset "Plano".
3. Em **Músicas**, toque em "Importar músicas" (MP3, WAV, M4A e outros que o navegador tocar).
4. Toque em **▶ A** e suba o volume aos poucos.
5. Ajuste o EQ e use "Salvar ajuste atual" para guardar.

Dicas: toque duas vezes num controle para voltar ao padrão. Para os LEDs seguirem o som das
plataformas, ligue "Medir pelo microfone" na aba Testes.

## Rodar no computador

Precisa do [Node.js](https://nodejs.org) 22.12 ou mais novo. No Terminal, dentro da pasta do projeto:

    npm install
    npm run dev       # abra o endereço mostrado
    npm test          # testes automáticos
    npm run build     # gera a pasta dist/
    npm run preview   # abre a versão gerada

`npm run dev` também mostra um endereço "Network" para abrir no celular na mesma rede Wi-Fi.
Nesse endereço (HTTP) o microfone, a tela sempre acesa, a instalação e o limitador principal
não funcionam (um compressor do navegador entra no lugar). Para usar de verdade, publique em HTTPS.

## Publicar

Rode `npm run build` e escolha uma opção. O endereço fica público.

- **Coolify:** envie o projeto para um repositório Git, crie um recurso a partir dele, escolha
  **Build Pack: Dockerfile**, porta **80**, e informe um domínio com `https://`. O `Dockerfile` já gera o app.
- **Netlify:** entre em https://app.netlify.com/drop e arraste a pasta `dist/`.
- **GitHub Pages:** envie o **conteúdo** de `dist/` para um repositório e, em Settings > Pages,
  publique a partir da branch.

Para atualizar, gere o build de novo e envie outra vez. No celular, feche e abra o app
(às vezes duas vezes) para carregar a versão nova.

## Instalar no celular

Abra o endereço publicado:

- **Android (Chrome):** menu ⋮ > Instalar app
- **iPhone (Safari):** Compartilhar > Adicionar à Tela de Início

Depois de aberto uma vez, o app funciona sem internet (menos as plataformas online).

## Seus dados

Tudo fica só no aparelho; nada é enviado ao servidor. Em **Visual > Backup** dá para exportar e
importar presets, ajustes, cores e links. **Músicas, imagens e a pasta lembrada não entram no backup**: guarde os
arquivos originais. Apagar os dados do navegador apaga a biblioteca.

## Busca do YouTube dentro do app (opcional)

1. No Google Cloud Console, crie um projeto e ative a "YouTube Data API v3".
2. Crie uma chave de API e restrinja ao endereço do seu app.
3. Cole a chave na tela **Online**.

Sem a chave, os botões de busca abrem o site de cada plataforma.

## Limites

- **Plataformas pela mesa:** só no Chrome ou Edge de computador. Abra a música na aba Online, clique em
  "Ligar na mesa", escolha a aba da plataforma e marque "Compartilhar áudio da aba". No celular o som
  dos players sai direto, sem passar pela mesa.
- O app não baixa músicas das plataformas.
- iPhone com a tela bloqueada pode parar o áudio.
- O modo dividido é mono: L = grave, R = médio e corneta.
- O limitador evita clipagem digital; não substitui o ajuste dos amplificadores nem o crossover
  que protege driver e tweeter.

## Estrutura do projeto

    src/audio/     mesa, efeitos, equalizador, vias, limitador, analisador
    src/storage/   músicas, ajustes e backup
    src/online/    reconhecimento dos links
    src/ui/        telas e estilo
    tests/         testes automáticos
    public/        ícones, manifesto e sons dos botões
