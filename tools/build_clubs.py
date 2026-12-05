# -*- coding: utf-8 -*-
"""Build data/clubs.json from league table + Thai names/colors map."""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))

TABLE = "data/raw/league/2026-2027/table.json"
OUT = "data/clubs.json"

TH = {
    "Barcelona": ("บาร์เซโลนา", "#A50044"),
    "Real Madrid": ("เรอัลมาดริด", "#FEBE10"),
    "Atlético Madrid": ("อัตเลติโกมาดริด", "#CB3524"),
    "Real Betis": ("เรอัลเบติส", "#00954C"),
    "Sevilla": ("เซบียา", "#D8121A"),
    "Real Sociedad": ("เรอัลโซเซียดาด", "#0067B1"),
    "Alavés": ("อาลาเวส", "#005CA9"),
    "Racing Santander": ("ราซิง ซานตันเดร์", "#0077C0"),
    "Athletic Club": ("อาธเลติก บิลบาโอ", "#EE2523"),
    "Villarreal": ("บียาร์เรอัล", "#FFE667"),
    "Espanyol": ("อัสปัญโญล", "#007FC8"),
    "Osasuna": ("โอซาซูน่า", "#D91E36"),
    "Deportivo A Coruña": ("เดปอร์ติโบ อา กอรุนญา", "#1B7BC0"),
    "Rayo Vallecano": ("ราโยบาเยกาโน", "#E53027"),
    "Celta Vigo": ("เซลตา บิโก", "#8AC3EE"),
    "Valencia": ("บาเลนเซีย", "#EE3524"),
    "Getafe": ("เฆตาเฟ", "#005999"),
    "Levante": ("เลบันเต", "#004B8D"),
    "Elche": ("เอลเช", "#009444"),
    "Málaga": ("มาลากา", "#E32219"),
}

# fbref table truncates some display names; map by fbrefId fallback
ID_TH = {
    "dee3bbc8": ("ราซิง ซานตันเดร์", "#0077C0"),
    "2a60ed82": ("เดปอร์ติโบ อา กอรุนญา", "#1B7BC0"),
}

def main():
    t = json.load(open(TABLE, encoding="utf-8"))
    clubs = []
    for tm in t["teams"]:
        name = tm["name"]
        th, color = TH.get(name, (None, None))
        if th is None and tm["fbrefId"] in ID_TH:
            th, color = ID_TH[tm["fbrefId"]]
        clubs.append({
            "fbrefId": tm["fbrefId"],
            "fbrefSlug": tm["fbrefSlug"],
            "name": name,
            "nameTh": th,
            "color": color,
            "pos": tm["pos"], "MP": tm["MP"], "Pts": tm["Pts"],
        })
        if th is None:
            print("WARN no Thai name:", name)
    json.dump({"season": "2026-2027", "competition": "La Liga", "clubs": clubs},
              open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("wrote", OUT, len(clubs), "clubs")

if __name__ == "__main__":
    main()
