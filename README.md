<img src="public/logo.svg" width="96" alt="blunder logo: two question marks with chess pawns for dots, one of them knocked over">

# blunder

you lost the game. blunder shows you which move did it, why, and what you could've played instead.

it grabs your games from chess.com, runs every move through stockfish and explains your mistakes like a normal person would. i'm a beginner myself, so no fancy chess talk.

it's live at [blunder.lat](https://blunder.lat), in english and portuguese.

![morphy's opera game open in blunder, with a brilliant rook sacrifice on the board, the comment, the move list and the advantage chart](docs/analise.png)

## what it does

- **goes through every move**, with a comment, a tip and up to three better options drawn on the board
- **answers your "what if"**: move any piece during the analysis and stockfish replies right there
- **tells you what kind of move it was**, from brilliant and tricky to missed win and blunder. brilliants are rare on purpose, you gotta earn them
- **shows who was winning and when**, so you can see exactly where it all went wrong
- **guesses the rating you played at** in that one game. it's a guess, one game says very little, so it comes with a range
- **keeps track of how you're doing**: rating and accuracy over time, the mistakes you keep repeating and how each opening goes for you
- **has a coach to play against**, as weak or strong as you want, with or without a clock. if you mess up badly it stops, explains and lets you take the move back. it can also drill an opening with you
- **turns your own mistakes into puzzles**, so you can stop making the same ones (in theory)
- **shares a move** as an image or a link. the whole game fits in the link, so nothing gets uploaded
- **lets you draw arrows on the board**, right click and drag to plan your next moves. left click clears them
- **looks however you want**, with six piece sets (one of them is kittens), four themes and a box for your own css
- **exports the game as pgn**, with the marks, evals and comments, so you can open it on lichess or wherever
- **installs on your phone** and works offline, except for grabbing new games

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

the explanations are plain hand-written rules on top of what the engine says, no ai chatbot behind them. sometimes they miss the point. if you see a comment that makes no sense, open an issue with the position and i'll take a look.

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

[stockfish](https://stockfishchess.org) through [stockfish.js](https://github.com/nmrugg/stockfish.js) and [chess.js](https://github.com/jhlywa/chess.js). pieces are [mpchess](https://github.com/chupinmaxime) by maxime chupin (gpl), the kittens were made for blunder and the other sets are credited [here](public/pecas/LEIA-ME.md). fonts are [besley](https://github.com/indestructible-type/Besley) and [rosario](https://github.com/Omnibus-Type/Rosario) (ofl). sounds are from [100 cc0 sfx](https://opengameart.org/content/100-cc0-sfx) by rubberduck and opening names from [lichess](https://github.com/lichess-org/chess-openings) (cc0).

not affiliated with chess.com in any way. licensed under [gpl-3.0](LICENSE).

the boring stuff: [terms](docs/termos.md#terms-of-service) and [privacy](docs/privacidade.md#privacy-policy).
