#!/bin/sh
# Lance la désinstallation (Linux, macOS). Les options sont transmises : ./uninstall.sh --help
if ! command -v node >/dev/null 2>&1; then
	echo "Node.js 18 ou plus récent est requis : https://nodejs.org" >&2
	exit 1
fi
exec node "$(dirname "$0")/uninstall.mjs" "$@"
