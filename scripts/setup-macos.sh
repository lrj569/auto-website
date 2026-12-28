#!/bin/bash
# Bootstrap with system tools only. Run before cloning on a new Mac.
set -euo pipefail
[[ "$(/usr/bin/uname -s)" == Darwin ]] || { echo "macOS only" >&2; exit 1; }
export PATH="${PATH:-}:/usr/bin:/bin:/usr/sbin:/sbin"
if [[ "${1:-}" == --print-prefix ]]; then
  exec 3>&1 1>&2
fi

if ! /usr/bin/xcode-select -p >/dev/null 2>&1; then
  /usr/bin/xcode-select --install || true
  echo '请在系统弹窗完成 Command Line Tools 安装，再次运行本脚本。' >&2
  exit 1
fi

brew_bin=$(command -v brew || true)
if [[ -z "$brew_bin" ]]; then
  brew_bin=/opt/homebrew/bin/brew
  [[ "$(/usr/bin/uname -m)" == arm64 ]] || brew_bin=/usr/local/bin/brew
  if [[ ! -x "$brew_bin" ]]; then
    installer=$(/usr/bin/curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)
    /bin/bash -c "$installer"
  fi
fi

prefix=$("$brew_bin" --prefix)
export PATH="$prefix/bin:$prefix/sbin:$PATH"
case "${SHELL:-/bin/zsh}" in
  */zsh) profile="${ZDOTDIR:-$HOME}/.zprofile" ;;
  */bash)
    profile="$HOME/.bash_profile"
    if [[ ! -e "$profile" ]]; then
      if [[ -f "$HOME/.bash_login" ]]; then profile="$HOME/.bash_login"
      elif [[ -f "$HOME/.profile" ]]; then profile="$HOME/.profile"
      fi
    fi ;;
  *) echo '请使用 zsh 或 bash 登录 Shell。' >&2; exit 1 ;;
esac

# Use an absolute brew path so a login shell can start with only the system PATH.
printf -v init 'eval "$(%q shellenv)"' "$brew_bin"
if ! /usr/bin/grep -Fxq "$init" "$profile" 2>/dev/null; then
  printf '\n%s\n' "$init" >> "$profile"
fi
echo "Homebrew: $prefix | PATH: $profile"

node_ready() {
  command -v node >/dev/null && npm --version >/dev/null &&
    node -e 'const [major,minor]=process.versions.node.split(".").map(Number);process.exit(major>22||major===22&&minor>=12?0:1)'
}
if ! node_ready; then
  if "$brew_bin" list --versions node >/dev/null 2>&1; then
    "$brew_bin" upgrade node
  else
    "$brew_bin" install node
  fi
fi
if [[ "$(command -v git || true)" == /usr/bin/git ]] || ! git --version >/dev/null 2>&1; then
  "$brew_bin" install git
fi
node_ready || { echo '需要 Node.js 22.12+ 和 npm，请检查 PATH。' >&2; exit 1; }
node --version
npm --version
git --version
if [[ "${1:-}" == --print-prefix ]]; then
  printf '%s\n' "$prefix" >&3
fi
