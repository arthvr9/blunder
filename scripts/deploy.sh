#!/usr/bin/env bash
# Atualiza o Blunder na VPS. Instalado em /usr/local/bin/blunder-deploy e preso à chave do
# GitHub Actions no authorized_keys (command=...): com ela só dá para rodar isto.
# O argumento, em SSH_ORIGINAL_COMMAND, é o commit que passou nos testes.
set -euo pipefail

sha=${SSH_ORIGINAL_COMMAND:-}
[[ $sha =~ ^[0-9a-f]{40}$ ]] || { echo 'Informe o commit completo.' >&2; exit 2; }

exec 9>/run/lock/blunder-deploy.lock
flock 9
cd /root/blunder

git fetch -q origin main
git merge-base --is-ancestor "$sha" origin/main || { echo 'Esse commit não está na main.' >&2; exit 2; }
git merge -q --ff-only "$sha" # falha, sem apagar nada, se alguém editou arquivos aqui
if [[ $(git rev-parse HEAD) != "$sha" ]]; then
  echo 'A VPS já tem uma versão mais nova.'
  exit 0
fi

docker tag blunder-app:latest blunder-app:anterior 2>/dev/null || true
docker compose build --quiet # se quebrar aqui, a versão no ar nem é tocada

if ! docker compose up -d --wait --wait-timeout 90; then
  docker compose logs --tail 30 app >&2
  echo 'A versão nova não ficou de pé. Voltando para a anterior.' >&2
  docker tag blunder-app:anterior blunder-app:latest
  docker compose up -d --wait --wait-timeout 90
  exit 1
fi

# Só imagens do Blunder: a VPS pode ter outros projetos.
docker image prune -f --filter label=com.docker.compose.project=blunder >/dev/null
docker builder prune -f --filter until=168h >/dev/null # cache, só deixa o próximo build mais lento
echo "No ar: ${sha:0:7}"
