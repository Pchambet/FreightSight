# La démo commerciale

Une seule adresse, la même dans un mail, au téléphone et en visio :
**[freight-sight-two.vercel.app/demo](https://freight-sight-two.vercel.app/demo)**.

Pas de compte, pas de données à charger, pas de serveur à réveiller : la page ne peut pas tomber en panne
devant un prospect. Elle raconte le trimestre d'un importateur fictif, Terrasses du Ponant. Aucun chiffre
n'y est écrit à la main : `backend/tests/test_public_demo.py` charge le kit testeur par l'API et échoue si la
page dit autre chose que l'application.

## En visio, 10 minutes

Partage l'onglet `/demo`. Un seul bouton, toujours au même endroit, dit ce qu'il fait ; la flèche droite du
clavier fait pareil. Il dévoile d'abord ce que l'écran garde pour lui, puis passe au suivant. Pose la question,
tais-toi, puis avance.

| Écran | Ta question | Ce qui se passe | Ce que tu dis |
|---|---|---|---|
| **La marge** | « Vous la vendez 39 €. À votre avis, vous gagnez combien ? » | Il répond, tu dévoiles : 14,92 € prévus, **7,57 €** en vrai | « Près de la moitié de la marge n'existe pas. » |
| **La facture** | « Qui recopie les factures du transitaire, chez vous ? » | Cinq lignes lues, le parasol à 38,50 € revient à 48,92 € | « Rien ne compte tant que vous n'avez pas validé. » |
| **Le prix** | « Quand un conteneur vous coûte plus cher, qui refait les prix ? » | L'écran de l'application : 10 299 € à retrouver sur les derniers arrivages, et le prix à appliquer sur chaque article. Le parasol y est à 48,92 €, le coût qu'on vient de lire. Clique sur celui de la chaise, puis laisse-lui la souris | « C'est votre premier écran, chaque matin. » |
| **Chez vous** | « Vous importez pour combien par an ? » | Tu tapes **son** chiffre, puis tu te tais | « On fait le même calcul sur une de vos factures ? » |

Le rapport du trimestre s'ouvre depuis l'écran du prix : sur huit conteneurs, 24 654 € de frais que le coefficient
ne couvre pas, 285 € facturés deux fois, 720 € de camion à vérifier.

Pour mettre **son** coefficient, ou un de ses articles : le calculateur de la page d'accueil, « Et sur vos articles ? ».

**S'il a une facture sous la main** : [/essayer](https://freight-sight-two.vercel.app/essayer). Il dépose le PDF
lui-même, sans compte, colle ses articles depuis Excel et lit sa vraie marge. C'est la meilleure démo possible :
c'est la sienne. Sans facture, « Essayer avec un exemple » montre la même chose. Un scan n'est pas lu : la page le
dit et propose de taper les frais.

Arrête-toi dès qu'il parle de son cas : c'est lui qui a le meilleur exemple. Le seul objectif est de repartir
avec **une facture de transitaire et la commande correspondante**, ou une date.

## Par mail et au téléphone

- Un lien peut ouvrir directement le bon écran : `/demo#facture`, `/demo#prix`, `/demo#vous`. L'audit complet est à `/demo/audit`, et s'imprime en PDF.
- Au téléphone : « Vous êtes devant un ordinateur ? Tapez cette adresse, je reste avec vous deux minutes. »

## Les questions qui reviennent

| Il demande | Réponse |
|---|---|
| « Ce sont de vrais chiffres ? » | La société est fictive, le calcul est celui de l'application. Les ordres de grandeur sont réalistes, ce ne sont pas des devis. |
| « D'où sort le prix conseillé ? » | Du coût réel, plus la marge que votre coefficient vous promettait. Rien d'autre : il ne dit pas ce que vos clients accepteront. |
| « Vous lisez nos factures ? » | Les PDF d'origine, oui : essayez sur `/essayer`. Pas encore les scans ni les photos. |
| « Vous gardez ma facture ? » | Sur `/essayer`, non : elle est lue en mémoire et effacée. Dans un compte, oui, avec les coûts qu'elle justifie. |
| « Une IA voit mes factures ? » | Non : elles sont lues par des règles. À vérifier le jour même dans Paramètres → État du service. |
| « Vous prévenez avant les retards au port ? » | L'alerte existe dans l'application. L'envoi par e-mail et le suivi automatique des navires ne sont pas encore activés. |
| « La chaise à 46,35 € ? Je ne peux pas augmenter de 19 %. » | C'est une façon de garder la marge, pas la seule : renégocier l'achat, mieux remplir le conteneur, ou arrêter l'article. Dans tous les cas il faut connaître le chiffre. |
| « Et si mon coefficient est juste ? » | Alors une facture suffit pour le confirmer, et on s'arrête là. |

## S'il veut voir l'application elle-même

À préparer la veille, jamais en direct : une organisation neuve, puis les fichiers 1 à 4 du
[kit testeur](demo/kit-testeur/GUIDE.md), dix minutes. Saisis le coefficient 1,12 dans **Vos marges**. Garde les
factures 5 et 6 pour les déposer devant lui : une fois la 5 validée, l'écran montre les chiffres de la page `/demo`.

Pour un prospect sous Odoo, le brouillon écrit dans l'ERP se montre avec
[`demo-checklist.md`](demo-checklist.md), sur une organisation séparée.

## Entretenir la démo

Quand le kit testeur est régénéré, ou que le moteur change, les chiffres de la page se réécrivent :

```bash
cd backend && WRITE_DEMO_STORY=1 uv run pytest tests/test_public_demo.py    # puis relire le diff
```
