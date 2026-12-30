set -eu
node trial/run.mjs "$1" "$2" "$3" "$4"
python3 trial/score.py "$2" "$3" "$4" >"$3.scores"
python3 trial/report.py "$3" "$4" >"$3.log"
