"""Build BETLAB's private training archives from the Euro CSV files."""

import csv
import json
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

ROOT = Path(__file__).resolve().parent
PRIVATE = ROOT / "backend/storage/app/private"
PUBLIC = ROOT / "web/public/history/competitions.json"
SEASONS = {"2012": 31, "2016": 51, "2020": 51, "2024": 51}
KNOCKOUT = {
    "Round of 16": (14, "Huitièmes de finale"),
    "Quarter-finals": (15, "Quarts de finale"),
    "Semi-finals": (16, "Demi-finales"),
    "Final": (17, "Finale"),
}


def rows(folder, name):
    with (folder / (name + ".csv")).open(encoding="utf-8-sig", newline="") as file:
        yield from csv.DictReader(file)


def selection(quote):
    value = quote["selection"]
    match quote["market"]:
        case "1X2" | "double_chance":
            return value
        case "total_goals":
            return value.upper() + "_" + quote["line"]
        case "BTTS":
            return {"yes": "BTTS", "no": "NO_BTTS"}[value]
        case "draw_no_bet":
            return "DNB_" + value.upper()
        case _:
            raise ValueError(quote["market"])


def identifier(key):
    return str(uuid5(NAMESPACE_URL, "betlab:training:Euro:" + key))


def build(year):
    folder = ROOT / "BETLAB_HISTORICAL_DATA/Euro" / year
    teams = {t["team_id"]: t["team_name"] for t in rows(folder, "teams")}
    rounds = {r["round_id"]: r for r in rows(folder, "rounds")}
    games = {}
    for m in rows(folder, "matches"):
        stage = rounds[m["round_id"]]
        if stage["stage"] == "Group stage":
            day = int(stage["round_number"])
            label = f"Groupes · J{day} · Groupe {stage['group_name']}"
        else:
            day, label = KNOCKOUT[stage["stage"]]
        games[m["match_id"]] = {
            "fixture": {
                "uuid": identifier(m["match_id"]),
                "day": day,
                "round_label": label,
                "kickoff_at": m["match_date"] + " " + m["kickoff_time_utc"],
                "home": teams[m["home_team_id"]],
                "away": teams[m["away_team_id"]],
                "data_origin": "training",
                "season": year,
                "odds": [],
            },
            "score": [int(m["fulltime_home_score"]), int(m["fulltime_away_score"])],
        }
    for q in rows(folder, "odds"):
        games[q["match_id"]]["fixture"]["odds"].append({
            "uuid": identifier(q["odds_id"]),
            "provider": q["bookmaker"],
            "selection": selection(q),
            "odds": q["odds_value"],
        })
    if len(games) != SEASONS[year]:
        raise ValueError(f"Incomplete season {year}")
    return sorted(games.values(), key=lambda g: g["fixture"]["kickoff_at"])


def main():
    archives = {year: build(year) for year in SEASONS}
    (PRIVATE / "training").mkdir(parents=True, exist_ok=True)
    for year, games in archives.items():
        path = PRIVATE / "training" / f"Euro_{year}.json"
        path.write_text(json.dumps(games, ensure_ascii=False), encoding="utf-8")
    for path in (PUBLIC, PRIVATE / "competitions.json"):
        catalog = json.loads((path if path.exists() else PUBLIC).read_text(encoding="utf-8"))
        next(c for c in catalog if c["id"] == "Euro")["seasons"] = list(SEASONS)
        path.write_text(json.dumps(catalog, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
