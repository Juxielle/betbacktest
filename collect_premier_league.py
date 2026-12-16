"""Importer et vérifier un lot Premier League au format de l'archive fournie."""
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

def validate(data, season):
    year=int(season[:4])
    tables={k:read(data[k+".csv"])[1] for k in keys}
    for k,rows in tables.items():
        index(k,rows)
    sid=f"ENG_PL_{year}"
    s,=tables["seasons"]
    c,=tables["competitions"]
    check(c["competition_id"]==s["competition_id"]=="ENG_PL" and s["season_id"]==sid and s["season_name"]==season,"Saison")
    teams={r["team_id"] for r in tables["teams"]}
    rounds={r["round_id"] for r in tables["rounds"] if r["season_id"]==sid}
    check(len(teams)==20 and len(rounds)==len(tables["rounds"])==38,"Équipes ou journées")
    matches=tables["matches"]
    ids={r["match_id"] for r in matches}
    pairs=set()
    days=defaultdict(list)
    results=goals=0
    for r in matches:
        check(r["season_id"]==sid and r["competition_id"]=="ENG_PL" and r["round_id"] in rounds,"Match hors lot")
        check(date.fromisoformat(s["start_date"])<=date.fromisoformat(r["match_date"])<=date.fromisoformat(s["end_date"]),"Date")
        pair=r["home_team_id"],r["away_team_id"]
        pairs.add(pair)
        days[r["round_id"]].extend(pair)
        scores=[r["fulltime_"+side+"_score"] for side in ("home","away")]
        if all(v.isdigit() for v in scores):
            results+=1
            goals+=sum(map(int,scores))
    check(len(matches)==380 and pairs=={(a,b) for a in teams for b in teams if a!=b},"Calendrier")
    check(len(days)==38 and all(len(d)==len(set(d))==20 for d in days.values()),"Journées")
    for k,rows in tables.items():
        check(all(r.get("match_id") in ids for r in rows if "match_id" in r),k)
    odds=tables["odds"]
    quotes=defaultdict(set)
    for r in odds:
        check(Decimal(r["odds_value"])>1 and r["odds_type"] in ("pre_closing","closing"),"Cote")
        if r["market"]!="1X2":
            continue
        quotes[r["match_id"],r["bookmaker"],r["odds_type"]].add(r["selection"])
    covered={m for (m,b,t),codes in quotes.items() if t=="pre_closing" and codes=={"1","X","2"}}
    stats=tables["statistics"]
    check(all(r["home_value"].isdigit() and r["away_value"].isdigit() for r in stats),"Statistiques")
    check(set(r["statistic_name"] for r in stats)==set("shots shots_on_target corners fouls yellow_cards red_cards".split()),"Catégories")
    counts=Counter(r["odds_type"] for r in odds)
    absent=sum(int(r["missing_count"]) for r in tables["missing_data"] if r["unit"]=="price" and r["field"].endswith("_1X2"))
    providers={r["bookmaker"] for r in odds if r["odds_type"]=="pre_closing"}
    if year <= 2012:
        check(len(quotes)*3==len(odds) and all(x=={"1","X","2"} for x in quotes.values()),"Triplets 1X2")
        check(counts["pre_closing"]+absent==len(matches)*len(providers)*3,"Cotes avant clôture")
    check(results==len(covered)==380 and len(stats)==2280,"Couverture")
    check(not tables["matches_without_odds"] and not tables["matches_without_results"],"Listes des absences")
    ht={r["match_id"] for r in matches if not r["halftime_home_score"] or not r["halftime_away_score"]}
    complements={r["match_id"] for r in tables["football_data_details"] if r["halftime_home_score"] and r["halftime_away_score"]}
    check(ht<=complements,"Mi-temps")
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
    if market == "1X2" and side in ("1", "X", "2"):
        return side
    if market == "total_goals" and line == "2.5" and side in ("over", "under"):
        return side.upper()+"_2.5"
    if market == "asian_handicap" and side in ("home", "away"):
        quarters = Decimal(line) * 4
        check(quarters == int(quarters), "Handicap invalide")
        return f"AH_{side.upper()}_{int(quarters) if side=='home' else -int(quarters)}"
    raise ValueError(f"Marché inconnu {market} {side} {line}")

