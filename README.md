<img src="public/logo.svg" width="96" alt="blunder logo: two question marks with chess pawns for dots, one of them knocked over">

# blunder

you lost the game. blunder shows you which move did it, why, and what you could've played instead.

it grabs your games from chess.com, runs every move through stockfish and explains your mistakes like a normal person would. i'm a beginner myself, so no fancy chess talk.

heads up: the app itself is in portuguese for now.

![analysis screen with the board, the advantage chart and a comment about the move](docs/analise.png)

## what it does

- **goes through every move**, with a comment, a tip and up to three better options drawn on the board
- **shows who was winning and when**, so you can see exactly where it all went wrong
- **has a coach to play against**, as weak or strong as you want. if you mess up badly it stops, explains and lets you take the move back
- **turns your own mistakes into puzzles**, so you can stop making the same ones (in theory)

you can also pick up any position from a game and keep playing it against the coach, or paste a pgn if the game isn't from chess.com.

## running it

you need node 24.

```bash
git clone https://github.com/arthvr9/blunder.git
cd blunder
npm install
npm run build
npm start
```

open http://127.0.0.1:3001 and type your chess.com username. no password or anything, games there are public.

wanna mess with the code? `npm run dev` runs on http://127.0.0.1:5173 and `npm test` runs the tests.

## how it works

stockfish runs in your browser, so your computer does the heavy lifting. the server is tiny, it just serves the page and talks to the chess.com api. your analyses are saved in the browser: no account, no database. clear the site data and they're gone though.

the explanations are plain hand-written rules on top of what the engine says, no ai chatbot behind them. sometimes you'll get a lazy "this makes your position worse" kind of comment. if you see one, open an issue with the position and i'll take a look.

## putting it on a server

it runs fine on a weak vps, it used under 200 mb of ram when i tested it. you need docker, caddy and a domain pointing to your server.

```bash
git clone https://github.com/arthvr9/blunder.git
cd blunder
echo "CHESSCOM_CONTACT=your_username" > .env
docker compose up -d --build
```

chess.com wants a contact from whoever uses their api, that's what `CHESSCOM_CONTACT` is for (your username there or an email).

the container only listens on `127.0.0.1:3001`, caddy is what faces the internet and handles https. there's a [Caddyfile](Caddyfile) ready to go, just swap the domain. searches are limited to 60 per minute per visitor, so nobody gets to hammer chess.com through your server.

to update: `git pull && docker compose up -d --build`

### auto deploy

every push to `main` runs the tests and, if they pass, github tells my vps to update itself. if the new version doesn't come up healthy, it goes back to the previous one. pull requests only run the tests, they never touch the server.

if you want that on your fork: change the repo and domain in [ci.yml](.github/workflows/ci.yml), put [deploy.sh](scripts/deploy.sh) on your server as `/usr/local/bin/blunder-deploy`, lock an ssh key to it in `authorized_keys` (`restrict,command="/usr/local/bin/blunder-deploy" ssh-ed25519 ...`) and save `DEPLOY_KEY` and `DEPLOY_KNOWN_HOSTS` as secrets in an environment called `production`.

## credits

[stockfish](https://stockfishchess.org) through [stockfish.js](https://github.com/nmrugg/stockfish.js), [chess.js](https://github.com/jhlywa/chess.js) and [react-chessboard](https://github.com/Clariity/react-chessboard). sounds are from [100 cc0 sfx](https://opengameart.org/content/100-cc0-sfx) by rubberduck.

not affiliated with chess.com in any way. licensed under [gpl-3.0](LICENSE).

the boring stuff: [terms](docs/termos.md#terms-of-service) and [privacy](docs/privacidade.md#privacy-policy).
