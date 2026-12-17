set -eu

# Node version managers and Homebrew install the Node-API headers in different locations.
headers=$(node -p "require('path').resolve(process.execPath,'../../include/node')")
for dir in "${NODE_INCLUDE_DIR:-}" "$headers" /opt/homebrew/include/node /usr/local/include/node; do
  if [ -n "$dir" ] && [ -f "$dir/node_api.h" ]; then
    if [ "${1:-}" = test ]; then
      clang -O2 -arch arm64 -bundle -undefined dynamic_lookup -I"$dir" \
        -framework ApplicationServices -framework AppKit tests/PanelClick.m -o native/test-click.node
    fi
    exec clang -O2 -arch arm64 -mmacosx-version-min=11.0 -bundle -undefined dynamic_lookup \
      -I"$dir" -framework ApplicationServices -framework AppKit native/keys.m -o native/keys.node
  fi
done
echo "Node headers missing. Set NODE_INCLUDE_DIR to the folder containing node_api.h." >&2
exit 1
