# Blunder

Você perdeu a partida. O Blunder mostra em que lance, por quê, e o que dava para ter jogado.

Ele busca suas partidas no chess.com, analisa cada lance com o Stockfish e explica os erros em português, sem supor que você já fala xadrezês.

![Tela de análise com tabuleiro, gráfico de vantagem e comentário do lance](docs/analise.png)

## O que tem aqui

- **Análise lance a lance**, com comentário, dica e até três alternativas desenhadas no tabuleiro.
- **Gráfico de vantagem**, para ver quem estava melhor e em que momento a partida virou.
- **Coach**, um adversário de força ajustável. Se você erra feio, ele para, explica e deixa voltar o lance.
- **Treino** com os seus próprios erros, transformados em exercícios.

A partir de qualquer posição analisada dá para continuar jogando contra o coach. Também dá para colar um PGN, se a partida não for do chess.com.

## Rodando

Precisa do Node 24.

```bash
git clone https://github.com/arthvr9/blunder.git
cd blunder
npm install
npm run build
npm start
```

Abra http://127.0.0.1:3001 e digite seu usuário do chess.com. Não pede senha: as partidas de lá são públicas.

Para mexer no código, `npm run dev` abre em http://127.0.0.1:5173 e `npm test` roda os testes.

## Como funciona

O Stockfish roda no seu navegador, então quem faz força é o seu computador. O servidor é pequeno: entrega a página e conversa com a API do chess.com. Análises e progresso ficam salvos no navegador, sem conta e sem banco de dados. Se você limpar os dados do site, eles vão junto.

As explicações são regras escritas à mão em cima da análise da engine, sem IA generativa. Às vezes sai um "piora a posição" meio vago. Se topar com um desses, abra uma issue com a posição.

## Num servidor

O app escuta só em `127.0.0.1`. Ponha um Caddy ou nginx com HTTPS na frente e, se for só para você, uma senha também.

Depois do build, o servidor precisa apenas de `dist`, `server`, `src`, `package.json` e `package-lock.json`:

```bash
npm ci --omit=dev
CHESSCOM_CONTACT=seu_usuario npm start
```

O chess.com pede um contato de quem usa a API, e é para isso que serve o `CHESSCOM_CONTACT` (usuário de lá ou e-mail). Para trocar a porta, use `PORT`.

## Créditos

[Stockfish](https://stockfishchess.org), via [stockfish.js](https://github.com/nmrugg/stockfish.js), [chess.js](https://github.com/jhlywa/chess.js) e [react-chessboard](https://github.com/Clariity/react-chessboard). Os sons vêm do pacote [100 CC0 SFX](https://opengameart.org/content/100-cc0-sfx).

Projeto independente, sem vínculo com o chess.com. Licença [GPL-3.0](LICENSE).
