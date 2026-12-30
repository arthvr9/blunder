# Política de privacidade do Blunder

Última atualização: 30 de dezembro de 2026. [English version below.](#privacy-policy)

O Blunder não tem cadastro, anúncios, cookies nem rastreamento. O responsável pelo serviço é [arthvr9](https://github.com/arthvr9).

## O que fica no seu navegador

- o usuário do chess.com que você digitou e suas preferências
- as partidas que você abriu ou analisou, incluindo nome e rating dos adversários, que são públicos no chess.com
- as análises e o progresso no treino
- a partida em andamento contra o coach
- uma cópia do site, para ele abrir sem internet

Nada disso é enviado para nós. A análise roda no seu próprio computador. PGN colado e partidas contra o coach também não saem do navegador. Se você colar um CSS próprio em Aparência, ele pode carregar imagens ou fontes de outros sites, e esses sites recebem seu endereço IP.

Para apagar tudo, limpe os dados do site nas configurações do navegador.

## Quando você compartilha um lance

A imagem é montada no seu navegador. O link leva a partida inteira dentro dele: lances, nomes e ratings dos jogadores, data, resultado e o endereço dela no chess.com. Essa parte fica depois do `#` e não chega ao nosso servidor, mas quem receber o link vê tudo isso.

## O que passa pelo servidor

Quando você busca partidas, o servidor recebe **o nome de usuário e o mês** e os repassa ao chess.com, usando a API pública. Isso serve apenas para trazer as partidas que você pediu. O chess.com não recebe seu endereço IP por essa consulta, e trata os dados conforme a [política dele](https://www.chess.com/legal/privacy).

A resposta fica temporariamente na memória do servidor, para não repetir consultas. Ela some quando é substituída ou quando o servidor reinicia. Não existe banco de dados.

O programa não registra quem acessou nem o que foi buscado. A infraestrutura de hospedagem pode manter registros técnicos, como endereço IP e horário, por segurança.

Não vendemos dados nem os usamos para publicidade.

## Login com o chess.com

Hoje não existe, e o Blunder nunca pede sua senha. Se o login for adicionado, ele acontecerá no site do chess.com, com a sua autorização, e esta política será atualizada antes.

## Seus direitos

Pela LGPD, você pode pedir confirmação, acesso, correção ou exclusão dos seus dados. Como quase tudo está no seu navegador, você mesmo controla a maior parte. Para o resto, fale com a gente [por uma issue](https://github.com/arthvr9/blunder/issues). As issues são públicas, então não coloque dados pessoais nelas.

## Cópias e mudanças

Esta política vale só para o serviço mantido por arthvr9. Quem hospeda uma cópia responde pelos dados dela.

Se algo mudar, a data no topo muda também, e o histórico fica público no repositório.

---

# Privacy policy

Last updated: December 30, 2026.

Blunder has no sign-up, ads, cookies or tracking. The service is run by [arthvr9](https://github.com/arthvr9).

## What stays in your browser

- the chess.com username you typed and your preferences
- the games you opened or analyzed, including opponents' names and ratings, which are public on chess.com
- your analyses and practice progress
- your unfinished game against the coach
- a copy of the site, so it opens offline

None of this is sent to us. The analysis runs on your own computer. Pasted PGNs and games against the coach don't leave your browser either. If you paste your own CSS in Appearance, it may load images or fonts from other sites, and those sites get your IP address.

To delete everything, clear the site data in your browser settings.

## When you share a move

The image is made in your browser. The link carries the whole game inside it: moves, player names and ratings, date, result and its chess.com address. That part comes after the `#` and never reaches our server, but anyone who gets the link can see all of it.

## What goes through the server

When you look up games, the server receives **the username and the month** and passes them to chess.com through its public API. This is only used to fetch the games you asked for. Chess.com does not receive your IP address through this request, and handles data under [its own policy](https://www.chess.com/legal/privacy).

The response is kept temporarily in server memory to avoid repeating requests. It is gone when it gets replaced or when the server restarts. There is no database.

The program does not log who visited or what was searched. The hosting infrastructure may keep technical logs, such as IP address and time, for security.

We don't sell data or use it for advertising.

## Chess.com login

It doesn't exist today, and Blunder never asks for your password. If login is added, it will happen on chess.com's website, with your authorization, and this policy will be updated first.

## Your rights

Under Brazilian data protection law (LGPD), you can request confirmation, access, correction or deletion of your data. Since almost everything is in your browser, you control most of it yourself. For anything else, reach us [through an issue](https://github.com/arthvr9/blunder/issues). Issues are public, so please don't include personal data.

## Copies and changes

This policy covers only the service run by arthvr9. Anyone hosting a copy is responsible for its data.

If something changes, the date at the top changes too, and the history stays public in the repository.
