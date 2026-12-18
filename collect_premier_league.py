"""Importer et vérifier les archives de championnats de BETLAB."""
import csv
import hashlib
import json
import math
import io
import os
import sys
import uuid
import tempfile
from collections import Counter, defaultdict
from datetime import date
from decimal import Decimal
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

base = Path(__file__).resolve().parent
root = base / "BETLAB_HISTORICAL_DATA"
source = Path(sys.argv[1])
leagues={"La_Liga":"ESP_L1", "Ligue_1":"FRA_L1", "Serie_A":"ITA_A", "Bundesliga":"DEU_BL1"}
international={"CAN":"CAN","World_Cup":"WC"}
cups={"Champions_League":"UEFA_CL","Europa_League":"UEFA_EL",**international}
leagues.update(cups)
with_outcomes=("Ligue_1","Serie_A","Bundesliga")
competitions = "Premier_League Ligue_1 Bundesliga Serie_A La_Liga Champions_League Europa_League CAN Copa_Libertadores World_Cup Euro AFRICAN_LEAGUES".split()
keys = dict(competitions="competition_id", seasons="season_id", teams="team_id",
            rounds="round_id", matches="match_id", odds="odds_id",
            statistics="match_id statistic_name", odds_aggregates="match_id market selection home_or_total_line provider odds_type",
            match_sources="match_id", football_data_details="match_id", source_manifest="url",
            matches_without_odds="match_id", matches_without_results="match_id",
            missing_data="field unit", collection_report="competition season")
names = [k+".csv" for k in keys] + ["collection_report.md","mysql_check.txt","import_mysql8.sql"]

def check(ok, msg):
    if not ok:
        raise ValueError(msg)

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def read(raw):
    reader = csv.DictReader(io.StringIO(raw.decode("utf-8-sig"), newline=""), strict=True)
    rows = list(reader)
    check(all(None not in r and None not in r.values() for r in rows), "Ligne CSV invalide")
    return reader.fieldnames, rows

def index(name, rows):
    fields = keys[name].split()
    out = {tuple(r[f] for f in fields):r for r in rows}
    check(len(out)==len(rows), "Doublon dans "+name)
    return out

def merge(name, old, new):
    if old == new:
        return old
    fields, rows = read(old)
    header, extra = read(new)
    check(fields == header, "Colonnes incompatibles dans "+name)
    known = index(name, rows)
    for key, row in index(name,extra).items():
        if key not in known:
            rows.append(row)
            continue
        for col, value in row.items():
            if value and not known[key][col]:
                known[key][col] = value
            elif value and value != known[key][col]:
                check(col in ('collected_at','downloaded_utc'), f"Conflit {name} {key} {col}")
    buf=io.StringIO(newline="")
    writer=csv.DictWriter(buf, fieldnames=fields)
    writer.writeheader()
    writer.writerows(rows)
    return buf.getvalue().encode("utf-8")

def save(path, raw):
    if path.exists() and path.read_bytes()==raw:
        return
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        f.write(raw)
    os.replace(f.name,path)
    check(path.read_bytes()==raw, str(path))