def publish_results(disk,season):
    public = base / "web" / "public" / "history"
    public.mkdir(parents=True, exist_ok=True)
    teams = {r["team_id"]:r["team_name"] for r in read(disk["teams.csv"])[1]}
    rounds = {r["round_id"]:int(r["round_number"]) for r in read(disk["rounds.csv"])[1]}
    private = base/"backend/storage/app/private/training"
    private.mkdir(parents=True, exist_ok=True)
    def stable_id(key):
        return str(uuid.uuid5(uuid.NAMESPACE_URL,"betlab/training/"+key))
    games={}
    for r in read(disk["matches.csv"])[1]:
        mid=r["match_id"]
        fixture=dict(uuid=stable_id(mid), day=rounds[r["round_id"]],
                     kickoff_at=(r["match_date"]+" "+r["kickoff_time_utc"]).rstrip(),
                     home=teams[r["home_team_id"]],away=teams[r["away_team_id"]],
                     data_origin="training",season=season,odds=[])
        games[mid]=dict(fixture=fixture,score=[int(r["fulltime_home_score"]),int(r["fulltime_away_score"])])
    def quote(row, provider, selection, value):
        mid=row["match_id"]
        key="/".join([mid,provider,selection,value])
        games[mid]["fixture"]["odds"].append(dict(uuid=stable_id(key),provider=provider,selection=selection,odds=value))
    for r in read(disk["odds.csv"])[1]:
        provider=r["bookmaker"]+(" · clôture" if r["odds_type"]=="closing" else "")
        quote(r,provider,selection_code(r),r["odds_value"])
    for r in read(disk["odds_aggregates.csv"])[1]:
        if r["market"]=="asian_handicap" and not r["home_or_total_line"]:
            # Une cote de handicap sans ligne ne permet pas de régler le ticket.
            continue
        selection=selection_code(r)
        suffix=" · clôture" if r["odds_type"]=="closing" else ""
        for label,field in (("moyenne","average_odds"),("maximum","maximum_odds")):
            if r[field] and Decimal(r[field])>1:
                quote(r,r["provider"]+" · "+label+suffix,selection,r[field])
    for mid,game in games.items():
        avg = {q["selection"]:q["odds"] for q in game["fixture"]["odds"] if q["provider"].endswith(" · moyenne")}
        for selection, value in estimated_prices(avg):
            quote({"match_id":mid},"Estimation BETLAB",selection,f"{value:.4f}")
    games=sorted(games.values(),key=lambda g:(g["fixture"]["day"],g["fixture"]["kickoff_at"]))
    save(private/("Premier_League_"+season+".json"),json.dumps(games,ensure_ascii=False,separators=(",",":")).encode())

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

reports={"GLOBAL_REPORT.md":"GLOBAL_REPORT_source.md","SOURCES.md":"SOURCES.md"}
with ZipFile(source) as z:
    paths=[p for p in z.namelist() if not p.endswith("/")]
    check(len(paths)==len(set(paths)) and z.testzip() is None,"ZIP invalide")
    manifest=root.name+"/SHA256SUMS"
    if manifest in paths:
        hashes={root.name+"/"+p:h for h,p in (line.split("  ",1) for line in z.read(manifest).decode().splitlines())}
        check(set(hashes)==set(paths)-{manifest} and all(sha(z.read(p))==h for p,h in hashes.items()),"Empreintes invalides")
    seasons=sorted(p.split("/")[2] for p in paths if p.startswith(root.name+"/Premier_League/") and p.endswith("/matches.csv"))
    check(bool(seasons),"Aucun calendrier")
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
    else:
        progress_path=root/"progress.csv"

done=sorted(p.parent.name for p in (root/"Premier_League").glob("*/collection_report.md") if marker in p.read_text(encoding="utf-8"))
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
global_text+=f"""
- Dernier lot vérifié — Premier League {done[-1]}.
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
    catalog.append(dict(id=ident,name=labels.get(ident,ident.replace("_"," ")),seasons=done if ident=="Premier_League" else []))
hidden_leagues = {"Gabon", "Egypte", "Maroc", "Tunisie", "Afrique_du_Sud", "AFRICAN_LEAGUES"}
public_catalog = [item for item in catalog if item["id"] not in hidden_leagues]
save(base/"web/public/history/competitions.json",json.dumps(public_catalog,ensure_ascii=False).encode())
if registry:
    unavailable=[r for r in registry if r["status"]=="results_verified" and not (r["competition"]=="Premier_League" and r["season_or_year"] in done)]
    global_text+=f"\n## Catalogue du lot\n\n{len(ids)} compétitions. {len(unavailable)} saisons signalées comme vérifiées dans le registre source sans fichiers de matchs correspondants. Elles restent indisponibles dans l’historique.\n\n"
    for item in catalog:
        missing=[r["season_or_year"] for r in unavailable if r["competition"]==item["id"]]
        global_text+="- "+item["name"]+" — "+(", ".join(item["seasons"]) or "en attente") + (" (fichiers absents pour "+", ".join(missing)+")" if missing else "")+"\n"
    global_text+=f"\n[Calendrier de collecte et bilan du fournisseur]({reports['GLOBAL_REPORT.md']}) · [Registre original]({progress_path.name}) · [Sources]({reports['SOURCES.md']})\n"
save(global_path,(prior+marker+"\n"+global_text).encode())
manifest_text="".join(sha(p.read_bytes())+"  "+p.relative_to(root).as_posix()+"\n" for p in sorted(root.rglob("*")) if p.is_file() and p.name!="SHA256SUMS")
save(root/"SHA256SUMS",manifest_text.encode())
archive(root,root.name+f"_{done[0][:4]}-{done[-1][-4:]}_verifie.zip")
