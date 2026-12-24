#!/bin/sh
# Lance l'installateur (Linux, macOS). Les options sont transmises : ./install.sh --help
if ! command -v node >/dev/null 2>&1; then
	echo "Node.js 18 ou plus récent est requis : https://nodejs.org" >&2
	exit 1
fi
exec node "$(dirname "$0")/install.mjs" "$@"
