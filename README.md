# nfl-manager-game
Jogo de Futebol Americano Minimalista

## Testes

`npm test` roda o pente fino completo. O GitHub roda o mesmo a cada commit.

| Etapa | O que confere |
| --- | --- |
| `typecheck` | tipos |
| `test:partida` | regras do jogo, box e placar que fecham, replay idêntico, perguntas por modo, médias da liga |
| `sim` | temporadas inteiras com offseason e draft: elencos, cap, contratos, comissão, salvar e abrir |
| `test:telas` | todas as telas e abas nas 8 fases do ano, no computador e no celular, claro e escuro |
| `test:macaco` | cliques ao acaso em cada fase, com o save conferido no fim |
| `test:jogo` | dia de jogo nos três modos, melhores momentos, mapa de lances e resumo da rodada |
| `test:estreia` | primeira carreira na tela: dicas, comissão, simular o ano e a offseason só com o botão do topo |
| `test:avisos` | cada aviso, pendência e botão de mensagem leva a algo que dá para fazer, em três anos de jogo |
| `test:assistente` | um ano inteiro com a comissão cuidando de tudo, metas do dono, titulares e níveis de dificuldade |
| `test:rodada` | os jogos mostrados ao vivo são os registrados, o mapa do ano fecha com as estatísticas |
| `test:velocidade` | tempo do clique até a tela aparecer, em todas as telas e no dia de jogo |
| `e2e` | nova carreira e primeira semana |

Toda falha traz a semente e o comando que a repete. As telas pedem o Playwright (`npm i --no-save playwright && npx playwright install chromium`) e, antes de rodar sozinhas, `npm run test:build && npm run test:saves`.
