#!/bin/bash
# Reuse the installer's ownership checks. This operation needs no Node runtime.
set -euo pipefail
exec /bin/bash "$(dirname "$0")/macos-install.sh" --uninstall
