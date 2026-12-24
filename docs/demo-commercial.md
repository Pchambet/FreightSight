# La démo commerciale

Une seule adresse, la même dans un mail, au téléphone et en visio :
**[freight-sight-two.vercel.app/demo](https://freight-sight-two.vercel.app/demo)**.

Pas de compte, pas de données à charger, pas de serveur à réveiller : la page ne peut pas tomber en panne
devant un prospect. Elle raconte le trimestre d'un importateur fictif, Terrasses du Ponant. Aucun chiffre
n'y est écrit à la main : `backend/tests/test_public_demo.py` charge le kit testeur par l'API et échoue si la
page dit autre chose que l'application.

## En visio, 10 minutes

Partage l'onglet `/demo`. La flèche droite du clavier (ou « Suivant ») fait tout : elle dévoile d'abord ce que
l'écran garde pour lui, puis passe au suivant. Pose la question, tais-toi, puis avance.

| Écran | Ta question | Ce qui se passe | Ce que tu dis |
|---|---|---|---|
| **La marge** | « Vous la vendez 39 €. À votre avis, la vraie marge ? » | Il répond, tu dévoiles : 39,2 % prévus, **20,6 %** en vrai | « Près de la moitié de la marge n'existe pas. » |
| **La place** | « Vous appliquez un seul coefficient à tout le catalogue ? » | Deux conteneurs aussi pleins : il fallait 1,44 pour les chaises, 1,18 pour les tables | « Le bateau facture la place, pas le prix. » |
| **La facture** | « Qui recopie les factures du transitaire, chez vous ? » | Cinq lignes lues, le parasol à 38,50 € revient à 47,91 € | « Rien ne compte tant que vous n'avez pas validé. » |
| **Les gains** | « Une facture en double, vous la verriez à quel moment ? » | Sur huit conteneurs : 23 057 € oubliés dans les prix, 715 € de camion à vérifier, 285 € facturés deux fois. Ouvre le rapport | « Voilà le document que vous recevez. » |
| **Chez vous** | « Vous importez pour combien par an ? » | Tu tapes **son** chiffre, puis tu te tais | « On fait le même calcul sur une de vos factures ? » |

Pour mettre **son** coefficient, ou un de ses articles : le calculateur de la page d'accueil, « Et sur vos articles ? ».

**S'il a une facture sous la main** : [/essayer](https://freight-sight-two.vercel.app/essayer). Il dépose le PDF
lui-même, sans compte, colle ses articles depuis Excel et lit sa vraie marge. C'est la meilleure démo possible :
c'est la sienne. Sans facture, « Essayer avec un exemple » montre la même chose. Un scan n'est pas lu : la page le
dit et propose de taper les frais.

Arrête-toi dès qu'il parle de son cas : c'est lui qui a le meilleur exemple. Le seul objectif est de repartir
avec **une facture de transitaire et la commande correspondante**, ou une date.

## Par mail et au téléphone

- Un lien peut ouvrir directement le bon écran : `/demo#place`, `/demo#facture`, `/demo#gains`,
  `/demo#vous`. L'audit complet est à `/demo/audit`, et s'imprime en PDF.
- Au téléphone : « Vous êtes devant un ordinateur ? Tapez cette adresse, je reste avec vous deux minutes. »

## Les questions qui reviennent

| Il demande | Réponse |
|---|---|
| « Ce sont de vrais chiffres ? » | La société est fictive, le calcul est celui de l'application. Les ordres de grandeur sont réalistes, ce ne sont pas des devis. |
| « D'où sort 39,2 % ? L'audit dit 45,7 %. » | 45,7 % est la marge sur le prix d'achat nu ; 39,2 %, celle que l'on croit faire après un coefficient de 1,12. La vraie est 20,6 % dans les deux cas. |
| « Vous lisez nos factures ? » | Les PDF d'origine, oui : essayez sur `/essayer`. Pas encore les scans ni les photos. |
| « Vous gardez ma facture ? » | Sur `/essayer`, non : elle est lue en mémoire et effacée. Dans un compte, oui, avec les coûts qu'elle justifie. |
| « Une IA voit mes factures ? » | Non : elles sont lues par des règles. À vérifier le jour même dans Paramètres → État du service. |
| « Vous prévenez avant les retards au port ? » | L'alerte existe dans l'application. L'envoi par e-mail et le suivi automatique des navires ne sont pas encore activés. |
| « L'accueil montre la chaise à 46,25 €. Je ne peux pas augmenter de 19 %. » | C'est une façon de garder la marge, pas la seule : renégocier l'achat, mieux remplir le conteneur, ou arrêter l'article. Dans tous les cas il faut connaître le chiffre. |
| « Et si mon coefficient est juste ? » | Alors une facture suffit pour le confirmer, et on s'arrête là. |

## S'il veut voir l'application elle-même

À préparer la veille, jamais en direct : une organisation neuve, puis les fichiers 1 à 4 du
[kit testeur](demo/kit-testeur/GUIDE.md), dix minutes. Ce sont les mêmes données que la page `/demo`, donc les
mêmes chiffres. Garde les factures 5 et 6 pour les déposer devant lui.

Pour un prospect sous Odoo, le brouillon écrit dans l'ERP se montre avec
[`demo-checklist.md`](demo-checklist.md), sur une organisation séparée.

## Entretenir la démo

Quand le kit testeur est régénéré, ou que le moteur change, les chiffres de la page se réécrivent :

```bash
cd backend && WRITE_DEMO_STORY=1 uv run pytest tests/test_public_demo.py    # puis relire le diff
```
