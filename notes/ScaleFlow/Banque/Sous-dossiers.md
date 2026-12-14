---
tags: [banque, Parent/Enfant, content_bank_folder, folderTree, isWithin, renamedPath, BankPicker, flowEngine, sf-bank-undo-del]
source: CLAUDE.md
---

# Sous-dossiers

**Banque — sous-dossiers** : un dossier = un chemin `Parent/Enfant` dans `content_bank.folder` (aucun changement de schéma) ; helpers purs + tests dans `src/lib/bankFolders.ts` (`folderTree`, `isWithin`, `renamedPath`…). Ouvrir un dossier inclut ses sous-dossiers (Banque, `BankPicker`, source « dossier » de `flowEngine`) ; renommer s'applique aux sous-dossiers ; supprimer un dossier GARDE ses sous-dossiers (ils remontent d'un niveau), ses médias directs vont dans le parent / « Sans dossier », confirmation par le nom au-delà de 50 fichiers, annulation `sf-bank-undo-del` (7 j, navigateur).

## Liens

- Rubrique : [[Banque]]
- Fichiers : `desktop-app/src/lib/bankFolders.ts`
