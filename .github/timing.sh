set -uo pipefail
root=$PWD
out=$RUNNER_TEMP/timing
mkdir -p "$out"
i=0
measure() {
  i=$((i + 1))
  cg=/sys/fs/cgroup/timing-$i
  sudo mkdir "$cg"
  G=$cg R=$out/res bash -c 'echo $$ | sudo tee "$G/cgroup.procs" >/dev/null; s=$EPOCHREALTIME; bash -c "$1" >"$R.log" 2>&1; c=$?; e=$EPOCHREALTIME; echo "$s $e $c" >"$R"' _ "$3"
  read -r s e c <"$out/res"
  [ "$c" = 0 ] || { echo "exit $c: $3"; cat "$out/res.log"; exit 1; }
  peak=$(sudo cat "$cg/memory.peak")
  awk -v n="$1" -v r="$2" -v s="$s" -v e="$e" -v p="$peak" 'BEGIN { printf "%s\t%s\t%.0f\t%.0f\n", n, r, (e - s) * 1000, p / 1048576 }' | tee -a "$out/rows"
}
file=web/next/src/lib/utils.ts
flags="--deny-warnings --no-error-on-unmatched-pattern $file"
one() {
  case $1 in
    lint-old) measure "$1" "$2" "cd $root && bun run lint:before" ;;
    lint-new) measure "$1" "$2" "cd $root && bun run lint" ;;
    hook-old) measure "$1" "$2" "cd $root && bunx oxlint $flags" ;;
    hook-new) measure "$1" "$2" "cd $root && bunx --bun oxlint $flags" ;;
    typegen-old) measure "$1" "$2" "cd $root/web/next && bun x next typegen" ;;
    typegen-new) measure "$1" "$2" "cd $root/web/next && bun --bun x next typegen" ;;
  esac
}
uname -m; nproc; grep -m1 "model name" /proc/cpuinfo; bun --version; node --version; cat /proc/loadavg
for r in 0 1 2 3 4 5; do
  for part in lint hook typegen; do
    if [ $((r % 2)) = 0 ]; then one $part-old $r; one $part-new $r; else one $part-new $r; one $part-old $r; fi
  done
done
cat /proc/loadavg
echo "round 0 fills the caches and is left out"
for n in lint-old lint-new hook-old hook-new typegen-old typegen-new; do
  ms=$(awk -v n=$n '$1 == n && $2 > 0 { print $3 }' "$out/rows" | sort -n | sed -n 3p)
  mb=$(awk -v n=$n '$1 == n && $2 > 0 { print $4 }' "$out/rows" | sort -n | sed -n 3p)
  echo "MEDIAN $n $ms ms $mb MiB"
done
echo "one annotation is expected, on packages/env/src/index.ts, from the piped form alone"
printf '\ndebugger\n' >>api/hono/src/index.ts
bun run lint; echo "unpiped exit $?"
git checkout HEAD -- api/hono/src/index.ts
printf '\ndebugger\n' >>packages/env/src/index.ts
bun run lint | sed 's/^lint:oxlint *| ::/::/'; echo "piped exit $?"
git checkout HEAD -- packages/env/src/index.ts
