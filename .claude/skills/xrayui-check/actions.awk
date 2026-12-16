FNR == 1 { file++ }
file == 1 && /^export enum SubmitActions/ { inenum = 1; next }
file == 1 && inenum && /^}/ { inenum = 0 }
file == 1 && inenum {
  if (match($0, /'xrayui_[a-z0-9_]+'/)) {
    value = substr($0, RSTART + 1, RLENGTH - 2)
    verb = substr(value, 8)
    sub(/_.*/, "", verb)
    want[value] = verb
  }
  next
}
file == 2 && /^service_event\)/ { inblock = 1; next }
file == 2 && inblock && /^[^[:space:]#][^)]*\)[[:space:]]*$/ { inblock = 0 }
file == 2 && inblock && /^    [^[:space:](][^)]*\)/ {
  labels = $0
  sub(/\).*/, "", labels)
  gsub(/[[:space:]]/, "", labels)
  n = split(labels, parts, "|")
  for (i = 1; i <= n; i++) have[parts[i]] = 1
}
END {
  for (value in want) {
    if (!(want[value] in have)) {
      printf "%s: service_event has no \"%s)\" branch in src/backend/xrayui.sh\n", value, want[value]
    }
  }
}