def validate(data, season, competition_id="ENG_PL"):
    year=int(season[:4])
    tables={k:read(data[k+".csv"])[1] for k in keys}
    for k,rows in tables.items():
        index(k,rows)
    sid=f"{competition_id}_{year}"
    s,=tables["seasons"]
    c,=tables["competitions"]
    check(c["competition_id"]==s["competition_id"]==competition_id and s["season_id"]==sid and s["season_name"]==season,"Saison")
    teams={r["team_id"] for r in tables["teams"]}
    rounds={r["round_id"] for r in tables["rounds"] if r["season_id"]==sid}
    french = competition_id == "FRA_L1"
    italian = competition_id == "ITA_A"
    german = competition_id == "DEU_BL1"
    size = 18 if german or (french and year >= 2023) else 20
    playoffs = {r["round_id"] for r in tables["rounds"] if r["stage"]=="Relegation play-off"}
    check(len(playoffs)==int(italian and year==2022),"Barrage inattendu")
    round_ids = {int(r["round_number"]):r["round_id"] for r in tables["rounds"] if r["round_id"] not in playoffs}
    check(len(teams)==size and len(rounds)==len(tables["rounds"])==2*(size-1)+len(playoffs)
          and set(round_ids)==set(range(1,2*size-1)), "Équipes ou journées")
    matches=tables["matches"]
    ids={r["match_id"] for r in matches}
    excluded=set()
    unplayed=[]
    missing_stats=[]
    if german:
        extra=read(data["openligadb.csv"])[1]
        check(len(extra)==len(ids) and {r["match_id"] for r in extra}==ids,"Identifiants OpenLigaDB")
        ties=read(data["relegation_playoffs.csv"])[1]
        check(len(ties)==2 and {r["leg"] for r in ties}=={"1","2"} and
              all(r["season"]==season and r["match_id"] not in ids for r in ties),"Barrages de Bundesliga")
    if french or italian or german:
        outcomes=read(data["outcomes.csv"])[1]
        by_id={r["match_id"]:r for r in outcomes}
        check(set(by_id)==ids and len(outcomes)==len(ids),"Issues officielles")
        for match in matches:
            outcome=by_id[match["match_id"]]
            check(outcome["status"]==match["status"] and outcome["official_result"] in ("home","draw","away"),"Issue invalide")
            if outcome["standard_90min"]=="0":
                excluded.add(match["match_id"])
            else:
                check(outcome["standard_90min"]=="1" and match["status"]=="finished","Statut invalide")
                home,away=int(match["fulltime_home_score"]),int(match["fulltime_away_score"])
                check(outcome["official_result"]==("home" if home>away else "away" if home<away else "draw"),"Score incohérent")
        if french:
            unplayed=read(data["unplayed_fixtures.csv"])[1]
            check(len(unplayed)==(101 if year==2019 else 0),"Rencontres non jouées")
        missing_stats=read(data["missing_statistics.csv"])[1]
    pairs=set()
    playoff_ids=set()
    days=defaultdict(list)
    results=goals=0
    for r in matches:
        check(r["season_id"]==sid and r["competition_id"]==competition_id and r["round_id"] in rounds,"Match hors lot")
        check(date.fromisoformat(s["start_date"])<=date.fromisoformat(r["match_date"])<=date.fromisoformat(s["end_date"]),"Date")
        pair=r["home_team_id"],r["away_team_id"]
        if r["round_id"] in playoffs:
            check(pair[0]!=pair[1] and set(pair)<=teams, "Équipes du barrage")
            playoff_ids.add(r["match_id"])
        else:
            pairs.add(pair)
            days[r["round_id"]].extend(pair)
        scores=[r["fulltime_"+side+"_score"] for side in ("home","away")]
        if r["match_id"] in excluded:
            results+=1
        elif all(v.isdigit() for v in scores):
            results+=1
            goals+=sum(map(int,scores))
    for r in unplayed:
        check(r["season"]==season and r["status"]=="not_played","Rencontre non jouée invalide")
        pair=r["home_team_id"],r["away_team_id"]
        pairs.add(pair)
        days[round_ids[int(r["round_number"])]].extend(pair)
    check(len(playoff_ids)==len(playoffs),"Barrage absent ou dupliqué")
    check(len(matches)+len(unplayed)==size*(size-1)+len(playoffs) and pairs=={(a,b) for a in teams for b in teams if a!=b},"Calendrier")
    check(set(days)==rounds-playoffs and all(len(d)==len(set(d))==size for d in days.values()),"Journées")
    for k,rows in tables.items():
        check(all(r.get("match_id") in ids for r in rows if "match_id" in r),k)
    odds=tables["odds"]
    quotes=defaultdict(set)
    for r in odds:
        check(Decimal(r["odds_value"])>1 and r["odds_type"] in ("pre_closing","closing","pre_match"),"Cote")
        if r["market"]!="1X2":
            continue
        quotes[r["match_id"],r["bookmaker"],r["odds_type"]].add(r["selection"])
    covered={m for (m,b,t),codes in quotes.items() if t!="closing" and codes=={"1","X","2"}}
    if italian:
        closing_only = {"ITA_A_2020_HELLAS_VERONA__GENOA", "ITA_A_2021_TORINO__FIORENTINA"}
        covered.update(m for (m,b,t),codes in quotes.items() if m in closing_only and t=="closing" and codes=={"1","X","2"})
    stats=tables["statistics"]
    check(all(r["home_value"].isdigit() and r["away_value"].isdigit() for r in stats),"Statistiques")
    categories=set("shots shots_on_target corners fouls yellow_cards red_cards".split())
    counts=Counter(r["odds_type"] for r in odds)
    absent=sum(int(r["missing_count"]) for r in tables["missing_data"] if r["unit"]=="price" and r["field"].endswith("_1X2"))
    providers={r["bookmaker"] for r in odds if r["odds_type"]=="pre_closing"}
    if competition_id=="ENG_PL" and year <= 2012:
        check(len(quotes)*3==len(odds) and all(x=={"1","X","2"} for x in quotes.values()),"Triplets 1X2")
        check(counts["pre_closing"]+absent==len(matches)*len(providers)*3,"Cotes avant clôture")
    stat_keys={(r["match_id"],r["statistic_name"]) for r in stats+missing_stats}
    check(results==len(covered)==len(matches),"Couverture")
    expected_stats={(mid,name) for mid in ids for name in categories}
    expected_stats.update((mid,name) for mid in playoff_ids for name in ("possession_pct","offsides"))
    check(len(stat_keys)==len(stats)+len(missing_stats) and stat_keys==expected_stats,"Statistiques manquantes")
    check(not tables["matches_without_odds"] and not tables["matches_without_results"],"Listes des absences")
    ht={r["match_id"] for r in matches if not r["halftime_home_score"] or not r["halftime_away_score"]}
    complements={r["match_id"] for r in tables["football_data_details"] if r["halftime_home_score"] and r["halftime_away_score"]}
    check(ht<=complements|excluded,"Mi-temps")
    return len(matches),results,len(covered),goals,len(odds),sum(not r["published_at"] for r in odds),len(stats),len(ht)

