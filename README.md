# Trilha

Jogo de **trilha** (o "moinho") para jogar contra o computador ou a dois, no navegador: celular, tablet e computador. Pode ser instalado como app (PWA).

## Recursos
- Três jogos: **Trilha de 9** (clássica), **Trilha de 12** (com diagonais) e **Trilha de 3** (rápida, boa para crianças)
- Contra o computador, com 5 níveis (IA negamax com poda alfa-beta, tabela de transposição e aprofundamento iterativo, rodando em Web Worker), ou 2 jogadores no mesmo aparelho
- Regras configuráveis: voar com 3 peças e proteção das peças em moinho
- Treinador: dicas ligáveis, explicação do lance, aviso das ameaças de moinho do adversário e avaliação de cada jogada sua
- Desfazer, empate, desistir; partida salva na conta (continua em qualquer aparelho)
- Cadastro/login (nome, e-mail e senha), pontuação e ranking
- Temas de tabuleiro e sons sintetizados
- Login com Google opcional (desligado por padrão)

## Instalar na hospedagem
Não precisa de banco de dados nem de instalador: as contas ficam em arquivos JSON na pasta `data/`.

1. Baixe o projeto (botão **Code → Download ZIP** no GitHub) e descompacte.
2. Envie a pasta para a hospedagem, por exemplo como `public_html/trilha/` (junto de `damas/`, `domino2/` etc.).
3. Confira se as pastas `data/`, `data/users/` e `data/rate/` aceitam gravação (permissão 755 ou 775). Se não aceitarem, o jogo mostra um aviso explicando isso ao abrir.
4. Abra `https://seu-site/trilha/` e crie a primeira conta.

Requer PHP 8 ou mais novo. O logotipo do topo leva para `/jogos/` (a sala de jogos).

### Atualizar
Abra `https://seu-site/trilha/atualizador.php` e clique em **Atualizar agora**. Ele baixa a versão mais recente deste repositório no GitHub e substitui os arquivos do jogo, sem substituir nada na pasta `data/` (nela só cria o que falta, como a proteção `data/.htaccess`) (contas, partidas, ranking e `config.json`) e só cria o `.htaccess` da raiz se ele ainda não existir. Nada é apagado; o registro fica em `data/atualizador.log`.

### Login com Google (opcional)
Crie `data/config.json` com `{"google_client_id": "SEU_ID.apps.googleusercontent.com"}`.

## Estrutura
- `js/engine.js`: regras e IA (JS puro, usado na página e no worker)
- `js/app.js`: interface e contas
- `api/`: PHP (sessão, CSRF, dados em arquivos JSON por usuário)
- `data/`: criado em execução; não versionado

## Rodar no computador
```bash
php -S localhost:8099
```
Abra http://localhost:8099/. A pasta de dados pode ser trocada com a variável de ambiente `TR_DATA_DIR`.

## Licença
GPL v3 (veja o arquivo LICENSE)
