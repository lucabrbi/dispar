#!/bin/zsh
# film.sh <shot> <frames> [first] [last]   needs HBM (Blender Studio human base meshes, CC0) and CAP (test/capture.mjs output)
LEN=$2 "${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}" -b --python-exit-code 1 -P "${0:h}/cine.py" -- $1 film ${3:-0} ${4:-$2} 2>&1 | grep -E '^FRAME|Error'