def archive(directory, filename):
    files=sorted(p for p in directory.rglob("*") if p.is_file())
    expected={p.relative_to(base).as_posix():sha(p.read_bytes()) for p in files}
    target=base/filename
    def verify(p):
        with ZipFile(p) as z:
            return z.testzip() is None and {n:sha(z.read(n)) for n in z.namelist() if not n.endswith("/")}==expected
    if target.exists() and not verify(target):
        target=target.with_name(target.stem+"_"+sha(str(expected).encode())[:12]+".zip")
    if not target.exists():
        with ZipFile(target,"x",ZIP_DEFLATED) as z:
            for p in sorted(directory.rglob("*")):
                z.write(p,p.relative_to(base).as_posix())
    check(verify(target),str(target))
    print(target.name,len(expected),target.stat().st_size,sha(target.read_bytes()))
def estimated_prices(prices):
    """Training estimates from average market prices only, without final scores."""
    inv = {code: 1 / float(prices[code]) for code in ("1", "X", "2")}
    total = sum(inv.values())
    for double in ("1X", "12", "X2"):
        yield double, total / sum(inv[code] for code in double)

    # Calibrate a Poisson goal total to the margin-adjusted under 2.5 price.
    if not {"UNDER_2.5", "OVER_2.5"} <= prices.keys():
        return
    under = float(prices["UNDER_2.5"])
    over = float(prices["OVER_2.5"])
    target = over / (under + over)
    low, high = 0., 20.
    for _ in range(50):
        rate = (low + high) / 2
        if math.exp(-rate) * (1 + rate + rate**2 / 2) > target:
            low = rate
        else:
            high = rate
    cumulative = 0.
    for goals in range(6):
        cumulative += math.exp(-rate) * rate**goals / math.factorial(goals)
        if goals != 2:
            yield f"UNDER_{goals}.5", 1 / cumulative
            yield f"OVER_{goals}.5", 1 / (1 - cumulative)

    # Split expected goals using relative win prices, with half the draw weight per side.
    home = rate * (inv["1"] + inv["X"] / 2) / total
    both = (1 - math.exp(-home)) * (1 - math.exp(-(rate - home)))
    yield "BTTS", 1 / both
    yield "NO_BTTS", 1 / (1 - both)


def selection_code(row):
    market, side = row["market"], row["selection"]
    line = row.get("home_or_total_line", row.get("line"))
    if market=="BTTS" and side in ("yes","no"):
        return "BTTS" if side=="yes" else "NO_BTTS"
    if market=="correct_score" and side=="1-1":
        return "SCORE_1_1"
    if market == "1X2" and side in ("1", "X", "2"):
        return side
    if market=="double_chance" and side in ("1X","X2","12"):
        return side
    if market=="draw_no_bet" and side in ("home","away"):
        return "DNB_"+side.upper()
    if market=="total_goals" and side in ("over","under"):
        check(0 < Decimal(line) <= 5.5 and Decimal(line)*4 % 1 == 0,"Total invalide")
        return side.upper()+"_"+line
    if market == "asian_handicap" and side in ("home", "away"):
        quarters = Decimal(line) * 4
        check(quarters == int(quarters), "Handicap invalide")
        return f"AH_{side.upper()}_{int(quarters) if side=='home' else -int(quarters)}"
    raise ValueError(f"Marché inconnu {market} {side} {line}")

