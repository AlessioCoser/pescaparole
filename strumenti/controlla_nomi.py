#!/usr/bin/env python3
"""Controllo in più: segnala le parole di parole.json che non risultano nomi.

Usa la lista dei nomi italiani con la loro frequenza di F. Franzon
(github.com/franfranz/Word_Frequency_Lists_ITA, licenza MIT), ricavata dal corpus ItWaC.
La scarica la prima volta (circa 13 MB) in strumenti/.cache/, che git ignora.

Controlla solo le parole singole: le composte («pigiama party») non sono nella lista.
Quella lista ha errori (per esempio non conosce «dinosauro» o «tiramisù»), quindi le
segnalazioni vanno lette a mano. Una parola già controllata e giusta va in
strumenti/nomi_verificati.txt, così non viene più segnalata.

Uso: python3 strumenti/controlla_nomi.py
"""
import json
import os
import urllib.request

QUI = os.path.dirname(os.path.abspath(__file__))
URL = ("https://raw.githubusercontent.com/franfranz/Word_Frequency_Lists_ITA/main/"
       "itwac_nouns_lemmas_notail_2_0_0.csv")
CACHE = os.path.join(QUI, ".cache", "itwac_nomi.csv")


def nomi_itwac():
    if not os.path.exists(CACHE):
        os.makedirs(os.path.dirname(CACHE), exist_ok=True)
        print("Scarico la lista dei nomi (circa 13 MB)…")
        urllib.request.urlretrieve(URL, CACHE + ".part")
        os.replace(CACHE + ".part", CACHE)
    nomi = set()
    with open(CACHE, "rb") as f:
        next(f)  # intestazione: "Form","Freq","lemma","POS","fpmw","Zipf"
        for riga in f:
            try:
                testo = riga.decode("utf-8")
            except UnicodeDecodeError:  # il file mescola qualche riga in latin-1
                testo = riga.decode("latin-1")
            campi = testo.split(",")
            if len(campi) >= 3:
                nomi.add(campi[0].strip('"').lower())  # forma (anche plurale)
                nomi.update(x.lower() for x in campi[2].strip('"').split("|"))  # lemma, o lemmi possibili
    return nomi


def main():
    verificati = set()
    percorso = os.path.join(QUI, "nomi_verificati.txt")
    if os.path.exists(percorso):
        for r in open(percorso, encoding="utf-8"):
            if r.strip() and not r.startswith("#"):
                verificati.update(w.strip() for w in r.split(",") if w.strip())
    dati = json.load(open(os.path.join(QUI, "..", "parole.json"), encoding="utf-8"))
    nomi = nomi_itwac()
    dubbie = []
    for livello, parole in dati["parole"].items():
        for w in parole:
            if " " not in w and w not in verificati and w not in nomi:
                dubbie.append((livello, w))
    if not dubbie:
        print("Tutte le parole singole risultano nomi (o sono già verificate).")
        return
    print(f"{len(dubbie)} parole non risultano nomi. Controllale a mano:")
    for livello in ("facile", "media", "difficile"):
        ws = [w for l, w in dubbie if l == livello]
        if ws:
            print(f"  {livello}: " + ", ".join(ws))
    print("Se sono giuste, aggiungile a strumenti/nomi_verificati.txt; se no, a strumenti/escluse.txt.")


if __name__ == "__main__":
    main()
