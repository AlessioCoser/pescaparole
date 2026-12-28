"""Costruisce parole.json dalle liste in strumenti/parole/*.txt.

Ogni lista assegna una concretezza (1-5) per categoria. La frequenza d'uso viene da wordfreq
(zipf, circa 1-7). La difficoltà combina le due: parole concrete e frequenti sono facili,
astratte o rare sono difficili. Le tre fasce hanno la stessa dimensione.

Uso:  pip install wordfreq  &&  python3 strumenti/costruisci_parole.py
"""
import glob, json, os, re, sys, unicodedata

from wordfreq import zipf_frequency

QUI = os.path.dirname(os.path.abspath(__file__))
USCITA = os.path.join(QUI, "..", "parole.json")
MIN_ZIPF = 1.5          # sotto: troppo rara o sconosciuta
MIN_PAROLE = 5000

# Parole da escludere anche se presenti nelle liste (offensive, ambigue o poco adatte al gioco).
ESCLUSE = {r.strip() for r in open(os.path.join(QUI, "escluse.txt"), encoding="utf-8") if r.strip() and not r.startswith("#")}


def normalizza(w):
    return unicodedata.normalize("NFC", w.strip().lower())


def leggi():
    voci = {}  # parola -> concretezza (la più alta se compare in più categorie)
    for f in sorted(glob.glob(os.path.join(QUI, "parole", "*.txt"))):
        conc = None
        for riga in open(f, encoding="utf-8"):
            riga = riga.strip()
            if not riga or riga.startswith("#"):
                continue
            if riga.startswith("="):
                conc = int(riga.rsplit("|", 1)[1])
                continue
            for tok in riga.split():
                w = normalizza(tok.replace("_", " "))
                if not re.fullmatch(r"[a-zàèéìíòóùúüêç' -]+", w):
                    sys.exit(f"parola strana in {os.path.basename(f)}: {tok}")
                voci[w] = max(voci.get(w, 0), conc)
    return voci


def singolari_possibili(w):
    """Le forme singolari da cui w potrebbe essere il plurale (euristica per l'italiano)."""
    if " " in w:
        testa, resto = w.split(" ", 1)
        return [s + " " + resto for s in singolari_possibili(testa)]
    out = []
    for suf, rep in (("chi", ["co", "ca"]), ("ghi", ["go", "ga"]), ("che", ["ca"]), ("ghe", ["ga"]),
                     ("ci", ["cio", "co", "ce", "ca"]), ("gi", ["gio", "go", "ge"]), ("ce", ["cia"]), ("ge", ["gia"]),
                     ("i", ["o", "e", "a", "io"]), ("e", ["a"])):
        if w.endswith(suf) and len(w) > len(suf) + 2:
            out += [w[: -len(suf)] + r for r in rep]
    return out


# Coppie che sembrano singolare/plurale ma sono parole diverse.
DISTINTE = set("""
sale arte pace mare pane cane sole fine notte morte parte mente gente fonte ponte monte lime pesce vite tendine penne giardiniere portiere bocce braccioli
""".split())


def main():
    voci = leggi()
    for w in ESCLUSE:
        voci.pop(w, None)
    # un lemma una volta sola: se c'è il singolare, il plurale va via
    doppi = []
    for w in list(voci):
        if w in DISTINTE:
            continue
        for s in singolari_possibili(w):
            if s != w and s in voci:
                doppi.append((w, s))
                voci.pop(w)
                break
    righe, rare = [], []
    for w, conc in voci.items():
        if " " in w:  # wordfreq sopravvaluta le frasi: si usa la parola più rara, un po' penalizzata
            z = min(zipf_frequency(p, "it") for p in w.replace("'", " ").split() if len(p) > 2) - 0.4
        else:
            z = max(zipf_frequency(w, "it"), 0.0)
        if z < MIN_ZIPF:
            rare.append(w)
            continue
        # 0 = facilissima, alto = difficile
        punteggio = (5 - conc) * 1.0 + (6.0 - min(z, 6.0)) * 0.9
        righe.append((punteggio, w, conc, round(z, 2)))
    righe.sort()
    # livelli decisi a mano (strumenti/livelli.txt): quelle parole stanno fuori dal calcolo
    fissi = {}
    for r in open(os.path.join(QUI, "livelli.txt"), encoding="utf-8"):
        if ":" in r and not r.startswith("#"):
            liv, ws = r.split(":", 1)
            for w in ws.split(","):
                if w.strip():
                    fissi[normalizza(w)] = liv.strip()
    manuali = [r for r in righe if r[1] in fissi]
    righe = [r for r in righe if r[1] not in fissi]
    # le altre si dividono in modo che i tre livelli, contando anche quelle fisse, restino uguali
    n = len(righe) + len(manuali)
    quota = {k: n // 3 - sum(1 for r in manuali if fissi[r[1]] == k) for k in ("facile", "media")}
    a = quota["facile"]
    b = a + quota["media"]
    fasce = {"facile": righe[:a], "media": righe[a:b], "difficile": righe[b:]}
    for r in manuali:
        fasce[fissi[r[1]]].append(r)
    mancanti = sorted(set(fissi) - {r[1] for r in manuali})
    if mancanti:
        print("ATTENZIONE: in livelli.txt ma non nella lista:", mancanti)
    dati = {"versione": 1, "totale": sum(len(v) for v in fasce.values()), "parole": {k: sorted(w for _, w, _, _ in v) for k, v in fasce.items()}}
    with open(USCITA, "w", encoding="utf-8") as f:
        json.dump(dati, f, ensure_ascii=False, separators=(",", ":"))
    print(f"parole: {n}  (facili {len(fasce['facile'])}, medie {len(fasce['media'])}, difficili {len(fasce['difficile'])})")
    print(f"tolte perché plurali di un singolare presente: {len(doppi)}  esempi: {doppi[:12]}")
    print(f"tolte perché rare: {len(rare)}  esempi: {rare[:25]}")
    for k, v in fasce.items():
        print(k, "esempi:", " ".join(w for _, w, _, _ in v[:: max(1, len(v) // 25)]))
    if n < MIN_PAROLE:
        print(f"ATTENZIONE: servono almeno {MIN_PAROLE} parole")
        sys.exit(1)


if __name__ == "__main__":
    main()
