function hit(kind, why) {
  print kind "\t" why "\t" $0
}
function cmd(re) {
  return text ~ ("(^[[:space:]]*|[;&|(`!][[:space:]]*|(^|[[:space:]])(then|do|else|elif|if|while|until)[[:space:]]+)" re)
}
{
  if (!match($0, /^[^:]*:[0-9]+:/)) next
  path = substr($0, 1, RLENGTH - 1)
  sub(/:[0-9]+$/, "", path)
  text = substr($0, RLENGTH + 1)
}
path !~ /^src\/backend\/.+\.sh$/ && path != "tools/adsblock/adsblock.sh" { next }
text ~ /^[[:space:]]*#/ { next }
awkish = (text ~ /(^|[^A-Za-z_])awk([[:space:]]|$)|(BEGIN|END)[[:space:]]*\{/)
text ~ /(^|[[:space:];&|(])\[\[[[:space:]]/ { hit("FAIL", "[[ is a bashism: use [ ]") }
text ~ /(^|[[:space:];])function[[:space:]]+[A-Za-z_][A-Za-z0-9_]*[[:space:]]*(\(\))?[[:space:]]*\{/ { hit("FAIL", "the function keyword is a bashism: name() {") }
text ~ /<<</ { hit("FAIL", "here-strings are a bashism: pipe printf into the command") }
text ~ /<\(/ { hit("FAIL", "process substitution is a bashism: use a temp file under $ADDON_TMP_DIR") }
text ~ /(^|[[:space:]=(])\$'/ { hit("FAIL", "$'...' quoting is a bashism: use printf") }
text ~ /&>[^&]|\|&[[:space:]]/ { hit("FAIL", "&> and |& are bashisms: use >file 2>&1") }
cmd("source[[:space:]]") { hit("FAIL", "source is a bashism: use .") }
text ~ /\$\{[A-Za-z_][A-Za-z0-9_]*:([0-9]|[[:space:]]+-)/ { hit("FAIL", "${var:offset} is a bashism") }
text ~ /\$\{[A-Za-z_][A-Za-z0-9_]*(\/|\^|,)/ { hit("FAIL", "${var/a/b} and case modifiers are bashisms: use sed, or tr 'a-z' 'A-Z'") }
cmd("(declare|typeset|readarray|mapfile|shopt|let)[[:space:]]") { hit("FAIL", "bash builtin") }
text ~ /(^|[[:space:];])[A-Za-z_][A-Za-z0-9_]*=\(/ { hit("FAIL", "arrays are a bashism: use a newline-separated list") }
!awkish && cmd("[A-Za-z_][A-Za-z0-9_]*\\+=") { hit("FAIL", "+= is a bashism: x=\"$x...\"") }
text ~ /(^|[[:space:];]|&&|\|\|)\(\([[:space:]]*[A-Za-z_][A-Za-z0-9_]*[[:space:]]*(\+\+|--|[-+*\/%]?=|[<>]|!=)/ { hit("FAIL", "(( )) is a bashism: use $(( )) or [ ]") }
text ~ /\[[[:space:]][^]()']*[[:space:]]==[[:space:]]/ { hit("FAIL", "== inside [ ] is not POSIX: use =") }
cmd("echo[[:space:]]+-[enE]+[[:space:]]") { hit("FAIL", "echo -e and -n are not portable: use printf") }
cmd("command[[:space:]]+-[vV]") { hit("FAIL", "the router's sh has no command builtin: use which foo >/dev/null 2>&1") }
cmd("find[[:space:]]") && text ~ /[[:space:]]-(maxdepth|mindepth|type|mmin|size|printf|delete|regex|empty|newer|path)([[:space:]]|$)/ { hit("FAIL", "firmware find knows only -name -iname -mtime -print -print0 -exec ! -a -o -L -H -follow") }
cmd("base64([[:space:]]|$)") && text !~ /which[[:space:]]+base64/ { hit("FAIL", "the firmware has no base64 applet: use b64_decode from _helper.sh") }
cmd("tr[[:space:]].*\\[:[a-z]+:\\]") { hit("FAIL", "BusyBox tr has no character classes: tr 'A-Z' 'a-z'") }
cmd("flock[[:space:]].*-w") { hit("FAIL", "BusyBox flock has no -w: retry flock -n with sleep") }
cmd("(timeout[[:space:]]+-?[0-9]|setsid[[:space:]])") { hit("FAIL", "the router's BusyBox has no timeout or setsid") }
text ~ /grep[[:space:]]+(-[[:alnum:]]*P|--perl)/ { hit("FAIL", "grep -P is GNU only") }
text ~ /(^|[^A-Za-z0-9_.$])(test|capture|scan|splits)\(/ { hit("FAIL", "jq regex builtin: the add-on's Entware jq has no regex, use split/contains/startswith/ltrimstr") }
text ~ /(^|[^A-Za-z0-9_.$])(g?sub|match)\([^)]*;/ { hit("FAIL", "jq regex builtin: the add-on's Entware jq has no regex, use split/contains/startswith/ltrimstr") }
text ~ /\\[sdSDw]/ { hit("NOTE", "\\s, \\d and \\w are not POSIX regex: use [[:space:]], [0-9], [A-Za-z0-9_]") }
!awkish && text ~ /(^|[^A-Za-z0-9_-])(trim|ltrim|rtrim|pick|toarray|abs|have_decnum)([^A-Za-z0-9_(-]|$)/ && text !~ /^[[:space:]]*(log_|printf|echo)/ { hit("NOTE", "if this is jq: the firmware jq lacks builtins newer than 1.6, keep to ones both builds have") }
cmd("(:|exec|eval)[[:space:]]+[^|;]*[0-9]*>[^&]") { hit("NOTE", "a failed redirection on a special builtin ends the whole script on BusyBox: probe the path with touch first") }
