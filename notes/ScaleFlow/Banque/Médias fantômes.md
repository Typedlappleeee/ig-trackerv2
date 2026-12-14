---
tags: [banque, content_bank, createSignedUrls, dropBroken, folderMedia]
source: CLAUDE.md
---

# Médias fantômes

**Banque — médias fantômes** (`src/lib/bankIntegrity.ts`) : ligne `content_bank` dont le fichier n'est plus dans le stockage (supprimé, restauré depuis une sauvegarde sans fichier) → détectée par `createSignedUrls` (erreur « does not exist », 500 chemins / appel, cache de session), retirée des listes (`dropBroken` dans `folderMedia` = tous les lancements, et dans le chargement de la Banque) et mise à la corbeille. Le spoof n'en crée pas (fichier envoyé AVANT la ligne, client et serveur).

## Liens

- Rubrique : [[Banque]]
- Fichiers : `desktop-app/src/lib/bankIntegrity.ts`
