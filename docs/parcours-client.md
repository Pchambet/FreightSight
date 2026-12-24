# Parcours client

Ce que fait un importateur dans l'application, dans l'ordre. Compter dix minutes.

## Préparer

```bash
docker compose up -d --build          # API :8001, Postgres, worker
cd frontend && npm run dev            # http://localhost:3000
```

Créer une **nouvelle société** : une société vide s'ouvre sur **Nouvel arrivage**.

## 1. De la facture au gain (3 min)

1. **Nouvel arrivage** : déposer une facture de transitaire (`frontend/public/exemple-facture-transitaire.pdf`).
   Les frais se lisent aussitôt, et leur somme est comparée au total de la facture.
2. Coller ses articles depuis Excel : article, quantité, prix d'achat, prix de vente, volume.
3. Saisir **son coefficient habituel**. L'écran dit ce qu'il a oublié sur cet arrivage.
4. **Enregistrer**. L'accueil, **Vos marges**, s'ouvre sur la même somme : *de marge à retrouver sur vos
   derniers arrivages*.

## 2. Le prix à appliquer (2 min)

Sur **Vos marges**, chaque article porte son coût réel, son prix, sa marge et, s'il manque de la marge, le
**prix à appliquer** : celui qui rend la marge voulue au moment où le prix a été fixé.

- Le bouton bleu applique ce prix ; *Annuler* revient en arrière.
- La croix garde le prix actuel : l'article n'est plus signalé tant que son coût ne bouge pas.
- Le prix se tape aussi directement dans le tableau.
- **Télécharger les prix** les donne en CSV. FreightSight ne modifie pas les prix de l'ERP.

Le nom d'un article ouvre son coût réel arrivage après arrivage, et ce qui a changé au dernier.

## 3. Six mois d'activité (5 min)

Sur une société vide, **Nouvel arrivage** propose un jeu d'exemple. Il se supprime par le bouton violet
**Données d'exemple**, en haut de l'écran.

- **Vos marges** : à droite du gain, ce qui presse (surestaries, factures à valider, frais encore estimés).
- **Conteneurs** : une ligne par conteneur. Sa fiche donne le coût réel de chaque article à bord ; le détail
  est replié en dessous.
- **Factures** : déposer un PDF, relire les lignes, **Valider**. Rien ne devient un coût avant ce clic.
- **Commandes** : une ligne par commande, avec ses frais. *Importer* y reçoit les fichiers existants, reconnus
  à leurs colonnes.
- **Analyses** : les frais par fournisseur, par mois, par trajet, par type. Un mois s'y ouvre et s'y clôture ;
  *Rapport à envoyer* est l'audit de la période.

## Si quelque chose coince

| Symptôme | Que faire |
|---|---|
| La facture reste en lecture | `docker compose up -d worker`, puis `docker compose logs -f worker` |
| Le PDF n'est pas lu | C'est un scan : il n'a pas de texte. Saisir ses frais à la main, sur le même écran |
| Un article attend une facture | Aucun de ses conteneurs ne porte encore de frais |
| Aucun prix à appliquer | Le coefficient n'est pas renseigné, ou le prix couvre déjà la marge voulue |

## Rejouer sans l'écran

```bash
cd backend && uv run python ../scripts/e2e_live_demo.py
```

Pour un parcours complet sur des fichiers fictifs, avec chaque chiffre vérifié par un test :
[`demo/kit-testeur/GUIDE.md`](demo/kit-testeur/GUIDE.md).
