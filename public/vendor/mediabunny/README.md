# Mediabunny in Simrah
- `mediabunny.min.mjs`: Mediabunny 1.66.8 (Mozilla Public License 2.0, LICENSE.txt), unchanged. Source: https://github.com/Vanilagy/mediabunny
- `aac.min.mjs`: @mediabunny/aac-encoder (Mozilla Public License 2.0). It holds a build of FFmpeg's AAC encoder (LGPL 2.1, FFMPEG-LGPL.txt). The only change: `from"mediabunny"` became `from"./mediabunny.min.mjs"`. Used only on phones that can't write AAC sound by themselves. Source and build steps: https://github.com/Vanilagy/mediabunny/tree/main/packages/aac-encoder
