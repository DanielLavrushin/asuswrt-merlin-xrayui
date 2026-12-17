FNR == 1 { file++ }
file == 1 && /^export enum SubmitActions/ { inenum = 1; next }
file == 1 && inenum && /^}/ { inenum = 0 }
file == 1 && inenum {
  if (match($0, /'xrayui_[a-z0-9_]+'/)) want[substr($0, RSTART + 8, RLENGTH - 9)] = 1
  next
}
file == 2 && /^service_event\)/ { inblock = 1; next }
file == 2 && inblock && /^[^[:space:]#][^)]*\)[[:space:]]*$/ { inblock = 0 }
file != 2 || !inblock { next }
{ match($0, /^ */); indent = RLENGTH }
/^ *case .* in$/ {
  depth++
  column[depth] = indent
  dispatch[depth] = /^ *case "\$[2-9]" in$/
  if (dispatch[depth] && depth > 1) {
    n = split(paths[depth - 1], parents, "|")
    for (i = 1; i <= n; i++) nested[parents[i]] = 1
  }
  next
}
/^ *esac/ { depth--; next }
depth && dispatch[depth] && indent == column[depth] && /^ *[^ ()][^()]*\)/ {
  if ($0 ~ /\*\) *;;/) next
  labels = $0
  sub(/\).*/, "", labels)
  gsub(/ /, "", labels)
  n = split(labels, words, "|")
  m = depth > 1 ? split(paths[depth - 1], parents, "|") : 1
  paths[depth] = ""
  for (i = 1; i <= m; i++) {
    for (j = 1; j <= n; j++) {
      path = (depth > 1 ? parents[i] "_" : "") words[j]
      have[path] = 1
      paths[depth] = paths[depth] (paths[depth] == "" ? "" : "|") path
    }
  }
}
END {
  for (action in want) {
    if (!(action in have) || ((action in nested) && !((action "_*") in have))) {
      spaced = action
      gsub(/_/, " ", spaced)
      printf "xrayui_%s: service_event has no handler for \"%s\" in src/backend/xrayui.sh\n", action, spaced
    }
  }
}
