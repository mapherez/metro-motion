# Desenvolvimento, CI e release

O contrato é o mesmo em todos os projetos: commit/push de código → CI completo → pedido explícito de release → reutilização da aprovação → build/empacotamento/publicação.

## Uso

```sh
npm run hooks:install
# Editar, fazer commit e push do código na branch main.
# Aguardar o CI de origem, ou deixar a release aguardar pela sua conclusão.
npm run release
# Ou indicar a versão diretamente:
npm run release -- X.Y.Z
```

O script de release exige uma árvore limpa. Prepara apenas os campos de versão permitidos; alterações de código ou de dependências externas obrigam a novo CI. O pedido de release não volta a executar os testes de origem. Se a aprovação estiver pendente, o publisher aguarda; se falhar ou não existir, para antes de construir/publicar. Para recuperar, corrige ou repete o CI do commit de origem e volta a executar o workflow de release que falhou.

A aprovação pertence ao commit de origem exato; não basta existir outro CI verde no repositório.

## Hooks e verificações locais

Os hooks ficam ativos com `npm run hooks:install` e são reinstalados no prepare npm. Os frontends com instalação separada também fazem a instalação quando os scripts da raiz estão presentes. Os builds de distribuição sem esses scripts saltam esta configuração.

- Antes do commit: formatação automática do conteúdo preparado para commit, com Vite+ e os formatadores nativos; as correções entram automaticamente no stage. NoteX mantém as verificações SCSS; voice usa Ruff; PC Configurator usa as regras migradas para Vite+ e preserva os testes impactados.
- Antes do push: `npm run prepush`, com as verificações próprias da stack. Um push composto apenas pelo pedido de release é reconhecido e deixa a aprovação para o GitHub, sem repetir os checks locais.
- `npm run check`: `node tools/git-hooks.mjs check`.
- `NOX_SKIP_HOOKS=1` permite desativar os hooks num processo local; a aprovação obrigatória no GitHub continua ativa.

## CI e distribuição

[CI](.github/workflows/ci.yml) · [Release](.github/workflows/release.yml)

Publica a imagem `ghcr.io/mapherez/metro-motion-app`, com os aliases de versão e `latest`, e cria uma GitHub Release.

Os builds de publicação continuam necessários para incorporar a nova versão, plataformas e assinatura. Smoke checks do artefacto final não equivalem a repetir a suite de testes de origem.

## Vite+ e formatação

Vite+ 1.6.0 no monorepo, com pnpm 9.15.9 e catálogo partilhado. O prebuild do frontend seleciona apenas as bibliotecas dependentes; os testes de apresentação continuam no runner Node com o loader Vite+.

- Formatar: `npm run format`.
- Verificar formato/lint/tipos JS/TS: `npm run check:code`.
- O hook formata o stage com Vite+ e as ferramentas nativas, incluindo CSS/SCSS e Go; push e CI verificam a mesma configuração.
- Oxfmt usa espaços, LF e `insertFinalNewline: true`. Ficheiros gerados, dependências e outputs ficam excluídos.
- A configuração VS Code na pasta `.` recomenda o Vite Plus Extension Pack e ativa formatação ao guardar. Instalar a extensão recomendada permite usar essa integração; os hooks funcionam pela CLI.
- Go/Rust/Python continuam com as ferramentas próprias onde se aplicam.