def cup_round(row):
    stage=row["stage"]
    stage={"Quarterfinals":"Quarter-finals","Semifinals":"Semi-finals",
           "Bronze final":"Third place play-off","Match for third place":"Third place play-off"}.get(stage,stage)
    if row["round_number"]:
        label="Groupes" if stage=="Group stage" else "Phase de ligue"
        return int(row["round_number"]),label+" · J"+row["round_number"]
    stages={
        "Preliminary round":(-10,"Tour préliminaire"),
        "First qualifying round":(-8,"1er tour qualificatif"),
        "Second qualifying round":(-6,"2e tour qualificatif"),
        "Third qualifying round":(-4,"3e tour qualificatif"),
        "Play-off round":(-2,"Barrages de qualification"),
        "Knockout phase play-offs":(9,"Barrages éliminatoires"),
        "Knockout round play-offs":(9,"Barrages éliminatoires"),
        "Round of 32":(9,"Seizièmes de finale"),
        "Round of 16":(11,"Huitièmes de finale"),
        "Quarter-finals":(13,"Quarts de finale"),
        "Semi-finals":(15,"Demi-finales"),
        "Third place play-off":(16,"Match pour la 3e place"),
        "Final":(17,"Finale"),
    }
    day,label=stages[stage]
    leg=row["round_name"].split(" · ")[-1]
    # Les retours annulés laissent deux allers sans précision de manche dans le ZIP.
    if row["round_id"] in ("UEFA_EL_2011_PLAYOFFROUND","UEFA_EL_2016_FIRSTQUALIFYINGROUND"):
        leg="First leg"
    # En 2019-2020, deux huitièmes à match unique précèdent les quarts à match unique.
    if row["season_id"]=="UEFA_EL_2019" and leg==stage:
        if stage=="Round of 16":
            return 13,label+" · match unique"
        if stage=="Quarter-finals":
            return 14,label
    if leg in ("First leg","Semi-final round"):
        label+=" · "+("aller" if leg=="First leg" else "demi-finales")
    if leg in ("Second leg","Final round"):
        day+=1
        label+=" · "+("retour" if leg=="Second leg" else "finale")
    return day,label

