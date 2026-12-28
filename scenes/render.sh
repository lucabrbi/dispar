#!/bin/zsh
# render.sh <scene> [final]     for example: render.sh s1_sliced final
# HBM must point at human_base_meshes_bundle.blend from Blender Studio (CC0): https://www.blender.org/download/demo-files/#assets
"${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}" -b --python-exit-code 1 -P "${0:h}/$1.py" -- $2