Os checks bloqueiam erros e problemas de formatação. Alguns projetos têm avisos de lint em código anterior, mantidos visíveis sem alterar silenciosamente o comportamento da aplicação. Documentação: [Vite+](https://viteplus.dev/guide/) · [Hooks](https://viteplus.dev/guide/commit-hooks).

## Automatic formatting

`npm run format` formats all tracked source and text files. `npm run format:check`
checks the same files with the same configuration, without changing them.
The pre-commit hook formats staged contents and updates the index automatically,
including native languages. Unstaged edits stay unstaged; overlapping edits cause
an explicit error before any file or index change. Push reads the committed blobs (uncommitted fixes cannot mask an invalid commit).
Source CI verifies the same formatting; the push hook never rewrites an existing commit.

Vite+ formats JS/TS, JSX/TSX, CSS/SCSS/Less, HTML, JSON, YAML, TOML, Markdown and
Svelte where used. Go uses gofmt and go mod edit -fmt, Rust uses rustfmt, Python uses pinned Ruff via
uv, Prisma uses its CLI, and complementary formatters cover shell/Dockerfile,
PowerShell, SQL, XML/SVG and nginx configuration. Other UTF-8 text receives LF,
trailing-space cleanup and a final newline (Makefile tabs are preserved).
Install Node dependencies before committing, plus Go/Rust/uv for the native
languages present in the repository. Missing formatters fail with an error.

Binary assets, vendored code, licenses, machine-generated lockfiles and historical
SQL migrations are preserved. The exact immutable migration list is documented
in `format-policy.json` next to the formatter; new migration files are formatted.
Generated source must be formatted by its generator. Formatting options are shared
between Vite+ and the hooks through `format-options.json`. For standalone frontend
builds this JSON lives inside frontend/web and format-policy.json selects its path.

## Instalar no iPhone

Abre a origem HTTPS no Safari e escolhe **Partilhar → Adicionar ao ecrã principal**. Mantém **Abrir como aplicação web** ativo, se a opção aparecer. O manifesto abre o mapa em `/` numa janela própria. O ícone do iPhone é `apps/frontend/public/apple-touch-icon.png` (180 × 180), exportado de `src/assets/mark.svg` com fundo opaco.

O servidor lê o HTML ao iniciar. Ao publicar, substitui a imagem da aplicação e recria o contentor. O browser revalida o HTML a cada novo carregamento e recebe as referências aos ficheiros da versão publicada. Uma sessão suspensa pode continuar a executar a versão anterior até ser recarregada. A aplicação requer rede e não usa um service worker para guardar mapas ou previsões offline.

## Interface e fontes de circulação

A aplicação abre em modo de mapa completo, sem seleção. O logótipo e «Rede» repõem o enquadramento inicial. Um toque no fundo ou um arrasto para fechar o painel mantém o enquadramento atual. O gesto de zoom transforma a camada da rede a cada atualização do Leaflet e a posição das etiquetas é recalculada no fim. A pesquisa aceita a tecla `/` e nomes sem acentos. As favoritas, as recentes e o tema ficam no dispositivo. As ligações `/?station=AM`, `/station/AM`, `/line/verde?reverse=1` e `/train/:id` abrem a estação, a ficha completa, o sentido inverso e uma viagem específica.

Selecionar uma estação preserva a posição e o zoom. No desktop, selecionar um comboio também mantém o enquadramento. No telemóvel, a câmara segue a posição estimada entre a pesquisa e o painel. Arrastar ou fazer zoom interrompe o seguimento até novo toque no comboio. Os limites de deslocação e o zoom mínimo seguem as quadrículas de `lisboa.bin`. Se mudares a cobertura da cartografia, atualiza `city` em `apps/frontend/src/camera.ts` e executa `pnpm test:presentation`.

O componente `TrainGlyph` serve o mapa e a lista de cada linha. A largura determina a altura pelo mesmo viewBox de 32 × 16. O elemento exterior define o alvo de toque e a rotação. A posição é uma estimativa derivada dos tempos de espera. A animação usa o mesmo relógio em ambas as vistas.

- O estado do operador é consultado a cada minuto durante o serviço. Expira ao fim de 120 segundos. As previsões expiram após 30 segundos. A retoma requer novas observações para reexibir comboios. A chave Redis com sufixo `:operator` preserva o histórico recente de interrupção e retoma durante 30 minutos, sem prolongar a validade do estado.
- O cliente usa `/api/stream?catalog=changes`. A primeira mensagem em cada ligação e as alterações do catálogo incluem as estações. As restantes reutilizam o catálogo da própria ligação. O contrato completo de `/api/stream` mantém-se.
- `/api/notices` separa os canais externos dos tempos de espera. O servidor consulta a [página de comunicados](https://www.metrolisboa.pt/institucional/comunicar/comunicados-2/) quando há pedidos, com uma cache de dez minutos por processo. Guarda temporariamente títulos e ligações de publicações recentes. Se a leitura falhar ou a página mudar de formato, a interface identifica o problema e oferece a ligação oficial.
- Para ativar a leitura do [X do Metro](https://x.com/metro_lisboa), configura `METRO_X_BEARER_TOKEN` apenas no servidor e define o limite de despesa na conta do fornecedor. A [API do X](https://docs.x.com/x-api/getting-started/pricing) pode ter custos. A aplicação consulta até 20 publicações por pedido com intervalo mínimo de um minuto por processo e usa `since_id` nas atualizações. Sem chave, mantém a ligação externa. Com `METRO_MOCK=1` nenhum dos leitores contacta a rede.
- Os três canais vêm do mesmo operador. Uma mensagem recente em conflito com a API dá origem a um aviso de confirmação. A classificação automática do texto é conservadora e depende da redação. Os comunicados e pré-avisos não alteram o horário automaticamente. As exceções revistas ficam em `packages/station-data/src/index.ts`, com início, fim e URL da fonte. Atualiza as entradas quando o operador as substituir ou cancelar.

Executa `pnpm test` para validar a ingestão, a partilha do catálogo, as chegadas e as proporções dos símbolos. Para rever o desenho, compara os dois temas no mapa, no detalhe de linha e ao inverter o sentido. Verifica também a leitura com zoom, a pausa, o movimento reduzido e a seleção das estações de correspondência.