def validate_cup(files,season,competition_id):
    def rows(name):
        return read(files[name+".csv"])[1]
    sid=competition_id+"_"+season[:4]
    matches=rows("matches")
    ids={r["match_id"] for r in matches}
    report,=rows("collection_report")
    check(len(ids)==len(matches)==int(report["expected_matches"]) and report["season"]==season,"Calendrier "+sid)
    teams=index("teams",rows("teams"))
    rounds=index("rounds",rows("rounds"))
    outcomes={r["match_id"]:r for r in rows("outcomes")}
    check(set(outcomes)==ids and len(rows("outcomes"))==len(ids),"Résultats "+sid)
    days=defaultdict(list)
    labels={}
    for m in matches:
        mid=m["match_id"]
        rnd=rounds[m["round_id"],]
        check(m["competition_id"]==competition_id and m["season_id"]==rnd["season_id"]==sid,"Saison "+sid)
        pair=m["home_team_id"],m["away_team_id"]
        check(pair[0]!=pair[1] and all((team,) in teams for team in pair),"Équipes "+sid)
        day,label=cup_round(rnd)
        check(labels.setdefault(day,label)==label,"Tours confondus "+sid)
        if 1<=day<=8:
            days[day].extend(pair)
        outcome=outcomes[mid]
        if competition_id in international.values():
            h,a=int(m["fulltime_home_score"]),int(m["fulltime_away_score"])
            result="home" if h>a else "away" if h<a else "draw"
            check(m["status"]=="finished" and outcome["regulation"]==f"{h}-{a}" and
                  outcome["result_90min"]==result and outcome["decision"] in ("regular","extra_time","penalties"),mid)
        else:
            check(m["status"]==outcome["status"],"Statut UEFA")
        if m["status"]=="finished":
            check(all(m["fulltime_"+side+"_score"].isdigit() for side in ("home","away")),"Score à 90 minutes")
    size=36 if season>="2024-2025" else 32
    if competition_id=="UEFA_EL" and season<"2021-2022":
        size=48
    if competition_id=="WC":
        size=48 if season=="2026" else 32
        check(set(days)=={1,2,3} and set(labels)=={1,2,3,11,13,15,16,17}|({9} if size==48 else set()),"Tours "+sid)
        check(len(matches)==size*3//2+(32 if size==48 else 16),"Calendrier "+sid)
        sources=index("match_sources",rows("match_sources"))
        check(len(sources)==len(ids) and all(sources[mid,]["kickoff_datetime_utc"] for mid in ids),"Horaires "+sid)
        check(len(index("statistics",rows("statistics")))==8*len(ids),"Statistiques "+sid)
    elif competition_id=="CAN":
        # En 2010 les trois rencontres du Togo ont été annulées.
        size=14 if season=="2010" else 16 if season<"2019" else 24
        check(set(days)=={1,2,3} and {13,15,16,17}<=labels.keys(),"Tours "+sid)
        check(all(r["season_id"]==sid for r in rows("qualifiers")),"Qualifications "+sid)
    else:
        check(len(days)==(8 if size==36 else 6),"Journées UEFA")
    check(all(len(d)==len(set(d))==size for d in days.values()),"Journées "+sid)
    odds=rows("odds")
    index("odds",odds)
    quotes=defaultdict(set)
    for r in odds:
        check(r["match_id"] in ids and Decimal(r["odds_value"])>1,"Cote "+sid)
        if competition_id=="WC" and r["published_at"]:
            check(r["published_at"]<sources[r["match_id"],]["kickoff_datetime_utc"],"Cote tardive "+r["odds_id"])
        if r["market"]=="1X2":
            quotes[r["match_id"]].add(r["selection"])
    missing={r["match_id"] for r in rows("matches_without_odds")}
    check(ids-missing=={mid for mid,codes in quotes.items() if codes=={"1","X","2"}} and
          len(ids-missing)==int(report["matches_with_odds"]),"Couverture "+sid)
    for name in ("odds_aggregates","statistics","missing_statistics","match_sources"):
        check(all(r["match_id"] in ids for r in rows(name)),name)
    return len(ids),len(ids-missing),len(odds)

def publish_results(disk,season,competition="Premier_League"):
    public = base / "web" / "public" / "history"
    public.mkdir(parents=True, exist_ok=True)
    teams = {r["team_id"]:r["team_name"] for r in read(disk["teams.csv"])[1]}
    cup=competition in cups
    rounds = {r["round_id"]:r for r in read(disk["rounds.csv"])[1]}
    private = base/"backend/storage/app/private/training"
    private.mkdir(parents=True, exist_ok=True)
    def stable_id(key):
        return str(uuid.uuid5(uuid.NAMESPACE_URL,"betlab/training/"+key))
    games={}
    excluded=set()
    kickoffs={}
    if competition=="World_Cup":
        kickoffs={r["match_id"]:r["kickoff_datetime_utc"] for r in read(disk["match_sources.csv"])[1]}
    if "outcomes.csv" in disk and competition not in international:
        for outcome in read(disk["outcomes.csv"])[1]:
            if outcome["standard_90min"]=="0" and not (cup and outcome["note"] in ("extra_time","penalties")):
                excluded.add(outcome["match_id"])
    for r in read(disk["matches.csv"])[1]:
        mid=r["match_id"]
        if mid in excluded:
            continue
        rnd=rounds[r["round_id"]]
        fixture=dict(uuid=stable_id(mid), day=int(rnd["round_number"]) if rnd["round_number"] else None,
                     kickoff_at=kickoffs.get(mid,(r["match_date"]+" "+r["kickoff_time_utc"]).rstrip()),
                     home=teams[r["home_team_id"]],away=teams[r["away_team_id"]],
                     data_origin="training",season=season,odds=[])
        if cup:
            fixture["day"],fixture["round_label"]=cup_round(rnd)
            if rnd["group_name"]:
                fixture["round_label"]+=" · Groupe "+rnd["group_name"]
        elif fixture["day"] is None:
            fixture["day"]=len(rounds)
            fixture["playoff"]=True
        games[mid]=dict(fixture=fixture,score=[int(r["fulltime_home_score"]),int(r["fulltime_away_score"])])
    def quote(row, provider, selection, value):
        mid=row["match_id"]
        if mid in excluded:
            return
        key="/".join([mid,provider,selection,value])
        games[mid]["fixture"]["odds"].append(dict(uuid=stable_id(key),provider=provider,selection=selection,odds=value))
    for r in read(disk["odds.csv"])[1]:
        kind=r["odds_type"]
        suffix={"closing":" · clôture","opening":" · ouverture","closing_max":" · maximum de clôture"}.get(kind,"")
        if competition=="World_Cup":
            series,_,position=kind.rpartition("_")
            moment={"first":"premier relevé","last":"dernier relevé","single":"relevé unique"}.get(position)
            if moment:
                suffix=" · "+(series+" · " if series else "")+moment
        if kind.startswith("sample_index_"):
            suffix=" · échantillon "+kind.split("_")[-1]
        provider=r["bookmaker"]+suffix
        quote(r,provider,selection_code(r),r["odds_value"])
    for r in read(disk["odds_aggregates.csv"])[1]:
        if r["odds_type"]=="displayed":
            quote(r,r["provider"]+" · affichée",selection_code(r),r["average_odds"])
            continue
        if r["market"]=="asian_handicap" and (not r["home_or_total_line"] or Decimal(r["home_or_total_line"])*4 % 1):
            # Le règlement des handicaps exige une ligne au quart de but.
            continue
        if r["maximum_odds"] and Decimal(r["average_odds"]) > Decimal(r["maximum_odds"]):
            continue
        selection=selection_code(r)
        suffix=" · clôture" if r["odds_type"]=="closing" else ""
        for label,field in (("moyenne","average_odds"),("maximum","maximum_odds")):
            if r[field] and Decimal(r[field])>1:
                quote(r,r["provider"]+" · "+label+suffix,selection,r[field])
    for mid,game in games.items():
        if cup:
            check({q["selection"] for q in game["fixture"]["odds"]}>={"1","X","2"},mid)
            continue
        avg = {q["selection"]:q["odds"] for q in game["fixture"]["odds"] if q["provider"].endswith(" · moyenne")}
        if not {"1","X","2"} <= avg.keys():
            continue
        for selection, value in estimated_prices(avg):
            quote({"match_id":mid},"Estimation BETLAB",selection,f"{value:.4f}")
    games=sorted(games.values(),key=lambda g:(g["fixture"]["day"],g["fixture"]["kickoff_at"]))
    save(private/(competition+"_"+season+".json"),json.dumps(games,ensure_ascii=False,separators=(",",":")).encode())

marker="<!-- BETLAB-LOCAL -->"
stamp=date.today().isoformat()

def import_season(z, season):
    year=int(season[:4])
    check(season==f"{year}-{year+1}","Saison invalide")
    prefix=f"{root.name}/Premier_League/{season}/"
    data={name:z.read(prefix+name) for name in names}
    for extra in ("missing_odds.csv", "time_conflicts.csv"):
        if prefix+extra in z.namelist():
            data[extra]=z.read(prefix+extra)
    folder=root/"Premier_League"/season
    for name in keys:
        path=folder/(name+".csv")
        if path.exists():
            data[path.name]=merge(name,path.read_bytes(),data[path.name])


    n,res,cov,goals,prices,unknown,stats,ht=validate(data,season)
    for comp in competitions:
        (root/comp).mkdir(parents=True,exist_ok=True)
    folder.mkdir(exist_ok=True)
    for name,raw in data.items():
        path=folder/name
        if name.endswith(".md") or (path.exists() and not name.endswith(".csv")):
            continue
        save(path,raw)
    disk={k+".csv":(folder/(k+".csv")).read_bytes() for k in keys}
    check(validate(disk,season)==validate(data,season),"Relecture")

    publish_results(disk,season)
    report=folder/"collection_report.md"
    if not (report.exists() and marker in report.read_text(encoding="utf-8") and all(sha(raw) in report.read_text(encoding="utf-8") for raw in disk.values())):
        original=(report.read_bytes() if report.exists() else data[report.name]).decode("utf-8-sig").split(marker)[0].rstrip()
        summary=f"""## Vérification locale du {stamp}

Archive fournie `{source.name}` · SHA-256 `{sha(source.read_bytes())}`

| Indicateur après relecture | Nombre |
|---|---:|
| Matchs récupérés / attendus | {n} / 380 |
| Résultats finaux | {res} |
| Buts | {goals} |
| Matchs avec cotes 1X2 | {cov} |
| Cotes nominatives | {prices} |
| Matchs absents, sans résultat ou sans cote | 0 |
| Paires statistiques disponibles / attendues | {stats} / {8*n} |
| Paires manquantes, possession et hors-jeu | {8*n-stats} |
| Cotes sans heure de publication | {unknown} |
| Mi-temps absentes du fichier principal, disponibles dans football_data_details.csv | {ht} |

**État du lot** — Calendrier et résultats terminés. Enrichissement partiel.
Les contrôles locaux portent sur les 15 CSV, les clés uniques, les références aux matchs, le calendrier et les triplets de cotes. Aucun téléchargement externe ni chargement MySQL effectué lors de cette vérification. Les constats du rapport source ci-dessus restent attribués à son auteur.

Les valeurs manquantes ont des unités distinctes. Voir [le détail par champ](missing_data.csv), notamment les stades, identifiants natifs et marchés sans offre nominative. Les 760 paires représentent 1 520 valeurs d’équipe. Les limites de réutilisation du rapport source sont conservées.

### Empreintes des CSV vérifiés

| Fichier | Lignes de données | SHA-256 |
|---|---:|---|
"""
        summary+="".join(f"| [{name}]({name}) | {len(read(raw)[1])} | `{sha(raw)}` |\n" for name,raw in sorted(disk.items()))
        save(report,(original+"\n\n"+marker+"\n"+summary).encode())

    if len(seasons)==1:
        archive(folder,"Premier_League_"+season+"_verifie.zip")
    print(season,validate(disk,season))

def import_league(z, paths, league, competition_id):
    folder = root / league
    prefix = f"{root.name}/{league}/"
    manifest = z.read(prefix+"SHA256SUMS")
    hashes = dict((path, digest) for digest, path in
                  (line.split("  ", 1) for line in manifest.decode().splitlines()))
    check(set(paths) == {prefix+p for p in hashes} | {prefix+"SHA256SUMS"}, "Contenu du ZIP")
    seasons = sorted(p.split("/")[0] for p in hashes if p.endswith("/matches.csv"))
    check(bool(seasons), "Aucun calendrier pour "+league)
    allowed = set(names) | {"venues.csv","time_conflicts.csv","missing_odds.csv","discrepancies.csv"}
    if league in with_outcomes:
        allowed.update({"outcomes.csv","unplayed_fixtures.csv","missing_statistics.csv"})
    if league=="Bundesliga":
        allowed.update({"openligadb.csv","relegation_playoffs.csv"})
    if league in cups:
        allowed.update({"SOURCES.md","anomalies.csv","exceptions.csv","matches_without_named_1x2.csv",
                        "missing_statistics.csv","odds_samples.csv","outcomes.csv","provider_matches.csv","excluded_fixtures.csv"})
    if league=="CAN":
        allowed.update({"control_scores.csv","qualifiers.csv"})
    if league=="World_Cup":
        allowed.update({"control_scores.csv","archive_matches.csv","archive_statistics.csv","prematch_ah.csv",
                        "prematch_ou.csv","prematch_1x2.csv","inplay_ah.csv","inplay_ou.csv"})
    allowed_paths = {s+"/"+f for s in seasons for f in allowed} | {"REPORT.md"}
    for season in seasons:
        year = int(season[:4])
        check(season == (f"{year:04d}" if league in international else f"{year:04d}-{year+1:04d}"), "Saison invalide")
    for path, digest in hashes.items():
        check(path in allowed_paths, path)
        check(sha(z.read(prefix+path)) == digest, "Empreinte incorrecte "+path)
        target = folder / path
        if target.exists() and path != "REPORT.md":
            check(sha(target.read_bytes()) == digest, "Conflit "+path)
    for season in seasons:
        files = {f:z.read(prefix+season+"/"+f) for f in allowed if season+"/"+f in hashes}
        summary = validate_cup(files,season,competition_id) if league in cups else validate(files, season, competition_id)
        (folder/season).mkdir(parents=True, exist_ok=True)
        for name, raw in files.items():
            save(folder/season/name, raw)
        publish_results(files, season, league)
        print(league, season, summary)
    save(folder/"REPORT.md", z.read(prefix+"REPORT.md"))
    save(folder/"SHA256SUMS", manifest)

def latest(name):
    path = root/name
    return max(root.glob(path.stem+"*"+path.suffix),key=lambda p:p.stat().st_mtime,default=path)

reports={"GLOBAL_REPORT.md":latest("GLOBAL_REPORT_source.md").name,"SOURCES.md":latest("SOURCES.md").name}
progress_path=latest("progress.csv")
with ZipFile(source) as z:
    paths=[p for p in z.namelist() if not p.endswith("/")]
    check(len(paths)==len(set(paths)) and z.testzip() is None,"ZIP invalide")
    manifest=root.name+"/SHA256SUMS"
    if manifest in paths:
        hashes={root.name+"/"+p:h for h,p in (line.split("  ",1) for line in z.read(manifest).decode().splitlines())}
        check(set(hashes)==set(paths)-{manifest} and all(sha(z.read(p))==h for p,h in hashes.items()),"Empreintes invalides")
    seasons=sorted(p.split("/")[2] for p in paths if p.startswith(root.name+"/Premier_League/") and p.endswith("/matches.csv"))
    if not seasons:
        league=next((k for k in leagues if f"{root.name}/{k}/SHA256SUMS" in paths),None)
        check(league is not None,"Aucun calendrier")
        import_league(z,paths,league,leagues[league])
    for season in seasons:
        import_season(z,season)
    if manifest in paths:
        for name in ["progress.csv","SOURCES.md","source_index.csv","GLOBAL_REPORT.md","coverage.csv"]:
            if root.name+"/"+name not in paths:
                continue
            path=root/("GLOBAL_REPORT_source.md" if name=="GLOBAL_REPORT.md" else name)
            raw=z.read(root.name+"/"+name)
            if path.exists() and path.read_bytes()!=raw:
                path=path.with_name(path.stem+"_"+sha(raw)[:10]+path.suffix)
            save(path,raw)
            reports[name]=path.name
            if name=="progress.csv":
                progress_path=path

done=sorted(p.parent.name for p in (root/"Premier_League").glob("*/collection_report.md") if marker in p.read_text(encoding="utf-8"))
training=base/"backend/storage/app/private/training"
available={"Premier_League":done}
for league in leagues:
    available[league]=sorted(p.stem[len(league)+1:] for p in training.glob(league+"_*.json"))
next_year=2010
while f"{next_year}-{next_year+1}" in done:
    next_year+=1
nxt=f"{next_year}-{next_year+1}"
global_path=root/"GLOBAL_REPORT.md"
prior=global_path.read_text(encoding="utf-8").split(marker)[0] if global_path.exists() else ""
global_text=f"""# BETLAB · Collecte historique

Mise à jour du {stamp}. Seules les archives fournies et vérifiées sont comptabilisées.

| Compétition | Saison | État | Matchs | Résultats | Avec cotes | Paires statistiques absentes |
|---|---|---|---:|---:|---:|---:|
"""
for yr in done:
    global_text+=f"| Premier League | [{yr}](Premier_League/{yr}/collection_report.md) | Lot terminé, enrichissement partiel | 380 | 380 | 380 | 760 |\n"
for yr in available["La_Liga"]:
    global_text+=f"| La Liga | [{yr}](La_Liga/{yr}/collection_report.md) | Lot terminé, enrichissement partiel | 380 | 380 | 380 | 760 |\n"
for league in (*with_outcomes,*cups):
    for yr in available[league]:
        folder=root/league/yr
        outcomes=read((folder/"outcomes.csv").read_bytes())[1]
        count=len(outcomes)
        playable=count if league in international else sum(r["standard_90min"]=="1" for r in outcomes)
        missing=8*count-len(read((folder/"statistics.csv").read_bytes())[1])
        covered=count
        if league in cups:
            if league not in international:
                playable+=sum(r["note"] in ("extra_time","penalties") for r in outcomes)
            missing=len(read((folder/"missing_statistics.csv").read_bytes())[1])
            covered-=len(read((folder/"matches_without_odds.csv").read_bytes())[1])
        global_text+=f"| {league.replace('_',' ')} | [{yr}]({league}/{yr}/collection_report.md) | {playable} matchs simulables | {count} | {count} | {covered} | {missing} |\n"
global_text+=f"""
- Dernière saison disponible en Premier League — {done[-1]}.
- En cours — aucun autre import. Les lacunes du lot sont détaillées dans [missing_data.csv](Premier_League/{done[-1]}/missing_data.csv).
- Prochain lot proposé — Premier League {nxt}, première saison non traitée depuis 2010-2011. Le fichier source correspondant reste à fournir.
- Autres saisons de Premier League — non traitées hors lignes du tableau. Aucune date de fin fixée.
- Les autres compétitions du catalogue sont en attente de fichiers de matchs.

## Reprise

Conserver le dossier et le script voisin `collect_premier_league.py`. Pour une archive de même structure et couverture, exécuter `python collect_premier_league.py "Premier_League_{nxt}.zip"`. Les clés existantes sont contrôlées avant écriture. Un conflit de valeurs interrompt la fusion. Les fichiers SQL fournis sont conservés sans exécution.
"""

registry=read(progress_path.read_bytes())[1] if progress_path.exists() else []
labels={"World_Cup":"Coupe du monde","Egypte":"Égypte","Afrique_du_Sud":"Afrique du Sud","Champions_League":"Ligue des champions","Europa_League":"Ligue Europa"}
catalog=[]
ids=list(dict.fromkeys(r["competition"] for r in registry)) or competitions[:-1]
for ident in ids:
    check(ident.replace("_","").isalnum(),"Compétition invalide")
    if ident not in competitions:
        (root/"AFRICAN_LEAGUES"/ident).mkdir(exist_ok=True)
    catalog.append(dict(id=ident,name=labels.get(ident,ident.replace("_"," ")),seasons=available.get(ident,[])))
hidden_leagues = {"Gabon", "Egypte", "Maroc", "Tunisie", "Afrique_du_Sud", "AFRICAN_LEAGUES"}
public_catalog = [item for item in catalog if item["id"] not in hidden_leagues]
save(base/"web/public/history/competitions.json",json.dumps(public_catalog,ensure_ascii=False).encode())
save(base/"backend/storage/app/private/competitions.json",json.dumps(public_catalog,ensure_ascii=False).encode())
if registry:
    unavailable=[r for r in registry if r["status"]=="results_verified" and r["season_or_year"] not in available.get(r["competition"],[])]
    global_text+=f"\n## Catalogue du lot\n\n{len(ids)} compétitions. {len(unavailable)} saisons signalées comme vérifiées dans le registre source sans fichiers de matchs correspondants. Elles restent indisponibles dans l’historique.\n\n"
    for item in catalog:
        missing=[r["season_or_year"] for r in unavailable if r["competition"]==item["id"]]
        global_text+="- "+item["name"]+" — "+(", ".join(item["seasons"]) or "en attente") + (" (fichiers absents pour "+", ".join(missing)+")" if missing else "")+"\n"
    global_text+=f"\n[Calendrier de collecte et bilan du fournisseur]({reports['GLOBAL_REPORT.md']}) · [Registre original]({progress_path.name}) · [Sources]({reports['SOURCES.md']})\n"
save(global_path,(prior+marker+"\n"+global_text).encode())
manifest_text="".join(sha(p.read_bytes())+"  "+p.relative_to(root).as_posix()+"\n" for p in sorted(root.rglob("*")) if p.is_file() and p.name!="SHA256SUMS")
save(root/"SHA256SUMS",manifest_text.encode())
if seasons:
    archive(root,root.name+f"_{done[0][:4]}-{done[-1][-4:]}_verifie.zip")
