function directive(t) {
  return t ~ /(eslint-(disable|enable)|@ts-(expect-error|ignore|nocheck)|prettier-ignore|istanbul ignore|@vite-ignore|\/\/\/[[:space:]]*<reference|\/\/go:)/
}
{
  if (!match($0, /^[^:]*:[0-9]+:/)) next
  path = substr($0, 1, RLENGTH - 1)
  sub(/:[0-9]+$/, "", path)
  text = substr($0, RLENGTH + 1)
}
path ~ /\.(ts|tsx|js|jsx|mjs|cjs|vue|scss|css|go)$/ || path == "src/App.html" {
  if (directive(text)) next
  if (text ~ /(^|[[:space:]{(;,])\/[\/*]/) { print; next }
  if (path ~ /\.(vue|html)$/ && text ~ /<!--/) print
  next
}
path ~ /\.(sh|ya?ml)$/ || path ~ /^tests\/backend\/[^\/]+\/bin\/[^\/.]+$/ || path ~ /(^|\/)(Dockerfile|Makefile)$/ {
  if (text ~ /^#!/) next
  if (text ~ /^[[:space:]]*#[[:space:]]*shellcheck[[:space:]]/) next
  if (text ~ /^[[:space:]]*#/) print
}
