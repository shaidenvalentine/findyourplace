"""Print a blinded seven-place ballot for a closed test, using only place IDs."""

import argparse
import json
import random
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("place_ids", nargs=5, help="Five recommended IDs, in rank order")
    parser.add_argument("--case", required=True, help="Anonymous case code fixed before ranking")
    args = parser.parse_args()
    dataset = Path(__file__).resolve().parents[2] / "src/data/locations.json"
    places = {row["id"]: row for row in json.loads(dataset.read_text())}
    top = args.place_ids
    if len(set(top)) != 5 or any(place not in places for place in top):
        parser.error("Expected five distinct IDs from the candidate dataset")
    controls = sorted(set(places).difference(top))
    rng = random.Random(args.case)
    ballot = top + rng.sample(controls, 2)
    rng.shuffle(ballot)
    print("For each place, choose: seriously consider / rule out / need more information.")
    print("Give one reason for each choice.\n")
    for number, place_id in enumerate(ballot, 1):
        place = places[place_id]
        print(f"{number}. {place['name']} ({place['country']})\n   Choice: __________   Why: __________\n")


if __name__ == "__main__":
    main()
