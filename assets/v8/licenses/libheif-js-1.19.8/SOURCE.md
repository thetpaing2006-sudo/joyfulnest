# Joyfulnest HEIC Decoder

Package: libheif-js 1.19.8
License: LGPL-3.0
Distributed artifact: assets/js/v8/v726-libheif-bundle.js

SHA-256:
793b36c913689784b2bfba60456fd87c14ed49e2d13f3b4d2611baaf05148f81

The distributed decoder is byte-identical to the original
npm package libheif-wasm/libheif-bundle.js.

## Upstream source revisions

libheif-js:
https://github.com/catdad-experiments/libheif-js/tree/fe8e9c29440b839910be9dc32e8d2b826c8217ca

libheif-emscripten:
https://github.com/catdad-experiments/libheif-emscripten/tree/a6c4a1b450f1dab0d68887a57b5ac3d69e618436

libheif:
https://github.com/strukturag/libheif/tree/5e9deb19fe6b3768af0bb8e9e5e8438b15171bf3

Emscripten version: 3.1.61

## Integration

Joyfulnest loads the decoder separately when native HEIC
decoding is unavailable. The upstream decoder is unmodified.

Original license notices are preserved alongside this file.

## Source archive

joyfulnest-heic-source-1.19.8.tar.gz

SHA-256:
924650bfa0755471ffdae8791810dc302dd751813a4213eb2142b788983524bb

Includes:
- libheif-js wrapper source
- libheif-emscripten build source
- libheif native source
- libde265 1.0.15 source archive

## Build reference

Use Ubuntu 22.04 and Emscripten 3.1.61.

The original build workflow is included at:
libheif-emscripten-1.19.8/.github/workflows/emscripten.yml

Follow the upstream installation and preparation scripts.
The WASM build uses USE_WASM=1 and USE_UNSAFE_EVAL=0.
The original npm packaging scripts are included in
libheif-js-1.19.8/scripts/.

## Decoder replacement

The decoder is loaded as a separate JavaScript resource.

A compatible rebuilt decoder can replace:
assets/js/v8/v726-libheif-bundle.js

The replacement must expose the libheif.HeifDecoder API.
The decoder is not embedded into Joyfulnest application code.
