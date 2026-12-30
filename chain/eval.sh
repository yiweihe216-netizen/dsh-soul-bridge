set -eu
node chain/run.mjs "$1" "$2" "$3"
python3 chain/score.py "$2" "$3" >"$3.scores"
python3 chain/report.py "$3" >"$3.log"
