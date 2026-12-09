# Règles de rédaction d'une variante (CV ATS)

Référence commune des skills `cv-ats-build` et `cv-ats-evaluate` et de l'assistant de l'app. Sources de faits : le **dossier** de l'entrée (`Entry.dossier`), les variantes existantes et, dans l'app, les faits que Kevin énonce dans la discussion (consignés dans le dossier en même temps). Rien d'autre.

## Interdits (à relire avant chaque variante)

- **Aucun fait absent du dossier ou des variantes existantes** : pas de mission, chiffre, techno, client, date, taille d'équipe ou résultat inventé ou « arrondi ». Un critère de l'offre sans preuve **n'est pas écrit** : il est signalé (note du patch, ou message de l'assistant).
- Pas de superlatifs creux (« expert reconnu », « solutions innovantes », « passionné »).
- Pas de soft skills auto-déclarées dans la prose (« rigoureux », « force de proposition ») : les montrer par une action.
- Pas de texte caché, de mots-clés en blanc, de liste de mots-clés hors contexte, de répétition d'un même terme.
- Respecter la rubrique « À ne pas dire » du dossier (noms de clients, confidentialité).

## Format imprimé d'une expérience

Champs d'une variante `experience` (dans `content.fr` et `content.en`) : `title`, `date`, `type`, `location`, `technologies`, `description`, `context`, `details` (tableau de puces).

- `title` : intitulé réel du poste, éventuellement complété par le libellé de l'offre s'il est équivalent (« Développeur Front-end Senior » → « Développeur Front-end React Senior » seulement si le poste était bien centré React).
- `date`, `type`, `location` : recopiés tels quels de la variante existante (les dates servent au calcul de récence ; formats `MM/YYYY - MM/YYYY`, `MM/YYYY - Aujourd'hui|Today`, `YYYY - YYYY`).
- `technologies` : celles de l'offre d'abord, puis les autres ; **uniquement des technologies réellement utilisées sur ce poste** (dossier ou variante existante).
- `description` : **vide** (`""`). Une description non vide remplace `context` + `details` à l'impression.
- `context` : 1 phrase (entreprise, secteur, périmètre).
- `details` : 3–5 puces pour les 2 expériences les plus pertinentes pour l'offre, 1–3 pour les autres. Chaque puce ≤ 2 lignes, ~25 mots.

## Une puce

- Verbe d'action au début :
  - en français, nominalisé, cohérent avec l'existant : « Conception… », « Mise en place… », « Migration… », « Développement… » ;
  - en anglais, verbe au passé : « Designed… », « Set up… », « Migrated… », « Built… ».
- Périmètre précis (quoi, pour qui, avec quoi), puis résultat : le chiffre du dossier s'il existe, sinon l'**effet visible** (mise en production, adoption, fonctionnalité livrée, problème supprimé). Formule XYZ / CAR (contexte, action, résultat).
- Varier les structures d'une puce à l'autre ; pas plus de la moitié des puces chiffrées, et jamais de chiffre artificiel.

## Mots-clés

- Reprendre le **terme exact de l'offre** quand l'expérience le justifie, **une fois, en contexte** (dans une puce qui le prouve), sans le répéter. Au-delà de 3 occurrences d'un terme de critère dans la prose (accroche + expériences), le score déterministe applique la pénalité « bourrage ».
- Sigle + forme longue à la première occurrence : « intégration continue (CI/CD) », « Single Page Application (SPA) ».
- La ligne `technologies` et les compétences ne comptent pas comme prose : y lister une techno n'est pas du bourrage, mais pour un vrai parseur une techno seulement listée est faiblement datée (notre scorer, lui, crédite la ligne `technologies` d'une expérience comme de l'expérience ; une preuve dans une puce reste préférable). Une compétence clé de l'offre doit apparaître dans une puce d'une expérience récente si une expérience récente le prouve.

## Accroche (variante de `profile.headlines`)

Champs : `title`, `introduction`.

- `title` : le titre nettoyé de l'offre (sans H/F, contrat, lieu) **si c'est honnête** au regard du parcours ; sinon l'intitulé réel le plus proche.
- `introduction` : 2–3 phrases, sans soft skills auto-déclarées. `{{years}}` est remplacé par le nombre d'années d'expérience (ne pas écrire le nombre en dur).

## Compétences (`skill`, `softSkill`)

Champ : `label`.

- Une nouvelle variante peut **réordonner et filtrer** les éléments d'un libellé (ceux de l'offre d'abord, retirer ceux sans rapport).
- Elle n'ajoute **aucun terme absent** d'une variante existante ou d'un dossier.
- Au-delà de 50 éléments de compétences imprimés (découpés sur `,` `;` `/` et retours à la ligne), le score applique la pénalité « bourrage ».

## Deux langues

Toujours remplir `fr` **et** `en` : la langue du CV d'abord, la traduction ensuite (même contenu, même nombre de puces).

## Budget de longueur

CV entier ≤ ~550 mots imprimés pour tenir une page en `modern` (le CV principal du seed fait ~500 mots). Le débordement réel se vérifie dans l'app (« Le CV dépasse une page »).

## Exemples avant / après (expérience `exp-0` du seed)

Le seed n'a pas de dossier : ces exemples n'utilisent que ce que dit la variante `exp-0-default`. Aucun chiffre n'y figure, donc aucune puce n'est chiffrée.

### Exemple 1 — offre « Développeur React Senior »

Avant (puce existante, 27 mots, sans technologie, verbe dilué) :

> Conception, architecture et développement d'application web et de composants sur-mesure pour SharePoint Online, afin de répondre aux besoins variés de grandes entreprises du secteur aéronautique et automobile.

Après :

- fr : « Développement en React et TypeScript d'applications et de composants SharePoint Online pour des grands comptes de l'aéronautique et de l'automobile, de l'architecture à la mise en production. »
- en : « Built React and TypeScript applications and components for SharePoint Online for large aerospace and automotive companies, from architecture to production release. »

Pourquoi : termes exacts de l'offre (React, TypeScript) une fois, en contexte ; périmètre (SharePoint Online, grands comptes, secteurs) ; effet visible tiré de la description (« de l'architecture à la mise en production ») au lieu d'un chiffre inventé.

### Exemple 2 — offre orientée agents IA

Avant (extrait de `description`, qui masque `context` + `details` à l'impression) :

> Développement d'agents IA et Skills personnalisés, Context et Harness engineering. R&D sur un framework IA qui centralise la connaissance d'une organisation pour la mettre à disposition de ses agents IA.

Après (`description` vidée, puce dans `details`) :

- fr : « Recherche et développement (R&D) sur un framework d'intelligence artificielle (IA) qui centralise la connaissance d'une organisation et la met à disposition de ses agents IA. »
- en : « Carried out R&D on an artificial intelligence (AI) framework that centralizes an organization's knowledge and makes it available to its AI agents. »

À ne pas écrire : « Conception d'un framework IA innovant ayant réduit de 40 % le temps de recherche documentaire. » (superlatif creux et chiffre absent du dossier).
