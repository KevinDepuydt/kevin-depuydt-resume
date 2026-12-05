---
name: cv-dossier
description: Mène un entretien avec Kevin pour étoffer le dossier (non imprimé) d'une expérience de sa bibliothèque de CV, puis rend un dossier Markdown à coller dans l'app. À utiliser quand Kevin demande « étoffer une expérience », « compléter le dossier », « remplir le dossier de exp-… », « enrich an experience », « fill in the dossier », « flesh out this job ».
---

# Étoffer le dossier d'une expérience

Le dossier (`Entry.dossier`) est la matière brute d'une expérience : jamais imprimé, c'est la **seule source de faits** que `cv-ats-build` a le droit d'utiliser. Plus il est précis (projets, stack, résultats vérifiables), meilleures sont les variantes générées.

Cette skill **n'écrit rien dans les données** : elle produit un texte que Kevin colle lui-même dans l'app.

## Entrées

1. **Le fichier d'export.** Demander à Kevin son chemin (app → Réglages → « Exporter »). Recommander de le copier dans `.ats/` (ignoré par git : il contient des données personnelles), par exemple `.ats/export-2026-12-06.json`.
2. **L'expérience.** Lister les expériences et demander laquelle étoffer si Kevin ne l'a pas précisé :

```bash
npm run ats -- list .ats/<export>.json
```

La sortie JSON donne pour chaque expérience `id`, `company`, `title`, `hasDossier` et le nombre de variantes. Proposer en priorité les expériences récentes sans dossier.

## Étapes

1. **Lire l'expérience** dans le fichier d'export (`entries[]` avec cet `id`) : `facts`, toutes les variantes (`content.fr` / `content.en` : `title`, `date`, `technologies`, `description`, `context`, `details`) et le `dossier` existant s'il y en a un (le compléter, ne rien en perdre).
2. **Entretien, une question à la fois**, rubrique par rubrique du gabarit ci-dessous. Partir de ce que disent déjà les variantes pour poser des questions précises (« Tu cites SPFx : sur quels projets, pour quoi faire ? »). Pour chaque projet : le problème, ce que Kevin a fait lui-même, la stack, le résultat. Demander les chiffres (volumes, délais, utilisateurs, gains), mais accepter « je ne sais pas » : noter alors un ordre de grandeur que Kevin assume ou un effet visible (mise en production, adoption, problème supprimé). Ne jamais proposer de chiffre à sa place.
3. **Demander ce qui ne doit pas être dit** : noms de clients, informations confidentielles.
4. **Rendre le dossier** en Markdown, au gabarit, dans un bloc de code, avec uniquement ce que Kevin a dit ou ce qui figure déjà dans les variantes et l'ancien dossier.
5. **Indiquer où le coller** : app → Bibliothèque → onglet Expériences → l'expérience → champ « Dossier (non imprimé) » (sauvegarde à la sortie du champ). Rappeler d'exporter de nouveau avant de lancer `cv-ats-build`.

## Gabarit (identique à `DOSSIER_TEMPLATE` dans `src/pages/library/fields.ts`)

```markdown
## Contexte
Entreprise, secteur, taille, équipe, clients.

## Rôle et périmètre
Responsabilités, autonomie, encadrement.

## Projets
### <projet>
- Problème :
- Actions :
- Stack :
- Résultat :

## Technologies et méthodes
Liste exhaustive, avec le niveau d'usage.

## Réalisations chiffrées
Chiffres vérifiables.

## À ne pas dire
Confidentialité, noms de clients.
```

Un sous-titre `### <projet>` par projet. Le dossier s'écrit en français (l'agent traduit au moment de rédiger les variantes).

## Règles

- Ne rien inventer, ne rien embellir : reformuler oui, ajouter non.
- Une question par message, courte ; ne pas enchaîner un questionnaire.
- Ne jamais modifier le fichier d'export ni produire de patch : le dossier reste sous la main de Kevin.
