#!/usr/bin/env bash
set -euo pipefail
archive=/home/ubuntu/avl-network/.deploy/avl-network-1.9.31-realtime-1.4.4-images.tar.gz
image_tar=/home/ubuntu/avl-network/.deploy/avl-network-1.9.31-realtime-1.4.4-images.tar
[[ "$(readlink -f "$archive")" == "$archive" ]]
[[ "$(readlink -f "$image_tar")" == "$image_tar" ]]
ls -lh "$archive" "$image_tar"
rm -f -- "$archive" "$image_tar"
df -h /home/ubuntu | tail -n 1
