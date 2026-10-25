#!/usr/bin/env bash
# Descarga las texturas de NASA (dominio público) y las prepara para el globo.
# Requisitos: curl y ffmpeg (brew install ffmpeg). Uso: ./scripts/fetch-textures.sh
set -euo pipefail

OUT="public/textures"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

# Blue Marble Next Generation (julio 2004) y Black Marble 2016. NASA Visible Earth.
curl -fsSL -o "$TMP/day.jpg"   https://eoimages.gsfc.nasa.gov/images/imagerecords/74000/74092/world.200407.3x5400x2700.jpg
curl -fsSL -o "$TMP/night.jpg" https://eoimages.gsfc.nasa.gov/images/imagerecords/144000/144898/BlackMarble_2016_3km.jpg

# 4096x2048: el tamaño de textura máximo que WebGL2 garantiza en cualquier dispositivo.
ffmpeg -v error -y -i "$TMP/day.jpg"   -vf "scale=4096:2048:flags=lanczos" -q:v 2 "$OUT/earth-day.jpg"
ffmpeg -v error -y -i "$TMP/night.jpg" -vf "scale=4096:2048:flags=lanczos" -q:v 3 "$OUT/earth-night.jpg"

# Máscara de agua (blanco = agua) a partir del color de la foto de día: en ella el agua tiene
# rojo < 10 y verde < 18, y la tierra más oscura (selva) rojo >= 16 y verde >= 31.
# Los mapas de elevación no sirven: con 8 bits, la llanura amazónica sale a nivel del mar.
WATER="if(lt(r(X\,Y)\,10)*lt(g(X\,Y)\,18)\,255\,0)"
ffmpeg -v error -y -i "$OUT/earth-day.jpg" \
  -vf "format=rgb24,geq=r='$WATER':g='$WATER':b='$WATER',format=gray,scale=2048:1024:flags=area,gblur=sigma=0.8" \
  "$OUT/earth-water.png"

ls -lh "$OUT"
