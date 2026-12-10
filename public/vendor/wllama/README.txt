wllama 4.0.0 (MIT, https://github.com/ngxson/wllama): llama.cpp compiled to WebAssembly, so a small language model runs on the
learner's own phone with no server and no GPU. index.js is esm/index.min.js and wllama.wasm is esm/wasm/wllama.wasm from the
npm package @wllama/wllama@4.0.0. Used by public/js/pocket/engine.js ("Pocket Simrah"). The model itself is not here: the
administrator downloads it to the data folder (Administration -> Simrah Work -> Pocket Simrah), and the app serves it.
